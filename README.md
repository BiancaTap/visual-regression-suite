# Visual Regression Testing

Pixel-level UI regression testing with **Playwright's native screenshot comparison** (`toHaveScreenshot`). It catches _unintended visual changes_ — a drifted brand colour, a shifted card, a broken layout — that pass every functional test but still ship a broken-looking page. Baselines are committed to the repo; CI fails a build when the rendered UI diverges from them, and attaches baseline/actual/diff images for review.

> Functional tests prove the button _works_. Visual tests prove it still _looks right_. A colour regression or a 10-pixel layout shift sails through a functional suite untouched — visual regression is the layer that catches it, and it's increasingly a Senior/Lead interview topic precisely because it's fiddly to do _well_ (rendering determinism is the hard part).

## What it does

- **Baseline comparison** — full-page + per-component snapshots (nav, hero, stats, features) across **two viewports** (desktop 1280×800, mobile 390×844), compared against committed golden images.
- **Across deployments** — the app under test serves a baseline build (`v1`) and, with `?variant=v2`, a **regressed build** simulating a new deployment that introduced visual bugs. The _same_ tests catch the drift.
- **Dynamic-content masking** — the footer timestamp changes every load and is **masked** out of the comparison, so it can't make the snapshot flaky.
- **Detection proof** — a baseline-free "contract test" ([`detection.spec.ts`](tests/detection.spec.ts)) captures v1 and v2 in one run and asserts (via `pixelmatch`) that the diff actually fires — large for the regression, ~zero for an identical build.

## Example: a caught regression

The `v2` deployment drifts the brand colour blue → purple, turns the buttons into pills, shrinks the hero heading, and knocks a feature card out of alignment. None of that breaks a functional test. The visual diff catches all of it (changed pixels highlighted):

| Baseline (v1)                          | Diff — regression highlighted  |
| -------------------------------------- | ------------------------------ |
| ![baseline](docs/example-baseline.png) | ![diff](docs/example-diff.png) |

Running the suite against that deployment (`npm run test:regressed`):

```
✓ stats component matches the baseline          # unchanged → correctly passes
✘ nav component      3,944 pixels differ         # brand colour + pill buttons
✘ hero component     (colour + heading size)
✘ features component (card knocked out of line)
✘ full page          37,173 pixels differ (dimensions shifted 954→965px)
```

Note the **`stats` component still passes** — the harness flags what changed and ignores what didn't. No false positives.

## Determinism — the hard part (and how it's handled)

Screenshots are only useful if a diff means a _real_ change, not rendering noise. This suite pins down every source of variance:

| Source of noise                       | How it's controlled                                                                                                                          |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Animations / caret**                | `animations: 'disabled'`, `caret: 'hide'` in every comparison                                                                                |
| **Dynamic content**                   | the timestamp is `mask`ed; nothing else changes between loads                                                                                |
| **Sub-pixel anti-aliasing**           | `maxDiffPixelRatio: 0.02` tolerance — absorbs AA noise, still catches real diffs (which move far more than 2%)                               |
| **Device scaling**                    | `deviceScaleFactor: 1`, `scale: 'css'`                                                                                                       |
| **Small changes lost in a big image** | **component-level** snapshots, so a button-sized change is a large fraction of _its_ image                                                   |
| **OS font rasterisation**             | screenshots are **platform-tagged** (`snapshots/<project>/win32/…`) and **CI runs on the same OS** they were generated on (`windows-latest`) |

**Cross-platform baselines are the real-world catch:** a screenshot taken on Windows won't match one taken on Linux (font rendering differs), so baselines are OS-specific. This repo commits `win32` baselines and runs CI on `windows-latest`. **The production-scale answer** is to generate _and_ run inside the official Playwright Docker image so Linux baselines match Linux CI exactly — the same config works there; only the committed baseline platform changes.

## Project layout

```
app/
├── index.html   styles.css      # the site under test (a landing page)
├── regressions.css              # the v2 "deployment": intentional visual bugs
└── server.mjs                   # static server; injects regressions on ?variant=v2
tests/
├── visual.spec.ts               # baseline comparisons (full page + components × 2 viewports)
└── detection.spec.ts            # pixelmatch proof the diff actually fires
snapshots/<project>/win32/       # committed golden images (the baselines)
playwright.config.ts             # determinism settings + baseline path template
.github/workflows/ci.yml         # lint/typecheck → visual tests → upload diffs (windows-latest)
```

## Getting started

```bash
npm install
npm run install:browsers        # one-time: Playwright Chromium

npm test                        # compare the UI against committed baselines
npm run test:regressed          # demo: run against the regressed v2 deployment (fails, by design)
npm run report                  # open the HTML report (baseline / actual / diff)
```

### Updating baselines

When a UI change is **intentional**, refresh and commit the new goldens:

```bash
npm run test:update             # re-render baselines from the current UI
git add snapshots/              # review the image diff in the PR, then commit
```

Because baselines are committed images, a UI change shows up in the pull request as a **reviewable before/after** — the diff is the conversation.

## Why Playwright native (not Percy/Applitools)

Playwright's built-in comparison keeps the whole thing **self-contained and free**: baselines live in the repo, no external account or API token, and CI needs no secrets — ideal for a public reference project. **Percy / Applitools** add value at scale (managed cross-browser/-platform rendering, AI-assisted "ignore this kind of change" diffing, a review UI), at the cost of a third-party service and per-snapshot pricing. The test structure here — component + full-page snapshots, masking, a baseline workflow — transfers directly to either; only the assertion call changes.

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml): format + typecheck + lint gate → `npx playwright install chromium` → visual tests against the committed baselines on **windows-latest**. On failure it uploads the Playwright report bundling **baseline / actual / diff** images, so a visual change is reviewable straight from the run.
