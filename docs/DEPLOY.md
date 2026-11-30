# Deploying Snagproof

One Docker image, one Fly machine, one process, one volume at `/data`. Everything is copy-pasteable from
the repo root. Nothing here prints a secret.

## What's in the image

- **Stage `web`** (node 22 + pnpm 9.15): `VITE_DATA=live pnpm -C web build` writes the PWA to
  `snagproof/static/`. The build fails if a live build would ship `static/mock-api/`.
- **Stage `base`** (python 3.11 on Debian 13 "trixie"):
  - ffmpeg 7.1 with zscale: HLG/PQ uploads are tonemapped by `zscale` + `tonemap=hable` (ingest `hdr_method=zscale`); a Mac without zscale uses the same curve baked into a `lut3d` LUT (`tests/test_color.py` checks both)
  - Pango, HarfBuzz and Cairo, plus DejaVu fonts for WeasyPrint
  - `uv sync --frozen --no-dev` into `/app/.venv`
  - the code, the static build, `scripts/`, `fixtures/cache`, `fixtures/pipeline`, `eval/`, and `demo/` (if it exists), so `scripts/seed.py` (the seed step) can run inside the container
- **Stage `test`**: `docker build --target test .` runs `tests/test_ingest.py`, `tests/test_report.py` and `tests/test_api_core.py` inside the image. This is the real check that ffmpeg and WeasyPrint work in production.
- **Stage `runtime`** (the default, about 1.1 GB):
  - `scripts/entrypoint.sh` gives `/data` to the `punch` user (uid 1000), then drops root
  - the app runs `uvicorn snagproof.api.app:app` with one worker. There must be one process, because the 2-job cap and the demo upload limit are per process.
  - `HEALTHCHECK` polls `GET /healthz`
  - environment: `DATA_DIR=/data`, `SNAGPROOF_CACHE=readwrite`, `FIXTURE_CACHE_DIR=/app/fixtures/cache`

## Local run

```bash
make docker                                   # docker build -t snagproof .
docker build --target test -t snagproof:test . # in-image tests (~1 min after the first build)
docker run --rm -d -p 8010:8000 -v snagproof-local:/data --name pw snagproof
curl -s localhost:8010/healthz                # {"ok":true,...}
curl -s -o /dev/null -w "%{http_code}\n" localhost:8010/   # 200 (the PWA)
docker rm -f pw
```

The container reads no `.env`, because `.dockerignore` keeps secrets out of the image. To try real model
calls locally, pass keys with `--env-file .env`. Every upload then makes live calls, so watch
`data/cost_ledger.jsonl` and the $25 cap.

## Deploy to Fly (one-time setup, then `make deploy`)

Prerequisite: `deploy auth whoami` shows your account.

```bash
# 1. The app. If the name is taken, pick another and change `app` and APP_BASE_URL in deploy.toml,
#    and the `-a snagproof` flags below.
deploy apps create snagproof

# 2. The volume (SQLite + uploads + media + cache), in the same region as deploy.toml's primary_region.
deploy volumes create snagproof_data --region ewr --size 3 -a snagproof -y

# 3. Secrets, straight from .env without printing them (only non-empty lines are sent).
grep -E '^(LLM_API_KEY|cloudhost_API_KEY|SLACK_WEBHOOK_URL|RESEND_API_KEY|EMAIL_FROM)=.+' .env \
  | deploy secrets import -a snagproof
deploy secrets list -a snagproof        # names and digests only

# 4. Build on Fly's builders and start the machine.
deploy deploy --remote-only             # later deploys: make deploy (= deploy deploy)
```

`deploy.toml` keeps one machine always on (`auto_stop_machines = false`, `min_machines_running = 1`), because
the job worker runs inside the web process. On a trial account, Fly stops the machine after 5 minutes
regardless of these settings: add a card (https://example.app/trial) so `min_machines_running = 1` is honoured,
and then `deploy status -a snagproof` should stay "started". It mounts `snagproof_data` at `/data` and health-checks
`/healthz`. Deploys use `strategy = "immediate"`, since one volume can attach to only one machine. On Fly,
`FLY_APP_NAME` is set, so the demo upload limit keys on `deploy_Client-IP`.

## Smoke test the live URL

```bash
APP=https://snagproof.example.app
curl -s $APP/healthz                                   # {"ok":true,"demo_mode":true,...}
curl -s -o /dev/null -w "%{http_code}\n" $APP/          # 200
curl -s -o /dev/null -w "%{http_code}\n" $APP/mock-api/projects.json   # 404 (no mock data in a live build)

PID=$(curl -s -X POST $APP/api/projects -H 'content-type: application/json' \
  -d '{"name":"Smoke test","rooms":["Kitchen"]}' | python3 -c "import json,sys;print(json.load(sys.stdin)['id'])")

# A 6 s synthetic clip (macOS `say` narration; --tone elsewhere). Processing it makes LIVE model calls
# (a few cents). Skip this block if you only want to check the deploy.
uv run python scripts/synth_clip.py --out .verify/smoke --duration 6 --portrait
WID=$(curl -s -F kind=initial -F clips=@.verify/smoke/walk.mp4 $APP/api/projects/$PID/walks \
  | python3 -c "import json,sys;print(json.load(sys.stdin)['walk_id'])")
for i in $(seq 1 90); do
  S=$(curl -s $APP/api/walks/$WID/progress | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['status'],d['stage'],d['error'] or '')")
  echo "$S"; case "$S" in done*|failed*) break;; esac; sleep 2
done
curl -s -H "Range: bytes=0-99" -o /dev/null -w "%{http_code} %{size_download}\n" $APP/media/walks/$WID/display.mp4  # 206 100
curl -s -o /tmp/punch-report.pdf -w "%{http_code} %{content_type}\n" $APP/api/projects/$PID/report.pdf       # 200 application/pdf
```

Then open `https://snagproof.example.app` on an iPhone (or Playwright's `iPhone 15 Pro` profile) and check the
punch list loads.

## Seed the demo project (`make seed`)

`scripts/seed.py` creates project `prj_demo` ("Unit 2B final punch", with a fictional trades directory),
then replays the recorded walks through the real pipeline from the cache, at $0. It forces
`SNAGPROOF_CACHE=readonly`, ignores any real Slack or Resend key while it runs, and stops on a cache miss,
naming the walk and stage. Walk ids are stable (`wlk_demo_<walk>`), so re-running is safe; `--reset`
starts the demo project over.

**On Fly, import a snapshot; don't re-run the pipeline.** cloud_Open prompts include JPEG frames that
ffmpeg extracts at run time. The image's ffmpeg (7.1, Linux) extracts different bytes than the Mac where
the walks were recorded, so a replay in the container misses the cache at `write_items`. Checked: the
synthetic walk misses there. So seed on the machine that recorded the walks, export it, and import the
snapshot on Fly. The import writes rows and media only, and makes no model calls:

```bash
# On the recording machine (cache hits here):
uv run python scripts/seed.py --reset --export demo/seed_snapshot.tar.gz --video-crf 28   # real walks (keeps the auto-sends)
#   or, before they exist:  uv run python scripts/seed.py --walks synth_walk --reset --export demo/seed_snapshot.tar.gz

# Put it on the volume (or bake it: demo/ is copied into the image; rebuild + deploy):
deploy ssh sftp shell -a snagproof      # then:  put demo/seed_snapshot.tar.gz /data/seed_snapshot.tar.gz
deploy ssh console -a snagproof -C "chown punch:punch /data/seed_snapshot.tar.gz"

# Import as the app user. `deploy ssh console` runs as root, and root-owned files in /data (the SQLite
# database and its WAL) would lock the app out:
deploy ssh console -a snagproof -C "sh -c 'cd /app && setpriv --reuid=punch --regid=punch --init-groups /app/.venv/bin/python scripts/seed.py --import /data/seed_snapshot.tar.gz'"
```

A snapshot holds the demo project's rows plus each walk's public media and `stages/` (display.mp4,
poster.jpg, meta.json, stages/*.json, items/**). It leaves out audio.wav and tracker*.mp4: about 0.4 MB for
the synthetic walk, and mostly display.mp4 for real walks. `--import` replaces the demo project.

Recording the real walks: use the demo rooms, because the rooms and their order are part of the prompts:
`uv run python scripts/record.py --full --rooms Kitchen Bathroom Bedroom Hallway "Living room"`. The seed
finds the media in `data/record/<walk>/` and the cache entries in `fixtures/cache/`, where record.py
promotes them. For recordings made with other rooms, put `{"rooms": [...], "keywords": [...]}` in
`demo/recording.json` or `data/record/recording.json`, or pass `--rooms`.

Locally: `make seed` (= `uv run python scripts/seed.py`), or `uv run python scripts/seed.py --walks synth_walk`.

With `DEMO_MODE=true` (`/healthz` reports `demo_mode`), the app shows the banner "This is a demo project. Upload your own walk to try it live."

**Re-seed on Fly (automatic).** The image bakes `demo/seed_snapshot.tar.gz` (gitignored, but `deploy deploy`
ships the working directory and `.dockerignore` doesn't exclude `demo/`). With `DEMO_RESEED=true`
(deploy.toml) the app imports it on every boot, so every deploy, and nightly at `DEMO_RESEED_AT` (03:00
America/New_York): `scripts/seed.py --import` as the app user, after the job worker is idle (it waits, it
never interrupts a walk). The import replaces `prj_demo` wholesale, so visitors' walks in it are gone and
the demo opens like the snapshot; other projects stay. Each run is logged (`deploy logs | grep re-seed`); a
missing snapshot is logged and skipped. Re-export the snapshot and `deploy deploy` to change the demo.

**Spend caps.** `COST_DAILY_CAP_USD` (deploy.toml: 10) caps live spend per calendar day in America/New_York;
`COST_CAP_USD` (deploy.toml: 60) caps the whole ledger. A walk that would pass either fails with a readable
message; cached calls are free. Budget left: `deploy ssh console -a snagproof -C "/app/.venv/bin/python
/app/scripts/budget.py"`. `DEMO_UPLOADS_PER_HOUR` (deploy.toml: 6) limits uploads per device per hour.

## Operations

```bash
deploy logs -a snagproof                       # app + job worker logs
deploy status -a snagproof                     # machine, health checks
deploy ssh console -a snagproof                # shell (root; see the seeding note)
deploy ssh sftp get /data/cost_ledger.jsonl -a snagproof   # live spend ledger
deploy volumes list -a snagproof
deploy ssh console -a snagproof -C "chown -R punch:punch /data"   # repair ownership (the entrypoint only fixes 2 levels deep)
```

- A restart re-queues interrupted jobs, and the pipeline resumes from the last finished stage.
- Back up: `deploy ssh sftp get /data/snagproof.sqlite3`. Stop traffic first, or copy the `-wal` file too.
- Turn off automatic sending without a rebuild: `deploy secrets set AUTO_SEND=0 -a snagproof`. Setting a secret restarts the machine.

## Known gaps

- Item numbers in the PDF use DejaVu Sans. Archivo isn't embedded in the PDF; the web app self-hosts it.
