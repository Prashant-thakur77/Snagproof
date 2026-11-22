"""Domain enums and the UI label maps.

Every enum here is mirrored as a string-literal union in `web/src/api/types.ts`, and every
`*_LABEL` dict is mirrored as a TS constant with the same name. `tests/test_contracts.py`
fails if the two drift. Change both or neither.

Enum member names equal their values (except `Provider.vendor_fallback`, whose value has a
hyphen), so `Trade.electrical == "electrical"`.
"""

from __future__ import annotations

from enum import StrEnum


class Trade(StrEnum):
    electrical = "electrical"
    plumbing = "plumbing"
    drywall = "drywall"
    painting = "painting"
    carpentry_millwork = "carpentry_millwork"
    doors_hardware = "doors_hardware"
    flooring = "flooring"
    windows_glazing = "windows_glazing"
    hvac = "hvac"
    appliances = "appliances"
    cleaning = "cleaning"
    general = "general"


class Severity(StrEnum):
    cosmetic = "cosmetic"
    functional = "functional"
    safety = "safety"


class ItemStatus(StrEnum):
    """Internal item status. The UI shows three: Open (open + dispatched), Needs a look, Signed off."""

    open = "open"
    dispatched = "dispatched"
    closed = "closed"
    needs_review = "needs_review"


class WalkKind(StrEnum):
    initial = "initial"
    rewalk = "rewalk"


class WalkStatus(StrEnum):
    uploaded = "uploaded"
    processing = "processing"
    ready = "ready"
    failed = "failed"


class TurnKind(StrEnum):
    location = "location"
    defect = "defect"
    status_update = "status_update"
    other = "other"


class Grounding(StrEnum):
    """How the defect was located in the evidence frame.

    `track_concept` / `track_box`: hand tracker outlined the defect (concept prompt, else box/point prompt).
    `cloud_box`: grounding v2 found no tracker outline that passed its checks, and the check call
    picked sample text model's own box instead (drawn as a rounded rectangle; UI "Box from the model").
    `pointed_only`: no defect outline, only the "pointed here" marker from the fingertip.
    `none`: no outline and no marker (a voice-only item that tracker couldn't ground). Voice-only items still
    go through the classify stages on a sampled frame and may get `track_concept` / `track_box`.
    """

    track_concept = "track_concept"
    track_box = "track_box"
    cloud_box = "cloud_box"
    pointed_only = "pointed_only"
    none = "none"


class Channel(StrEnum):
    slack = "slack"
    email = "email"
    outbox = "outbox"


class Provider(StrEnum):
    """Who served a model call. `vendor_fallback` = sample text model after cloudhost failed twice."""

    meta = "cloud"
    cloudhost = "cloudhost"
    vendor_fallback = "vendor_fallback"


class ReasoningProvider(StrEnum):
    """`REASONING_PROVIDER` setting."""

    cloudhost = "cloudhost"
    meta = "cloud"


class JobKind(StrEnum):
    process_walk = "process_walk"


class JobStatus(StrEnum):
    queued = "queued"
    running = "running"
    done = "done"
    failed = "failed"


class StageStatus(StrEnum):
    pending = "pending"
    running = "running"
    done = "done"
    failed = "failed"
    skipped = "skipped"


class Stage(StrEnum):
    """Pipeline stages in run order (the design spec "Pipeline overview")."""

    ingest = "ingest"
    transcribe = "transcribe"
    classify_turns = "classify_turns"
    track_hands = "track_hands"
    find_points = "find_points"
    fuse = "fuse"
    pick_evidence = "pick_evidence"
    write_items = "write_items"
    ground_defects = "ground_defects"
    verify = "verify"
    resolve_closures = "resolve_closures"
    persist = "persist"


class Orientation(StrEnum):
    portrait = "portrait"
    landscape = "landscape"


class Device(StrEnum):
    glasses = "glasses"
    phone = "phone"
    unknown = "unknown"


class HistoryActor(StrEnum):
    human = "human"
    system = "system"
    model = "model"


class HistoryAction(StrEnum):
    created = "created"
    verified = "verified"
    flagged = "flagged"
    dispatched = "dispatched"
    edited = "edited"
    status_changed = "status_changed"
    rewalk_checked = "rewalk_checked"
    dismissed = "dismissed"
    noted = "noted"  # a system remark with no state change, e.g. "Not sent: no email on file"


class ClaimedStatus(StrEnum):
    """What a re-walk `status_update` turn claims."""

    fixed = "fixed"
    not_fixed = "not_fixed"
    unclear = "unclear"


class VoiceStatus(StrEnum):
    """Closure: what the inspector said about the item on the re-walk."""

    fixed = "fixed"
    not_fixed = "not_fixed"
    unclear = "unclear"
    not_mentioned = "not_mentioned"


class VisionStatus(StrEnum):
    """Closure: what the re-walk frame shows."""

    fixed = "fixed"
    still_visible = "still_visible"
    unclear = "unclear"
    not_checked = "not_checked"


class ClosureDecision(StrEnum):
    """Closure decision table."""

    signed_off = "signed_off"
    still_open = "still_open"
    needs_review = "needs_review"
    not_checked = "not_checked"


# --------------------------------------------------------------------------- stage order

STAGES_INITIAL: tuple[Stage, ...] = (
    Stage.ingest,
    Stage.transcribe,
    Stage.classify_turns,  # before find_points: pointing is searched in the defect turns' windows
    Stage.track_hands,
    Stage.find_points,
    Stage.fuse,
    Stage.pick_evidence,
    Stage.write_items,
    Stage.ground_defects,
    Stage.verify,
    Stage.persist,
)
STAGES_REWALK: tuple[Stage, ...] = (
    Stage.ingest,
    Stage.transcribe,
    Stage.classify_turns,  # before find_points: pointing is searched in the defect turns' windows
    Stage.track_hands,
    Stage.find_points,
    Stage.fuse,
    Stage.pick_evidence,
    Stage.resolve_closures,
    Stage.persist,
)

# --------------------------------------------------------------------------- model ids

MODEL_ASR = "sample-speech-model"
MODEL_TRACK = "hand tracker"
MODEL_CLOUD_TEXT = "sample-text-model"
MODEL_CLOUD_TEXT_CATALOG = "sample-text-model"  # public catalog slug, used when -1026 404s
MODEL_CLOUD_LLM_HOSTED = "sample-text-model"
MODEL_FILES = "vendor_files"  # ModelCall.model of Files API uploads (pipeline/runner.py)

# --------------------------------------------------------------------------- fixed review reasons

REVIEW_NOT_IN_FRAME = "The frame doesn't show the defect described."  # verify disagreed
REVIEW_FALSE_FIX = "Marked fixed on the re-walk, but the defect is still visible."
NOT_CHECKED_ON_REWALK = "Not checked on re-walk"

# --------------------------------------------------------------------------- UI labels
# Mirrored in web/src/api/types.ts with the same names (DESIGN.md "Words").

STATUS_LABEL: dict[ItemStatus, str] = {
    ItemStatus.open: "Open",
    ItemStatus.dispatched: "Open",
    ItemStatus.needs_review: "Needs a look",
    ItemStatus.closed: "Signed off",
}

SEVERITY_LABEL: dict[Severity, str] = {
    Severity.cosmetic: "Cosmetic",
    Severity.functional: "Functional",
    Severity.safety: "Safety",
}

TRADE_LABEL: dict[Trade, str] = {
    Trade.electrical: "Electrical",
    Trade.plumbing: "Plumbing",
    Trade.drywall: "Drywall",
    Trade.painting: "Painting",
    Trade.carpentry_millwork: "Carpentry & millwork",
    Trade.doors_hardware: "Doors & hardware",
    Trade.flooring: "Flooring",
    Trade.windows_glazing: "Windows & glazing",
    Trade.hvac: "HVAC",
    Trade.appliances: "Appliances",
    Trade.cleaning: "Cleaning",
    Trade.general: "General",
}

# Processing checklist step names (DESIGN.md "Record").
STAGE_LABEL: dict[Stage, str] = {
    Stage.ingest: "Preparing the video",
    Stage.transcribe: "Listening to the walk",
    Stage.track_hands: "Following your hand (hand tracker)",
    Stage.find_points: "Finding where you pointed",
    Stage.classify_turns: "Sorting what was said",
    Stage.fuse: "Matching what was said to each point",
    Stage.pick_evidence: "Picking the clearest photo",
    Stage.write_items: "Writing items",
    Stage.ground_defects: "Outlining each defect",
    Stage.verify: "Checking each item against its photo",
    Stage.resolve_closures: "Checking what was fixed",
    Stage.persist: "Saving the punch list",
}

CHANNEL_LABEL: dict[Channel, str] = {
    Channel.slack: "Slack",
    Channel.email: "Email",
    # The in-app outbox: the dispatch is recorded and its link is copied for the PM to paste.
    Channel.outbox: "Copy link",
}

WALK_KIND_LABEL: dict[WalkKind, str] = {
    WalkKind.initial: "First walk",
    WalkKind.rewalk: "Re-walk",
}

WALK_STATUS_LABEL: dict[WalkStatus, str] = {
    WalkStatus.uploaded: "Processing",
    WalkStatus.processing: "Processing",
    WalkStatus.ready: "Ready",
    WalkStatus.failed: "Failed",
}

# Names people see (the design spec "UX summary"): name the sample models plainly.
MODEL_LABEL: dict[str, str] = {
    MODEL_ASR: "sample speech model",
    MODEL_TRACK: "hand tracker",
    MODEL_CLOUD_TEXT: "sample text model",
    MODEL_CLOUD_TEXT_CATALOG: "sample text model",  # config CLOUD_TEXT_MODEL_ALTERNATES (404 fallback slug)
    MODEL_CLOUD_LLM_HOSTED: "sample text model",
    MODEL_FILES: "file API",
}

PROVIDER_LABEL: dict[Provider, str] = {
    Provider.meta: "model API",
    Provider.cloudhost: "cloudhost",
    Provider.vendor_fallback: "model API (fallback)",
}

# Step titles on "How this walk was processed".
STAGE_TITLE: dict[Stage, str] = {
    Stage.ingest: "Prepare the video",
    Stage.transcribe: "Transcribe the narration",
    Stage.track_hands: "Follow the hand to each defect",
    Stage.find_points: "Find where you pointed",
    Stage.classify_turns: "Sort what was said",
    Stage.fuse: "Match each sentence to where you pointed",
    Stage.pick_evidence: "Pick the clearest photo",
    Stage.write_items: "Write each item",
    Stage.ground_defects: "Outline the defect",
    Stage.verify: "Check each item against its photo",
    Stage.resolve_closures: "Check each fix",
    Stage.persist: "Save the punch list",
}


def model_label(model: str) -> str:
    """Plain name for a model id; unknown ids are shown as-is."""
    return MODEL_LABEL.get(model, model)


def format_item_number(number: int) -> str:
    """Project-scoped item number as written in reports and the API: 14 -> '#014'.

    The number tab in the UI (the "tape tab" component) shows the bare number ('14'), per DESIGN.md.
    """
    return f"#{number:03d}"
