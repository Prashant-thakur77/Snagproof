# eval/

Offline evaluation: human labels for recorded walks, their transcripts, and the matching and metric
code that scores an exported punch list against them.

```
uv run pytest eval/tests        # unit tests for labels, matching and metrics
```

## Layout

- `labels/walkN.csv`: one row per defect per walk. Header:
  `walk,item_no,room,description,trade,time_mmss,pointed,fixed_in_rewalk,claimed_fixed_in_rewalk,clip,split,planted,severity`
  - `walk`: equal to the file name (walk1.csv -> walk1)
  - `item_no`: the defect's number; a re-walk reuses the first walk's numbers
  - `room`, `description`, `trade`: what the item should say. Trades match case-insensitively, as an id
    (`carpentry_millwork`) or plain words ("Carpentry & millwork"). A blank trade or room is left out of
    that metric.
  - `time_mmss`: when the inspector starts describing it, inside the clip part named by `clip`
  - `pointed`: 1 if the inspector pointed at it, 0 if it was only described
  - `fixed_in_rewalk`, `claimed_fixed_in_rewalk`: re-walk rows only (1/0): the truth, and what was said
  - `clip`: the part letter (a, b, ...) in recording order
  - `split`: `dev` (walk1, walk2) or `holdout` (walk3). Holdout walks are never used to tune prompts.
  - `planted`: re-walk rows only; 1 where a "fixed" claim was made on purpose about a defect that is
    still there
  - `severity`: `cosmetic`, `functional` or `safety`
- `labels/fewshot_exclude.txt`: `walk,item_no` pairs used as prompt examples. They are left out of
  every metric.
- `labels_template.csv`: an example file with the same header.
- `project.json`: the rooms of the eval project.
- `data/transcripts/walkN.json`: the recorded narration of each walk (`transcript`, timed `turns`,
  `audio_duration_ms`).
- `results/`: scored runs (to come).
- `score.py`: the scoring entry point (to come).

## Scoring

- **Matching** (`matching.py`): each predicted item's time is its quote start. A label and an item can
  match when they are at most 6 s apart and either the rooms match or the word overlap (token Jaccard of
  title + description against the label description) is at least 0.2. Pairs are assigned one-to-one with
  the Hungarian algorithm on time closeness and text overlap.
- **Metrics** (`metrics.py`): recall, precision, trade and room accuracy over matched items, grounding
  rate for pointed labels, needs-review rate; on re-walks, closure accuracy and the false-"fixed" catch
  rate. Targets: recall and precision >= 0.9, trade >= 0.85, room >= 0.9, closure >= 0.9, false-claim
  catch = 100%. Holdout walks are reported separately.
- **Tools**: `tools/synth_walk.py` generates synthetic walk clips (a drawn hand pointing at a wall
  defect, with spoken narration) for tests and demos.
