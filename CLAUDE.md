# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Personal experiments/lab repo for comparison pages with different presentation forms. Currently: a reusable 3D cube comparison template (`shared/`) with two instances — `cube/index.html` (示例数据) and `llm/index.html` (真实数据，Artificial Analysis 2026-12-31 snapshot) — positioning LLMs on three axes: 推理 (reasoning, X), 成本 (cost, Y), 速度 (speed, Z).

## Running

No build system, package manager, or linter. Open a comparison page directly in a browser (no server needed), or serve the repo root and visit `/cube/`:

```sh
python -m http.server
```

Core logic tests (Node, no dependencies):

```sh
node tests/cube-core.test.js
```

Requires network access: Three.js r128 and OrbitControls are loaded from jsDelivr CDN (`examples/js`, global `THREE`, non-module scripts).

## Architecture

- **`shared/cube-core.js`** — pure data logic, no DOM/THREE: config validation, per-axis normalization to 0–100 (`better: 'high' | 'low'`; `better` only affects scoring and direction text), cube coordinates (`L = 4`; raw values always run min→max outward from the origin corner `(-2,-2,+2)` along the +X/+Y/−Z tick edges), weighted composite + rank, color/radius mapping, ticks. UMD-style: `window.CubeCore` in browser, `require()` in Node.
- **`shared/cube3d.js`** — rendering + UI: exposes `Cube3D.mount(config)`. Creates HUD/legend/toolbar/tooltip/overlay DOM, Three scene (wireframe cube, back-face grids, ticks, two-line axis labels, glowing spheres, entrance animation), OrbitControls, hover linkage, click focus/isolate, tooltip, auto-rotate/reset, responsive/reduced-motion/error states.
- **`shared/cube3d.css`** — all styles + design tokens (`--bg`, `--accent`, `--text`, `--sub`, `--panel`, `--border`), dark palette (`#0d1017` background, `#f2c744` accent).
- **`cube/index.html`** — reference page: HTML skeleton + `Cube3D.mount({...})` config only. New 3D comparison pages copy this skeleton into `<slug>/index.html` and change the config.
- **`tests/cube-core.test.js`** — Node built-in `assert` tests for `cube-core.js`.
- **`docs/superpowers/specs/2026-12-31-cube-template-design.md`** — template design spec (config contract, data flow, interactions).

## Notes

- Axis order is coupled: `axes[0] → X`, `axes[1] → Y`, `axes[2] → Z` drives coordinates, axis label positions, and tick edge placement. The three tick edges radiate from the origin corner `(-2,-2,+2)` along +X, +Y, −Z, so every axis reads small→large outward from the origin (the origin corner is the per-axis minimum); `better` never flips geometry or tick order.
- Item positions, ticks and tooltip values come from `CubeCore.buildModel`; the view never normalizes data itself.
- UI text is Chinese — keep new labels/tooltips in Chinese.
- `prefers-reduced-motion` disables the entrance animation and auto-rotate by default.
