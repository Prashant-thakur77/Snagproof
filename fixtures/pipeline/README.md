# fixtures/pipeline

Small media fixtures for tests and demos.

- `walk1/`, `walk2/`, `walk3/`: `meta.json` (the ingest summary: duration, display and tracking video
  sizes, audio format, clip offsets) and `poster.jpg` for each recorded eval walk. The transcripts live in
  `eval/data/transcripts/`.
- `synth_walk/media/`, `synth_rewalk/media/`: a 21 s, three-part synthetic first walk and its re-walk
  (`display.mp4`, `audio.wav`, `meta.json`), made with `eval/tools/synth_walk.py`. In the re-walk the
  kitchen defect is fixed, the hallway one is called fixed but is still there, and the bedroom one remains.
  Labels: `fixtures/eval/labels_synth/`.
- `frames/item_003/`: one full-resolution evidence frame (`raw.jpg`) and the item it belongs to
  (`item.json`: title, description, quote and the pointer position in frame pixels).
