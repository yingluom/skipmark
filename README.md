# SkipMark

Paste timestamped subtitles, AI flags likely ad/sponsor segments, you
confirm each one, then export skip segments in a community-compatible format.

Built for Merry Shipmas 2026 (Open build + Nebius Power-Up: analysis runs on
open models via Nebius Token Factory, Qwen3-235B).

## How it works

1. Paste subtitle lines with timestamps (`00:05:40 …`).
2. Analyze: Nebius AI mode if you provide your own Token Factory key
   (kept in page memory only), otherwise a local rule engine that runs
   fully offline.
3. Confirm/reject each candidate, adjust start/end seconds.
4. Export JSON (`startTime`/`endTime`/`category`, optional `videoID`) or
   plain text (`05:40-06:30 sponsor`).

Privacy: subtitle text is used only for the current analysis. Nothing is
stored, and nothing is submitted anywhere automatically — you export and
submit yourself.

## Run locally

```sh
cd skipmark
python3 -m http.server 8000
# open http://localhost:8000
node test.mjs   # acceptance tests (3 samples)
```

## Status

v0.1 (2026-12-12), built during the Merry Shipmas sprint.
