"""The ground_defects line of "How this walk was processed" (GET /api/walks/{id}/processing): built from the
stage counts, names the sample models plainly, tells grounding v2 from v1, and never crashes on old state."""

from __future__ import annotations

import pytest

from snagproof.api import schemas as S
from snagproof.api.views import _step_detail, ground_detail
from snagproof.core.enums import Stage, StageStatus
from snagproof.pipeline.ground import ground_message

# wlk_demo_walk1 / wlk_demo_walk3 after `reground --refresh-display` (data/snagproof.sqlite3, Nov 4)
WALK1 = {"outlined": 7, "total": 12, "concept": 1, "box": 4, "cloud_box": 2, "pointed_only": 4, "none": 1}
WALK3 = {"outlined": 1, "total": 2, "concept": 0, "box": 1, "cloud_box": 0, "pointed_only": 1, "none": 0}
V1 = {"outlined": 11, "total": 12, "concept": 6, "box": 5, "cloud_box": 0, "pointed_only": 1, "none": 0}


def test_v2_walk1_counts_and_message() -> None:
    line = ground_detail(WALK1, ground_message(True, WALK1, picked=3))
    assert line == (
        "sample text model located each defect; hand tracker outlined 5 of 12 and sample text model boxed 2 more, "
        "each checked by sample text model. A clearer photo was picked for 3."
    )


def test_v2_track_only_with_one_pick() -> None:
    line = ground_detail(WALK3, ground_message(True, WALK3, picked=1))
    assert line == (
        "sample text model located each defect; hand tracker outlined 1 of 2, each checked by sample text model. "
        "A clearer photo was picked for 1."
    )


def test_v2_without_picks_is_one_sentence() -> None:
    assert ground_detail(WALK3, ground_message(True, WALK3)) == (
        "sample text model located each defect; hand tracker outlined 1 of 2, each checked by sample text model."
    )


def test_v2_cloud_boxes_only_and_nothing_outlined() -> None:
    cloud_only = {"outlined": 2, "total": 3, "concept": 0, "box": 0, "cloud_box": 2, "pointed_only": 1, "none": 0}
    assert ground_detail(cloud_only) == (  # cloud_box > 0 is v2 even without the message
        "sample text model located each defect and boxed 2 of 3, each checked by sample text model."
    )
    none = {"outlined": 0, "total": 2, "concept": 0, "box": 0, "cloud_box": 0, "pointed_only": 2, "none": 0}
    assert ground_detail(none, ground_message(True, none)) == (
        "sample text model looked for each defect; none of 2 could be outlined."
    )
    empty = {"outlined": 0, "total": 0}
    assert ground_detail(empty, ground_message(True, empty)) == "No defects to outline in this walk."


def test_counts_win_over_the_message_when_present() -> None:
    c = {**WALK3, "v2": 1, "picked": 2}
    assert ground_detail(c, "").endswith("A clearer photo was picked for 2.")
    assert ground_detail({**WALK1, "v2": 0}, "").startswith("sample text model names what to outline")


def test_v1_counts() -> None:
    line = ground_detail(V1, ground_message(False, V1))
    assert line == "sample text model names what to outline near your fingertip; hand tracker draws it. 11 of 12 outlined."
    assert ground_detail({"outlined": 4}) == (
        "sample text model names what to outline near your fingertip; hand tracker draws it. 4 outlined."
    )


@pytest.mark.parametrize("counts", [{}, {"done": 3}, {"outlined": 0, "total": 0, "concept": 0}])
@pytest.mark.parametrize("message", ["", None, "hand tracker outlined 0 of 0 defects", "something else entirely"])
def test_old_or_missing_counts_never_crash(counts: dict, message: str | None) -> None:
    line = ground_detail(counts, message or "")
    assert "sample text model" in line or line == "No defects to outline in this walk."
    assert not line.startswith(("cloud_Open", "tracker draws"))


def _row(counts: dict | None, message: str | None, status: StageStatus = StageStatus.done) -> S.StageProgressOut:
    return S.StageProgressOut(
        stage=Stage.ground_defects, label="Outline", status=status, started_at=None, finished_at=None,
        duration_ms=1, counts=counts or {}, progress=None, detail=message, model_label="hand tracker", message=message,
    )  # fmt: skip


def test_step_detail_uses_the_stage_counts() -> None:
    msg = ground_message(True, WALK1, picked=3)
    assert _step_detail(None, Stage.ground_defects, _row(WALK1, msg)).startswith(  # type: ignore[arg-type]
        "sample text model located each defect; hand tracker outlined 5 of 12"
    )
    old = _step_detail(None, Stage.ground_defects, _row(None, None))  # type: ignore[arg-type]
    assert old == "sample text model names what to outline near your fingertip; hand tracker draws it."
    running = _row({"outlined": 2, "total": 5}, "hand tracker, 2 of 5", StageStatus.running)
    assert _step_detail(None, Stage.ground_defects, running) == "hand tracker, 2 of 5"  # type: ignore[arg-type]


def _rewalk_session(turn_kinds: list[str]):
    from sqlmodel import Session, SQLModel, create_engine

    from snagproof.core.models import Turn, Walk

    engine = create_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    session = Session(engine)
    walk = Walk(id="wlk_rw", project_id="prj_x", kind="rewalk")
    session.add(walk)
    for i, k in enumerate(turn_kinds):
        session.add(Turn(walk_id="wlk_rw", idx=i, start_ms=i * 1000, end_ms=i * 1000 + 900, text=f"t{i}", kind=k))
    session.commit()
    return session, walk


def _classify_row(counts: dict, message: str) -> S.StageProgressOut:
    row = _row(counts, message)
    return row.model_copy(update={"stage": Stage.classify_turns})


def test_rewalk_classify_line_counts_turns_when_the_counts_lack_status_updates() -> None:
    session, walk = _rewalk_session(["location", "status_update", "status_update", "other", "status_update"])
    row = _classify_row({"defects": 0, "rooms": 5}, "sample text model found 0 defects in 5 rooms")
    assert _step_detail(walk, Stage.classify_turns, row, session) == "3 status updates found in 5 lines"
    # counts that carry status_updates keep the current path (no DB read needed)
    row2 = _classify_row({"status_updates": 4, "lines": 9}, "whatever")
    assert _step_detail(walk, Stage.classify_turns, row2, session) == "4 status updates found in 9 lines"
    # no session, or a walk with no turns: the stage message, as before
    assert _step_detail(walk, Stage.classify_turns, row) == "sample text model found 0 defects in 5 rooms"
    empty_session, empty_walk = _rewalk_session([])
    assert _step_detail(empty_walk, Stage.classify_turns, row, empty_session) == row.detail


def test_outline_chip_credits_both_models_with_the_shared_labels() -> None:
    from snagproof.api.progress import tracker, SPARK, STAGE_MODEL
    from snagproof.api.views import STEP_MODEL_LABEL

    assert (SPARK, tracker) == ("sample text model", "hand tracker")
    assert STEP_MODEL_LABEL[Stage.ground_defects] == "sample text model + hand tracker"
    assert STAGE_MODEL[Stage.verify] == SPARK  # the verify chip uses the same string
    assert set(STEP_MODEL_LABEL) == {Stage.ground_defects}  # every other step keeps its STAGE_MODEL chip
