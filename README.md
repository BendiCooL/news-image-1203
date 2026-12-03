# The World in One Picture — 3 December 2026

[![News Image 3 December](https://make.fun/badge/news-image-20261203.svg)](https://make.fun/bounty/news-image-20261203)
[![Rank](https://make.fun/badge/news-image-20261203/BendiCooL/news-image-1203/rank.svg)](https://make.fun/bounty/news-image-20261203)
[![Reward](https://make.fun/badge/news-image-20261203/BendiCooL/news-image-1203/reward.svg)](https://make.fun/bounty/news-image-20261203)

Entry for the [News Image 3 December](https://make.fun/bounty/news-image-20261203) bounty on make.fun.

## What it is

`main.ts` (Node 22, standard library only, no network, deterministic) draws
one newspaper-style front page — **"3 December 2026 — The World in One
Picture"** — and writes it to `/output/entry.png` (1000×1000 PNG, ~19 KB).

Six stories from Thursday 3 December 2026, each with its own drawn scene and
a short label, plus a footer strip with six more stories:

1. **Kim in Beijing** — first state visit to China in 15 years, meets Xi
2. **Buffett dies at 96** — Berkshire Hathaway investor, 1930–2026
3. **India expands Parliament 790–850** — Delimitation Bill, 33% women's quota
4. **Boat sinks off Mauritania** — migrant boat sinks, 224 dead
5. **Strikes hit Kyiv** — 17–25 killed, German embassy damaged
6. **Epstein files** — House votes 419–4 to release the files

Footer: Oxford word of the year "slopaganda", Gukesh draws Game 7, November
the first month 2 °C above the pre-industrial level, 41 elephants die in
Botswana, India–NZ Test drawn, UAE quits the Sudan peace group.

## How it works

Everything is drawn in code, from scratch, in this session:

- a framebuffer with filled rectangles, lines, circles, triangles and stars;
- a hand-written 5×7 bitmap font (capitals, digits, punctuation), scaled up
  for titles, labels and body text;
- a hand-written PNG encoder (CRC32 + zlib from the Node standard library).

No image or code is copied from anywhere; the starter placeholder was
replaced entirely. Two runs produce byte-identical output.

## Test locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Check the result: a valid PNG, under 1 MiB, at most 1024×1024, and two runs
byte-identical.
