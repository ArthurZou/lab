# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Personal experiments/lab repo for comparison pages with different presentation forms. Currently: a reusable 3D cube comparison template (`shared/`) with two instances — `cube/index.html` (示例数据) and `llm/index.html` (真实数据，Artificial Analysis 2026-12-31 snapshot) — positioning LLMs on three axes: 推理 (reasoning, X), 成本 (cost, Y), 速度 (speed, Z). Pages support 1 / 2 / 3 维筛选：未选维度压到原点角一侧（2 维落在立方体面、1 维落在刻度棱），按所选维度重归一化权重重算综合分；名称常显于球体内部，右上角榜单默认展示全部条目。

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

- **`shared/cube-core.js`** — pure data logic, no DOM/THREE: config validation, `buildModel(config, { activeKeys })` optional dimension subset (unselected axes flattened to the origin corner side, weights renormalized over selected axes, non-empty `activeKeys` subset of axis keys), per-axis normalization to 0–100 (`better: 'high' | 'low'`; `better` only affects scoring and direction text), cube coordinates (`L = 4`; raw values always run min→max outward from the origin corner `(-2,-2,+2)` along the +X/+Y/−Z tick edges), weighted composite + rank, color/radius mapping (`radius` 0.20–0.36), ticks. `legendTop` defaults to all valid items. UMD-style: `window.CubeCore` in browser, `require()` in Node.
- **`shared/cube3d.js`** — rendering + UI: exposes `Cube3D.mount(config)`. Creates HUD with dimension filter chips, scrollable full legend, toolbar/tooltip/overlay DOM, Three scene (wireframe cube, per-axis groups toggled by filter, back-face grids, ticks, two-line axis labels, glowing spheres, in-ball wrapped name sprites with contrast text and depth-aware camera offset), OrbitControls, hover linkage, dimension filtering (in-place model rebuild + 350ms tween, tooltip shows selected axes only), click focus/isolate, tooltip, auto-rotate/reset, responsive/reduced-motion/error states.
- **`shared/cube3d.css`** — all styles + design tokens (`--bg`, `--accent`, `--text`, `--sub`, `--panel`, `--border`), dark palette (`#0d1017` background, `#f2c744` accent).
- **`cube/index.html`** — reference page: HTML skeleton + `Cube3D.mount({...})` config only. New 3D comparison pages copy this skeleton into `<slug>/index.html` and change the config.
- **`tests/cube-core.test.js`** — Node built-in `assert` tests for `cube-core.js`.
- **`docs/superpowers/specs/2026-12-31-cube-template-design.md`** — template design spec (config contract, data flow, interactions).
- **`docs/superpowers/specs/2026-12-31-cube-labels-legend-filter-design.md`** — labels-in-ball, full leaderboard, dimension filter spec.

## Notes

- Axis order is coupled: `axes[0] → X`, `axes[1] → Y`, `axes[2] → Z` drives coordinates, axis label positions, and tick edge placement. The three tick edges radiate from the origin corner `(-2,-2,+2)` along +X, +Y, −Z, so every axis reads small→large outward from the origin (the origin corner is the per-axis minimum); `better` never flips geometry or tick order.
- Item positions, ticks and tooltip values come from `CubeCore.buildModel`; the view never normalizes data itself.
- UI text is Chinese — keep new labels/tooltips in Chinese.
- `prefers-reduced-motion` disables the entrance animation and auto-rotate by default.
- Dimension filter flattens unselected axes to the origin corner side (X `-2` / Y `-2` / Z `+2`, i.e. raw `u = 0`), so 2 selected axes lie on the cube face containing the origin corner and 1 selected axis lies on its tick edge; hidden axes' tick/label groups are toggled via `visible`.
- Names render inside spheres as wrapped canvas sprites scaled to the ball diameter; no external label collision layout. Default camera `CAM_HOME` is `[-2.5, 4.6, -9.2]` (same radius/elevation, rotated azimuth to reduce occlusion).
