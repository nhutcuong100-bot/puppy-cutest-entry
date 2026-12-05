# STRATEGY.md — Draw the Cutest Puppy

## Intent (one sentence)
A tiny golden puppy with huge sparkling eyes peeking up over a soft blanket makes the viewer say "aww" in the first second.

## Why this composition wins
- The brief's own words — "floppy ears, big round eyes, tiny paws that haven't grown into them yet" — point at a peekaboo composition: head + two tiny paws over a blanket edge, eyes looking up at the viewer. The generic entry is a full face centred on a plain background; this departs from it for a reason drawn from the brief itself.
- First-glance cuteness: eyes are the largest feature (radius 54 on a 300-radius head), with double highlights + sparkle; upward gaze reads as the puppy looking at you.
- Craft: warm cream-to-peach gradient with a soft glow, terracotta-rose blanket with stitched edge, blush, whisker dots, nose shine, tiny heart accent. Geometry built on a 1024 grid with 2x supersampling for smooth edges; silhouette and intent survive at 64px and in grayscale (verified).
- Originality: peekaboo framing + paws as the second subject, not a plain portrait.
- Fit: clearly a cute puppy, drawn entirely with code (shapes, pixels, procedural drawing — no photo, no copied artwork).

## How it is built
`main.ts` (Node 22, stdlib only: `node:fs`, `node:path`, `node:zlib`) contains a small rasterizer (ellipse/circle/rounded-rect/polygon/line with rotation, source-over blending) rendering at 2x supersampling, a hand-rolled PNG encoder (CRC32 + zlib deflate), and the scene. It writes exactly one file: `<MAKEFUN_OUTPUT_DIR>/entry.png` (default `/output/entry.png`), 1024x1024, ~25 KB — well under the 1 MiB gate.

## Challengers beaten in blind panel (3 judges, both presentation orders)
- V1 "Peek-over-blanket" (this entry) — panel winner, 9-0 vs V2 and V3.
- V2 "Big-face portrait" — face fills the frame, huge eyes, red bow; strong but the generic motif.
- V3 "Tilted-head play" — tilted head, tongue out, ball; lost — perked ear reads cat-like at first glance (fit failure) and the ball band renders oddly.
- Panel: BT beats both anchors, 95% CI separated, raw + length-controlled win rate 1.0, flip 0%, Krippendorff alpha 1.0 — verdict SUBMIT (panel_stats.py). Votes + stats in the work folder.
