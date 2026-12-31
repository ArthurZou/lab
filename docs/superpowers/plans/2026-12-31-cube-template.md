# 3D 对比模板（cube）实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把单文件 `cube/index.html` 重构为“共享运行时 + 每页配置”的 3D 立方体对比模板，并用大模型推理/成本/速度对比作为第一个实例。

**Architecture:** `shared/cube-core.js` 承担全部纯数据逻辑（校验、归一化、综合分、排名、颜色、半径、刻度），可在 Node 里单测；`shared/cube3d.js` 负责 Three.js 场景、DOM 与交互，暴露 `Cube3D.mount(config)`；`shared/cube3d.css` 提供样式；`cube/index.html` 只保留页面骨架 + 配置对象。无构建、无 npm 依赖，保持 `file://` 可直接打开。

**Tech Stack:** 原生 HTML/CSS/JS（非 module 脚本）、Three.js r128 + OrbitControls（jsDelivr CDN，global `THREE`）、Node 内置 `assert` 测试。

**Spec:** `docs/superpowers/specs/2026-12-31-cube-template-design.md`

## Global Constraints

- 无构建、无 npm 依赖；`shared/*.js` 为非 module 脚本，`file://` 下可直接运行。
- Three.js 保持 r128 CDN（`https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js` 与 `https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js`）。
- 界面文案全部中文；深色底 `#0d1017` + 强调色 `#f2c744` 基调不变。
- 轴序耦合：`axes[0]→X`、`axes[1]→Y`、`axes[2]→Z` 同时驱动坐标映射、轴标签位置与刻度放置。
- Git 提交规则（用户全局约定，优先级最高）：**不添加任何 Claude 署名 / `Co-Authored-By` 行**；作者必须为 `zouzhi <zouz2@chinatelecom.cn>`，所有 commit 命令用 `git -c user.name="zouzhi" -c user.email="zouz2@chinatelecom.cn" commit -m "..."`，禁止 `--no-verify` 以外的绕过参数（本仓库无 hooks）。
- 工作分支：`feat/cube-3d-template`（spec 已在此分支提交）。所有命令在仓库根目录 `D:\lab` 执行。
- 单测命令：`node tests/cube-core.test.js`（失败退出码 1）。

---

### Task 1: cube-core 基础（校验、归一化、综合分、排名、脏数据、空数据）

**Files:**
- Create: `shared/cube-core.js`
- Test: `tests/cube-core.test.js`

**Interfaces:**
- Produces（浏览器 `window.CubeCore` / Node `module.exports`）：
  - `validateConfig(config): void`（非法时抛中文 `Error`）
  - `buildModel(config): Model`；本任务返回的模型结构：
    ```
    {
      title, subtitle, note, showLabels, legendTop,
      axes: [{ key, label, unit, better, color }],
      weights: { [key]: normalizedWeight },
      compositeRange: { min, max },
      items: [{ name, raw:{[key]:number}, score:{[key]:0..100}, pos:[x,y,z], composite, rank, sourceIndex }],
      warnings: [string]
    }
    ```
    坐标 `pos = (score/100 - 0.5) * 4`；`axes[0]→x, axes[1]→y, axes[2]→z`；默认颜色 `['#8fd36b','#46b0e0','#f2c744']`；`better` 缺省 `'high'`；`unit` 缺省 `''`；`legendTop` 缺省 6；`showLabels` 缺省 `'hover'`。
  - Task 2 会在同一文件上追加 `colorAt / STOPS / formatRaw / tickText` 与 `compositeT / color / radius / ticks / directionText / subText / min / max` 字段。

- [ ] **Step 1: 写失败测试 `tests/cube-core.test.js`**

```js
'use strict';
const assert = require('assert');
const path = require('path');
const CubeCore = require(path.join(__dirname, '..', 'shared', 'cube-core.js'));

let passed = 0, failed = 0;
function test(name, fn){
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (err) { failed++; console.error('  FAIL ' + name + '\n       ' + (err && err.message)); }
}
function approx(actual, expected, eps){
  eps = eps === undefined ? 1e-9 : eps;
  assert.ok(Math.abs(actual - expected) <= eps, 'expected ' + expected + ', got ' + actual);
}
function baseConfig(overrides){
  const cfg = {
    title: '测试',
    axes: [
      { key: 'a', label: '轴A', unit: 'u', better: 'high' },
      { key: 'b', label: '轴B', better: 'low' },
      { key: 'c', label: '轴C', better: 'high' },
    ],
    items: [
      { name: '甲', a: 10, b: 5, c: 100 },
      { name: '乙', a: 20, b: 1, c: 50 },
      { name: '丙', a: 30, b: 3, c: 100 },
    ],
  };
  return Object.assign(cfg, overrides || {});
}

test('high 轴归一化：min→0, max→100, 中点→50', function(){
  const m = CubeCore.buildModel(baseConfig());
  approx(m.items[0].score.a, 0);
  approx(m.items[1].score.a, 50);
  approx(m.items[2].score.a, 100);
});

test('low 轴反向归一化：min→100, max→0', function(){
  const m = CubeCore.buildModel(baseConfig());
  approx(m.items[0].score.b, 0);   // b=5 最大 → 最差
  approx(m.items[1].score.b, 100); // b=1 最小 → 最好
  approx(m.items[2].score.b, 50);
});

test('坐标映射：按 axes 顺序 x/y/z，0 分→-2，100 分→+2', function(){
  const m = CubeCore.buildModel(baseConfig());
  assert.deepStrictEqual(m.items[0].pos, [-2, -2, 2]);
  assert.deepStrictEqual(m.items[1].pos, [0, 2, -2]);
  assert.deepStrictEqual(m.items[2].pos, [2, 0, 2]);
});

test('等值轴与单条数据：得分 50，坐标 0，无 NaN', function(){
  const cfg = baseConfig({ items: [ { name: '唯一', a: 7, b: 2, c: 9 } ] });
  const m = CubeCore.buildModel(cfg);
  assert.strictEqual(m.items.length, 1);
  assert.strictEqual(m.items[0].score.a, 50);
  assert.strictEqual(m.items[0].score.b, 50);
  assert.strictEqual(m.items[0].pos[0], 0);
  approx(m.items[0].composite, 50);
  assert.ok(m.items[0].pos.every(function(v){ return !Number.isNaN(v); }));
});

test('综合分：缺省等权', function(){
  const m = CubeCore.buildModel(baseConfig());
  approx(m.weights.a, 1 / 3);
  approx(m.items[0].composite, 100 / 3);
  approx(m.items[1].composite, 50);
  approx(m.items[2].composite, 250 / 3);
});

test('综合分：自定义权重按总和归一化', function(){
  const m = CubeCore.buildModel(baseConfig({ weights: { a: 2, b: 1, c: 1 } }));
  approx(m.weights.a, 0.5);
  approx(m.weights.b, 0.25);
  approx(m.weights.c, 0.25);
  approx(m.items[0].composite, 25);
  approx(m.items[1].composite, 50);
  approx(m.items[2].composite, 87.5);
});

test('排名：综合分降序、rank 连续', function(){
  const m = CubeCore.buildModel(baseConfig());
  assert.strictEqual(m.items[0].rank, 3);
  assert.strictEqual(m.items[1].rank, 2);
  assert.strictEqual(m.items[2].rank, 1);
});

test('排名：并列时保持原始顺序', function(){
  const cfg = baseConfig({ items: [
    { name: 'A', a: 50, b: 5, c: 100 },
    { name: 'B', a: 50, b: 5, c: 100 },
    { name: 'C', a: 0, b: 5, c: 0 },
  ]});
  const m = CubeCore.buildModel(cfg);
  assert.strictEqual(m.items[0].rank, 1);
  assert.strictEqual(m.items[1].rank, 2);
  assert.strictEqual(m.items[2].rank, 3);
});

test('脏数据行被跳过并记录 warnings，sourceIndex 保留', function(){
  const cfg = baseConfig({ items: [
    null,
    { name: '', a: 1, b: 1, c: 1 },
    { name: '缺字段', a: 1, b: 1 },
    { name: '字符串', a: '5', b: 1, c: 1 },
    { name: 'NaN', a: NaN, b: 1, c: 1 },
    { name: '正常', a: 10, b: 2, c: 20 },
  ]});
  const m = CubeCore.buildModel(cfg);
  assert.strictEqual(m.items.length, 1);
  assert.strictEqual(m.items[0].name, '正常');
  assert.strictEqual(m.items[0].sourceIndex, 5);
  assert.strictEqual(m.warnings.length, 5);
  m.warnings.forEach(function(w){ assert.ok(/^items\[\d+\] 已跳过：/.test(w)); });
});

test('空 items：返回空模型不抛错', function(){
  const m = CubeCore.buildModel(baseConfig({ items: [] }));
  assert.deepStrictEqual(m.items, []);
  assert.strictEqual(m.compositeRange.min, 0);
  assert.strictEqual(m.compositeRange.max, 0);
});

test('配置错误：缺少 title', function(){
  const cfg = baseConfig(); delete cfg.title;
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /title/);
});

test('配置错误：axes 不是 3 条', function(){
  const cfg = baseConfig(); cfg.axes = cfg.axes.slice(0, 2);
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /axes/);
});

test('配置错误：轴 key 重复', function(){
  const cfg = baseConfig();
  cfg.axes[1] = { key: 'a', label: '重复', better: 'high' };
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /重复/);
});

test('配置错误：非法 better', function(){
  const cfg = baseConfig(); cfg.axes[0].better = 'higher';
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /better/);
});

test('配置错误：非法 showLabels', function(){
  const cfg = baseConfig(); cfg.showLabels = 'always';
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /showLabels/);
});

test('配置错误：weights 含未知 key', function(){
  const cfg = baseConfig(); cfg.weights = { a: 1, b: 1, c: 1, z: 1 };
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /weights/);
});

test('配置错误：weights 缺少某条轴', function(){
  const cfg = baseConfig(); cfg.weights = { a: 1, b: 1 };
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /weights/);
});

test('配置错误：weights 为负', function(){
  const cfg = baseConfig(); cfg.weights = { a: -1, b: 1, c: 1 };
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /weights/);
});

test('配置错误：weights 总和为 0', function(){
  const cfg = baseConfig(); cfg.weights = { a: 0, b: 0, c: 0 };
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /weights/);
});

test('配置错误：items 非数组', function(){
  const cfg = baseConfig(); cfg.items = 'x';
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /items/);
});

test('配置错误：legendTop 非正整数', function(){
  const cfg = baseConfig(); cfg.legendTop = 0;
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /legendTop/);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node tests/cube-core.test.js`
Expected: 报错退出（`Cannot find module ... shared/cube-core.js`），无任何 `ok`。

- [ ] **Step 3: 实现 `shared/cube-core.js`**

```js
(function(root, factory){
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CubeCore = factory();
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';

  var L = 4;
  var DEFAULT_COLORS = ['#8fd36b', '#46b0e0', '#f2c744'];

  function isObject(v){ return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isFiniteNumber(v){ return typeof v === 'number' && Number.isFinite(v); }
  function nonEmptyString(v){ return typeof v === 'string' && v.trim() !== ''; }

  function validateConfig(config){
    if (!isObject(config)) throw new Error('配置必须是一个对象');
    if (!nonEmptyString(config.title)) throw new Error('title 必须是非空字符串');
    if (config.subtitle !== undefined && typeof config.subtitle !== 'string') throw new Error('subtitle 必须是字符串');
    if (config.note !== undefined && typeof config.note !== 'string') throw new Error('note 必须是字符串');
    if (!Array.isArray(config.axes) || config.axes.length !== 3) throw new Error('axes 必须是恰好 3 条轴的数组');
    var seen = {};
    config.axes.forEach(function(axis, i){
      if (!isObject(axis)) throw new Error('axes[' + i + '] 必须是对象');
      if (!nonEmptyString(axis.key)) throw new Error('axes[' + i + '].key 必须是非空字符串');
      if (seen[axis.key]) throw new Error('axes 的 key 重复：' + axis.key);
      seen[axis.key] = true;
      if (!nonEmptyString(axis.label)) throw new Error('axes[' + i + '].label 必须是非空字符串');
      if (axis.unit !== undefined && typeof axis.unit !== 'string') throw new Error('axes[' + i + '].unit 必须是字符串');
      if (axis.better !== undefined && axis.better !== 'high' && axis.better !== 'low') {
        throw new Error('axes[' + i + '].better 只能是 "high" 或 "low"');
      }
      if (axis.color !== undefined && !nonEmptyString(axis.color)) throw new Error('axes[' + i + '].color 必须是非空字符串');
    });
    if (config.weights !== undefined){
      if (!isObject(config.weights)) throw new Error('weights 必须是对象');
      Object.keys(config.weights).forEach(function(k){
        if (!seen[k]) throw new Error('weights 含未知轴 "' + k + '"');
      });
      var sum = 0;
      config.axes.forEach(function(axis){
        var w = config.weights[axis.key];
        if (!isFiniteNumber(w) || w < 0) throw new Error('weights.' + axis.key + ' 必须是有限非负数');
        sum += w;
      });
      if (!(sum > 0)) throw new Error('weights 总和必须大于 0');
    }
    if (config.legendTop !== undefined && !(Number.isInteger(config.legendTop) && config.legendTop >= 1)) {
      throw new Error('legendTop 必须是正整数');
    }
    if (config.showLabels !== undefined && ['hover', 'all', 'none'].indexOf(config.showLabels) === -1) {
      throw new Error('showLabels 只能是 "hover" | "all" | "none"');
    }
    if (!Array.isArray(config.items)) throw new Error('items 必须是数组');
  }

  function resolveAxes(config){
    return config.axes.map(function(a, i){
      return {
        key: a.key,
        label: a.label,
        unit: a.unit || '',
        better: a.better || 'high',
        color: a.color || DEFAULT_COLORS[i],
      };
    });
  }

  function normalizeWeights(axes, weights){
    var out = {};
    if (!weights){
      axes.forEach(function(a){ out[a.key] = 1 / axes.length; });
      return out;
    }
    var sum = 0;
    axes.forEach(function(a){ sum += weights[a.key]; });
    axes.forEach(function(a){ out[a.key] = weights[a.key] / sum; });
    return out;
  }

  function rowProblem(item, axes){
    if (!isObject(item)) return '不是对象';
    if (!nonEmptyString(item.name)) return 'name 必须是非空字符串';
    for (var i = 0; i < axes.length; i++){
      if (!isFiniteNumber(item[axes[i].key])) return axes[i].key + ' 必须是有限数字';
    }
    return '';
  }

  function buildModel(config){
    validateConfig(config);
    var axesCfg = resolveAxes(config);
    var weights = normalizeWeights(axesCfg, config.weights);
    var warnings = [];
    var rows = [];
    config.items.forEach(function(item, idx){
      var problem = rowProblem(item, axesCfg);
      if (problem){ warnings.push('items[' + idx + '] 已跳过：' + problem); return; }
      rows.push({ index: idx, item: item });
    });

    var ranges = {};
    axesCfg.forEach(function(a){
      var min = Infinity, max = -Infinity;
      rows.forEach(function(r){
        var v = r.item[a.key];
        if (v < min) min = v;
        if (v > max) max = v;
      });
      if (!rows.length){ min = 0; max = 0; }
      ranges[a.key] = { min: min, max: max };
    });

    var items = rows.map(function(r){
      var raw = {}, score = {}, pos = [];
      axesCfg.forEach(function(a){
        var v = r.item[a.key];
        var rg = ranges[a.key];
        var s = rg.max === rg.min ? 50 : (a.better === 'low'
          ? (rg.max - v) / (rg.max - rg.min) * 100
          : (v - rg.min) / (rg.max - rg.min) * 100);
        raw[a.key] = v;
        score[a.key] = s;
        pos.push((s / 100 - 0.5) * L);
      });
      var composite = 0;
      axesCfg.forEach(function(a){ composite += weights[a.key] * score[a.key]; });
      return {
        name: r.item.name,
        raw: raw,
        score: score,
        pos: pos,
        composite: composite,
        sourceIndex: r.index,
      };
    });

    var cMin = Infinity, cMax = -Infinity;
    items.forEach(function(it){
      if (it.composite < cMin) cMin = it.composite;
      if (it.composite > cMax) cMax = it.composite;
    });
    if (!items.length){ cMin = 0; cMax = 0; }

    var order = items.map(function(_, i){ return i; });
    order.sort(function(i, j){ return (items[j].composite - items[i].composite) || (i - j); });
    order.forEach(function(itemIdx, pos){ items[itemIdx].rank = pos + 1; });

    var axes = axesCfg.map(function(a){
      return { key: a.key, label: a.label, unit: a.unit, better: a.better, color: a.color };
    });

    return {
      title: config.title,
      subtitle: config.subtitle || '',
      note: config.note || '',
      showLabels: config.showLabels || 'hover',
      legendTop: config.legendTop || 6,
      axes: axes,
      weights: weights,
      compositeRange: { min: cMin, max: cMax },
      items: items,
      warnings: warnings,
    };
  }

  return {
    validateConfig: validateConfig,
    buildModel: buildModel,
  };
});
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node tests/cube-core.test.js`
Expected: 21 个 `ok`，结尾 `21 passed, 0 failed`，退出码 0。

- [ ] **Step 5: 提交**

```bash
git add shared/cube-core.js tests/cube-core.test.js
git -c user.name="zouzhi" -c user.email="zouz2@chinatelecom.cn" commit -m "feat: 新增 cube-core 配置校验、归一化与评分模型"
```

---

### Task 2: cube-core 颜色、半径、刻度与辅助导出

**Files:**
- Modify: `shared/cube-core.js`
- Modify: `tests/cube-core.test.js`

**Interfaces:**
- Consumes: Task 1 的 `validateConfig` / `buildModel` 骨架。
- Produces（在 Task 1 基础上新增导出）：
  - `STOPS: number[][]`（6 个 RGB 色停）
  - `colorAt(t: number): string` → `'rgb(r,g,b)'`，`t` 钳制到 `[0,1]`
  - `formatRaw(v: number): string`（最多 2 位小数、去尾随 0）
  - `tickText(raw: number, decimals: number): string`（`raw.toFixed(decimals)`）
- 模型新增字段：
  - `axes[i]` 追加 `min, max, directionText, subText, ticks:[{score, raw, text}]`（5 个，score 0/25/50/75/100）
  - `items[i]` 追加 `compositeT, color, radius`
- 常量：`RADIUS_MIN = 0.13`、`RADIUS_MAX = 0.27`。

- [ ] **Step 1: 在测试文件末尾 `console.log('\n' + passed ...)` 之前追加测试**

```js
test('colorAt：端点等于 STOPS 首尾，0.5 落在中段，越界钳制', function(){
  assert.strictEqual(CubeCore.colorAt(0), 'rgb(30,51,88)');
  assert.strictEqual(CubeCore.colorAt(1), 'rgb(242,128,60)');
  assert.strictEqual(CubeCore.colorAt(0.5), 'rgb(107,194,166)');
  assert.strictEqual(CubeCore.colorAt(-1), CubeCore.colorAt(0));
  assert.strictEqual(CubeCore.colorAt(2), CubeCore.colorAt(1));
  assert.strictEqual(CubeCore.STOPS.length, 6);
});

test('相对映射：color/radius/compositeT 随综合分范围线性变化', function(){
  const m = CubeCore.buildModel(baseConfig());
  approx(m.items[0].compositeT, 0);
  approx(m.items[0].radius, 0.13);
  assert.strictEqual(m.items[0].color, CubeCore.colorAt(0));
  approx(m.items[2].compositeT, 1);
  approx(m.items[2].radius, 0.27);
  assert.strictEqual(m.items[2].color, CubeCore.colorAt(1));
  approx(m.items[1].compositeT, 1 / 3);
  approx(m.items[1].radius, 0.13 + 0.14 / 3);
});

test('相对映射：全部综合分相等时取 t=0.5、半径 0.20', function(){
  const flat = CubeCore.buildModel(baseConfig({ items: [
    { name: 'X', a: 1, b: 1, c: 1 },
    { name: 'Y', a: 1, b: 1, c: 1 },
  ]}));
  approx(flat.items[0].compositeT, 0.5);
  approx(flat.items[1].compositeT, 0.5);
  approx(flat.items[0].radius, 0.20);
  assert.strictEqual(flat.items[0].color, CubeCore.colorAt(0.5));
});

test('刻度：5 个、score 0..100、high 轴原始值递增且端点等于 min/max', function(){
  const m = CubeCore.buildModel(baseConfig());
  const axisA = m.axes[0];
  assert.strictEqual(axisA.ticks.length, 5);
  assert.deepStrictEqual(axisA.ticks.map(function(t){ return t.score; }), [0, 25, 50, 75, 100]);
  approx(axisA.ticks[0].raw, 10);
  approx(axisA.ticks[2].raw, 20);
  approx(axisA.ticks[4].raw, 30);
  for (let i = 1; i < 5; i++) assert.ok(axisA.ticks[i].raw > axisA.ticks[i - 1].raw);
  assert.deepStrictEqual(axisA.ticks.map(function(t){ return t.text; }), ['10', '15', '20', '25', '30']);
  assert.strictEqual(axisA.min, 10);
  assert.strictEqual(axisA.max, 30);
});

test('刻度：low 轴原始值递减且端点等于 max/min', function(){
  const m = CubeCore.buildModel(baseConfig());
  const axisB = m.axes[1];
  approx(axisB.ticks[0].raw, 5);
  approx(axisB.ticks[4].raw, 1);
  for (let i = 1; i < 5; i++) assert.ok(axisB.ticks[i].raw < axisB.ticks[i - 1].raw);
  assert.deepStrictEqual(axisB.ticks.map(function(t){ return t.text; }), ['5', '4', '3', '2', '1']);
});

test('刻度文字：小数步长自动取位，互不相同且无长尾浮点', function(){
  const m = CubeCore.buildModel(baseConfig({ items: [
    { name: 'A', a: 1, b: 1, c: 0 },
    { name: 'B', a: 4, b: 1, c: 1 },
  ]}));
  const texts = m.axes[0].ticks.map(function(t){ return t.text; });
  assert.strictEqual(new Set(texts).size, 5);
  texts.forEach(function(t){ assert.ok(/^\d+(\.\d{1,2})?$/.test(t), 'bad tick text: ' + t); });
});

test('刻度：等值轴 5 个刻度都显示该值', function(){
  const m = CubeCore.buildModel(baseConfig({ items: [
    { name: 'A', a: 2.5, b: 1, c: 0 },
    { name: 'B', a: 2.5, b: 2, c: 1 },
  ]}));
  assert.deepStrictEqual(m.axes[0].ticks.map(function(t){ return t.text; }), ['2.5', '2.5', '2.5', '2.5', '2.5']);
  assert.strictEqual(m.axes[0].min, 2.5);
  assert.strictEqual(m.axes[0].max, 2.5);
});

test('formatRaw：整数去 .0，小数最多 2 位去尾随 0', function(){
  assert.strictEqual(CubeCore.formatRaw(3), '3');
  assert.strictEqual(CubeCore.formatRaw(3.10), '3.1');
  assert.strictEqual(CubeCore.formatRaw(3.14159), '3.14');
  assert.strictEqual(CubeCore.formatRaw(3.0000000001), '3');
});

test('tickText 辅助导出可用', function(){
  assert.strictEqual(CubeCore.tickText(1.75, 1), '1.8');
  assert.strictEqual(CubeCore.tickText(2, 0), '2');
});

test('轴方向文案：high/low 与单位拼接', function(){
  const m = CubeCore.buildModel(baseConfig());
  assert.strictEqual(m.axes[0].directionText, '越高越好');
  assert.strictEqual(m.axes[0].subText, '越高越好 · u');
  assert.strictEqual(m.axes[1].directionText, '越低越好');
  assert.strictEqual(m.axes[1].subText, '越低越好');
});

test('轴默认颜色与默认 legendTop / showLabels / subtitle / note', function(){
  const m = CubeCore.buildModel(baseConfig());
  assert.strictEqual(m.axes[0].color, '#8fd36b');
  assert.strictEqual(m.axes[1].color, '#46b0e0');
  assert.strictEqual(m.axes[2].color, '#f2c744');
  assert.strictEqual(m.legendTop, 6);
  assert.strictEqual(m.showLabels, 'hover');
  assert.strictEqual(m.subtitle, '');
  assert.strictEqual(m.note, '');
});
```

- [ ] **Step 2: 运行测试确认新增用例失败**

Run: `node tests/cube-core.test.js`
Expected: FAIL（`CubeCore.colorAt is not a function` / `Cannot read properties of undefined (reading 'length')` 等），Task 1 的 21 个仍为 `ok`。

- [ ] **Step 3: 扩展 `shared/cube-core.js`**

3a. 在 `var DEFAULT_COLORS = ...` 之后加入常量：

```js
  var RADIUS_MIN = 0.13, RADIUS_MAX = 0.27;
  var STOPS = [[30,51,88],[47,127,208],[70,176,224],[143,211,107],[242,199,68],[242,128,60]];
```

3b. 在 `rowProblem` 之后、`buildModel` 之前加入辅助函数：

```js
  function colorAt(t){
    t = Math.max(0, Math.min(1, t));
    var i = t * (STOPS.length - 1);
    var a = Math.floor(i);
    var b = Math.min(a + 1, STOPS.length - 1);
    var f = i - a;
    var c = STOPS[a].map(function(x, k){ return Math.round(x + (STOPS[b][k] - x) * f); });
    return 'rgb(' + c.join(',') + ')';
  }

  function formatRaw(v){
    return String(Number(v.toFixed(2)));
  }

  function tickText(raw, decimals){
    return raw.toFixed(decimals);
  }

  function pickDecimals(values){
    for (var d = 0; d <= 2; d++){
      var seen = {}, ok = true;
      for (var i = 0; i < values.length; i++){
        var s = values[i].toFixed(d);
        if (seen[s]){ ok = false; break; }
        seen[s] = true;
      }
      if (ok) return d;
    }
    return 2;
  }
```

3c. 在 `order.forEach(function(itemIdx, pos){ items[itemIdx].rank = pos + 1; });` 之后、`var axes = axesCfg.map(...)` 之前插入：

```js
    items.forEach(function(it){
      it.compositeT = cMax === cMin ? 0.5 : (it.composite - cMin) / (cMax - cMin);
      it.color = colorAt(it.compositeT);
      it.radius = RADIUS_MIN + it.compositeT * (RADIUS_MAX - RADIUS_MIN);
    });
```

3d. 把 Task 1 代码中 `var axes = axesCfg.map(function(a){ ... });` 这一整段（含 `return { key: a.key, label: a.label, unit: a.unit, better: a.better, color: a.color };` 的 3 行）替换为：

```js
    var axes = axesCfg.map(function(a){
      var rg = ranges[a.key];
      var flat = rg.max === rg.min;
      var scores = [0, 25, 50, 75, 100];
      var rawTicks = scores.map(function(score){
        return flat ? rg.min : (a.better === 'low'
          ? rg.max - (rg.max - rg.min) * score / 100
          : rg.min + (rg.max - rg.min) * score / 100);
      });
      var decimals = flat ? 0 : pickDecimals(rawTicks);
      var ticks = rawTicks.map(function(raw, i){
        return { score: scores[i], raw: raw, text: flat ? formatRaw(raw) : tickText(raw, decimals) };
      });
      var directionText = a.better === 'low' ? '越低越好' : '越高越好';
      return {
        key: a.key, label: a.label, unit: a.unit, better: a.better, color: a.color,
        min: rg.min, max: rg.max,
        directionText: directionText,
        subText: directionText + (a.unit ? ' · ' + a.unit : ''),
        ticks: ticks,
      };
    });
```

3e. 把返回值里的导出对象替换为：

```js
  return {
    validateConfig: validateConfig,
    buildModel: buildModel,
    STOPS: STOPS,
    colorAt: colorAt,
    formatRaw: formatRaw,
    tickText: tickText,
  };
```

- [ ] **Step 4: 运行测试确认全部通过**

Run: `node tests/cube-core.test.js`
Expected: 32 个 `ok`，结尾 `32 passed, 0 failed`，退出码 0。

- [ ] **Step 5: 提交**

```bash
git add shared/cube-core.js tests/cube-core.test.js
git -c user.name="zouzhi" -c user.email="zouz2@chinatelecom.cn" commit -m "feat: cube-core 支持颜色半径映射与原始值刻度"
```

---

### Task 3: 共享样式、Three 渲染骨架与配置化示例页

**Files:**
- Create: `shared/cube3d.css`
- Create: `shared/cube3d.js`
- Modify: `cube/index.html`（整文件重写为骨架 + 配置）

**Interfaces:**
- Consumes: `window.CubeCore.buildModel(config)`（返回 Task 2 的完整模型）、`CubeCore.STOPS`。
- Produces: `window.Cube3D.mount(config)`；本任务完成静态渲染与基础能力：HUD、图例（排名行 + 色带 + 窄屏折叠按钮，尚无悬停/点击交互）、工具栏（暂停自转 / 复位视角）、`#tip` 容器（尚未显示）、Three 场景（线框、背面 4×4 网格、5 刻度+原始值精灵、两行轴标签、球体+光晕+名称精灵、入场动画）、resize、错误/空态/Three 加载失败卡片、reduced-motion 默认关闭自转。

- [ ] **Step 1: 创建 `shared/cube3d.css`**

```css
:root{
  --bg:#0d1017; --accent:#f2c744; --text:#cdd6e4; --sub:#7c8798;
  --panel:rgba(18,22,30,.72); --border:#222c3d;
}
html,body{margin:0;height:100%;overflow:hidden;color:var(--text);
  background:radial-gradient(circle at 50% 42%, #121a2a 0%, #0d1017 48%, #0a0d14 100%);
  font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;}
canvas{display:block;}
.hud{position:fixed;left:16px;top:14px;color:var(--text);font-size:13px;line-height:1.7;pointer-events:none;z-index:5;}
.hud b{color:var(--accent);font-weight:600;}
.hud .sub{color:var(--sub);font-size:12px;}
.hud .note{color:#67728a;font-size:11px;}
.legend{position:fixed;right:16px;top:14px;color:var(--text);font-size:12px;line-height:1.9;min-width:170px;
  background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:10px 14px;z-index:5;}
.legend .row{display:flex;justify-content:space-between;gap:18px;cursor:pointer;border-radius:4px;padding:0 4px;margin:0 -4px;}
.legend .row:hover,.legend .row.hl{background:rgba(242,199,68,.08);}
.legend .nm{color:#9aa6b8;}
.legend .row.hl .nm{color:var(--text);}
.legend .rk{color:var(--accent);font-variant-numeric:tabular-nums;}
.legend .scale{margin-top:8px;padding-top:8px;border-top:1px solid var(--border);}
.legend .scale-bar{height:6px;border-radius:3px;}
.legend .scale-num{display:flex;justify-content:space-between;font-size:10px;color:var(--sub);font-variant-numeric:tabular-nums;margin-top:2px;}
.legend .scale-cap{font-size:10px;color:#67728a;margin-top:2px;}
.legend-toggle{display:none;margin-top:8px;width:100%;background:rgba(26,33,46,.9);border:1px solid #2a3446;
  color:var(--text);font-size:11px;padding:4px 8px;border-radius:6px;cursor:pointer;}
.bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:8px;z-index:5;}
.bar button{background:rgba(26,33,46,.9);border:1px solid #2a3446;color:var(--text);
  font-size:12px;padding:7px 14px;border-radius:999px;cursor:pointer;}
.bar button:hover{border-color:var(--accent);color:var(--accent);}
#tip{position:fixed;left:0;top:0;padding:8px 12px;background:rgba(18,22,30,.96);border:1px solid #2a3446;
  color:#e8edf5;font-size:12px;line-height:1.6;border-radius:8px;pointer-events:none;opacity:0;
  transition:opacity .12s;white-space:nowrap;z-index:9;}
#tip b{color:var(--accent);}
.cube-overlay{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:10;max-width:min(420px,80vw);
  background:var(--panel);border:1px solid var(--border);border-radius:10px;padding:18px 22px;
  color:var(--text);font-size:13px;line-height:1.7;text-align:center;}
.cube-overlay-title{color:var(--accent);font-weight:600;font-size:15px;}
.cube-overlay-detail{color:var(--sub);font-size:12px;margin-top:6px;word-break:break-word;}
@media (max-width:720px){
  .hud .sub{display:none;}
  .legend.collapsed .legend-rows .row:nth-child(n+4){display:none;}
  .legend-toggle{display:block;}
}
```

- [ ] **Step 2: 创建 `shared/cube3d.js`**

```js
(function(root){
  'use strict';

  var CUBE_L = 4, HALF = CUBE_L / 2;
  var CAM_HOME = [6.2, 4.6, 7.2];

  function makeEl(tag, className, parent){
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (parent) parent.appendChild(node);
    return node;
  }

  function showOverlay(title, detail){
    var ov = document.querySelector('.cube-overlay');
    if (!ov) ov = makeEl('div', 'cube-overlay', document.body);
    ov.innerHTML = '';
    var h = makeEl('div', 'cube-overlay-title', ov);
    h.textContent = title;
    if (detail){
      var p = makeEl('div', 'cube-overlay-detail', ov);
      p.textContent = detail;
    }
  }

  function makeTextSprite(text, opts){
    opts = opts || {};
    var fontPx = opts.fontPx || 48;
    var color = opts.color || '#ffffff';
    var weight = opts.bold === false ? '' : 'bold ';
    var font = weight + fontPx + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    var cv = document.createElement('canvas');
    var ctx = cv.getContext('2d');
    ctx.font = font;
    var w = Math.ceil(ctx.measureText(text).width) + 24;
    var h = Math.ceil(fontPx * 1.4);
    cv.width = w; cv.height = h;
    ctx = cv.getContext('2d');
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2);
    var tex = new THREE.CanvasTexture(cv);
    tex.minFilter = THREE.LinearFilter;
    var mat = new THREE.SpriteMaterial({map: tex, transparent: true, depthTest: false, depthWrite: false});
    var sp = new THREE.Sprite(mat);
    var worldH = opts.height || 0.42;
    sp.scale.set(worldH * w / h, worldH, 1);
    return sp;
  }

  function makeHaloTexture(){
    var cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    var ctx = cv.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cv);
  }

  function mount(config){
    if (!root.THREE || !root.THREE.OrbitControls){
      showOverlay('Three.js 加载失败', '请检查网络（需从 CDN 加载 Three.js r128）');
      return;
    }
    var model;
    try {
      model = root.CubeCore.buildModel(config);
    } catch (err) {
      showOverlay('配置错误', err && err.message ? err.message : String(err));
      return;
    }
    if (model.warnings.length) model.warnings.forEach(function(w){ console.warn(w); });
    if (!model.items.length){
      showOverlay('暂无可比较的数据', '请检查 items 中是否有有效的数值行');
      return;
    }
    start(model);
  }

  function start(model){
    var reducedMotion = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

    /* ===== HUD ===== */
    var hud = makeEl('div', 'hud', document.body);
    makeEl('b', null, hud).textContent = model.title;
    if (model.subtitle){
      makeEl('br', null, hud);
      makeEl('span', 'sub', hud).textContent = model.subtitle;
    }
    if (model.note){
      makeEl('br', null, hud);
      makeEl('span', 'note', hud).textContent = model.note;
    }

    /* ===== 图例 ===== */
    var legend = makeEl('div', 'legend', document.body);
    var rowsBox = makeEl('div', 'legend-rows', legend);
    var ranked = model.items.map(function(it, i){ return { item: it, index: i }; });
    ranked.sort(function(a, b){ return a.item.rank - b.item.rank; });
    var topRows = ranked.slice(0, Math.min(model.legendTop, ranked.length));
    var rowEls = new Array(model.items.length);
    topRows.forEach(function(entry){
      var row = makeEl('div', 'row', rowsBox);
      row.dataset.index = String(entry.index);
      makeEl('span', 'nm', row).textContent = entry.item.rank + '. ' + entry.item.name;
      makeEl('span', 'rk', row).textContent = entry.item.composite.toFixed(1);
      rowEls[entry.index] = row;
    });
    var scaleBox = makeEl('div', 'scale', legend);
    var scaleBar = makeEl('div', 'scale-bar', scaleBox);
    scaleBar.style.background = 'linear-gradient(90deg,' + root.CubeCore.STOPS.map(function(c){
      return 'rgb(' + c.join(',') + ')';
    }).join(',') + ')';
    var scaleNum = makeEl('div', 'scale-num', scaleBox);
    makeEl('span', null, scaleNum).textContent = model.compositeRange.min.toFixed(1);
    makeEl('span', null, scaleNum).textContent = model.compositeRange.max.toFixed(1);
    makeEl('div', 'scale-cap', scaleBox).textContent = '综合分 · 球体颜色与大小';
    var legendToggle = makeEl('button', 'legend-toggle', legend);
    var collapsed = window.innerWidth <= 720;
    if (collapsed) legend.classList.add('collapsed');
    function syncToggleText(){ legendToggle.textContent = collapsed ? '展开全部' : '收起'; }
    syncToggleText();
    legendToggle.addEventListener('click', function(){
      collapsed = !collapsed;
      legend.classList.toggle('collapsed', collapsed);
      syncToggleText();
    });

    /* ===== 工具栏与 tooltip 容器 ===== */
    var barBox = makeEl('div', 'bar', document.body);
    var btnAuto = makeEl('button', null, barBox);
    var btnReset = makeEl('button', null, barBox);
    var tip = makeEl('div', null, document.body);
    tip.id = 'tip';

    /* ===== THREE 场景 ===== */
    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 200);
    camera.position.set(CAM_HOME[0], CAM_HOME[1], CAM_HOME[2]);
    var renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    renderer.setClearColor(0x000000, 0);
    document.body.insertBefore(renderer.domElement, document.body.firstChild);

    var controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = 1.1;
    controls.minDistance = 4;
    controls.maxDistance = 22;

    /* 线框 */
    scene.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(CUBE_L, CUBE_L, CUBE_L)),
      new THREE.LineBasicMaterial({color: 0x39445a})
    ));

    /* 背面参考网格（x / y / z = -2 三个面，4×4 格） */
    var gridPos = [];
    [-1, 0, 1].forEach(function(t){
      gridPos.push(-HALF, -HALF, t, -HALF, HALF, t);
      gridPos.push(-HALF, t, -HALF, -HALF, t, HALF);
      gridPos.push(-HALF, -HALF, t, HALF, -HALF, t);
      gridPos.push(t, -HALF, -HALF, t, -HALF, HALF);
      gridPos.push(-HALF, t, -HALF, HALF, t, -HALF);
      gridPos.push(t, -HALF, -HALF, t, HALF, -HALF);
    });
    var gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPos, 3));
    scene.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({color: 0x1a2333, transparent: true, opacity: 0.9})));

    /* 刻度：score 0 在 -HALF 端，100 在 +HALF 端 */
    var tickMarkPos = [];
    function axisTickEdge(ai, u){
      if (ai === 0) return { p: new THREE.Vector3(-HALF + u * CUBE_L, -HALF, HALF), dir: new THREE.Vector3(0, -1, 0) };
      if (ai === 1) return { p: new THREE.Vector3(-HALF, -HALF + u * CUBE_L, HALF), dir: new THREE.Vector3(-1, 0, 0) };
      return { p: new THREE.Vector3(-HALF, -HALF, -HALF + u * CUBE_L), dir: new THREE.Vector3(-1, -1, 0).normalize() };
    }
    model.axes.forEach(function(axis, ai){
      axis.ticks.forEach(function(tk){
        var e = axisTickEdge(ai, tk.score / 100);
        var q = e.p.clone().addScaledVector(e.dir, 0.14);
        tickMarkPos.push(e.p.x, e.p.y, e.p.z, q.x, q.y, q.z);
        var sp = makeTextSprite(tk.text, {color: '#8b97aa', bold: false, height: 0.26, fontPx: 40});
        sp.position.copy(e.p).addScaledVector(e.dir, 0.42);
        scene.add(sp);
      });
    });
    var tickGeo = new THREE.BufferGeometry();
    tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickMarkPos, 3));
    scene.add(new THREE.LineSegments(tickGeo, new THREE.LineBasicMaterial({color: 0x4a5870})));

    /* 轴标签：+X / +Y / +Z 外侧，顺序与坐标映射一致 */
    var axisLabelPos = [
      new THREE.Vector3(HALF + 0.9, 0, 0),
      new THREE.Vector3(0, HALF + 0.9, 0),
      new THREE.Vector3(0, 0, HALF + 0.9),
    ];
    model.axes.forEach(function(axis, ai){
      var main = makeTextSprite(axis.label, {color: axis.color, bold: true, height: 0.5, fontPx: 64});
      main.position.copy(axisLabelPos[ai]).add(new THREE.Vector3(0, 0.24, 0));
      scene.add(main);
      var sub = makeTextSprite(axis.subText, {color: '#9aa6b8', bold: false, height: 0.24, fontPx: 36});
      sub.position.copy(axisLabelPos[ai]).add(new THREE.Vector3(0, -0.2, 0));
      scene.add(sub);
    });

    /* 数据点：球体 + 光晕 + 名称精灵 */
    var haloTexture = makeHaloTexture();
    var meshes = [], halos = [], nameSprites = [];
    model.items.forEach(function(it, i){
      var color = new THREE.Color(it.color);
      var mesh = new THREE.Mesh(
        new THREE.SphereGeometry(it.radius, 24, 24),
        new THREE.MeshBasicMaterial({color: color, transparent: true, opacity: 0.92})
      );
      mesh.position.set(it.pos[0], it.pos[1], it.pos[2]);
      mesh.userData = { index: i };
      scene.add(mesh);
      meshes.push(mesh);

      var halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: haloTexture, color: color.clone(), transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55,
      }));
      halo.userData.baseScale = it.radius * 5;
      halo.position.copy(mesh.position);
      scene.add(halo);
      halos.push(halo);

      var nameSp = makeTextSprite(it.name, {color: '#e8edf5', bold: true, height: 0.28, fontPx: 40});
      nameSp.position.set(it.pos[0], it.pos[1] + it.radius + 0.25, it.pos[2]);
      nameSp.visible = model.showLabels === 'all';
      scene.add(nameSp);
      nameSprites.push(nameSp);
    });

    /* ===== 入场动画 ===== */
    var animStart = performance.now();
    function easeOutBack(t){
      var c1 = 1.70158, c3 = c1 + 1, x = t - 1;
      return 1 + c3 * x * x * x + c1 * x * x;
    }
    function animScale(i, now){
      if (reducedMotion) return 1;
      var t = (now - animStart - i * 40) / 500;
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      return Math.max(0, easeOutBack(t));
    }

    /* ===== 工具栏与自转 ===== */
    var userPaused = reducedMotion;
    var resumeTimer = null;
    controls.autoRotate = !userPaused;
    function syncAutoButton(){ btnAuto.textContent = userPaused ? '开启自转' : '暂停自转'; }
    syncAutoButton();
    btnReset.textContent = '复位视角';
    btnAuto.onclick = function(){
      userPaused = !userPaused;
      controls.autoRotate = !userPaused;
      syncAutoButton();
    };
    controls.addEventListener('start', function(){
      controls.autoRotate = false;
      clearTimeout(resumeTimer);
    });
    controls.addEventListener('end', function(){
      if (userPaused) return;
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(function(){ controls.autoRotate = true; }, 2500);
    });
    btnReset.onclick = function(){
      camera.position.set(CAM_HOME[0], CAM_HOME[1], CAM_HOME[2]);
      controls.target.set(0, 0, 0);
      controls.update();
    };

    /* ===== 自适应 ===== */
    addEventListener('resize', function(){
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    });

    /* ===== 渲染循环 ===== */
    (function animate(now){
      requestAnimationFrame(animate);
      for (var i = 0; i < meshes.length; i++){
        var k = animScale(i, now);
        meshes[i].scale.setScalar(k);
        halos[i].scale.setScalar(halos[i].userData.baseScale * k);
        halos[i].visible = k > 0;
        nameSprites[i].visible = model.showLabels === 'all' && k > 0.5;
      }
      controls.update();
      renderer.render(scene, camera);
    })(performance.now());
  }

  root.Cube3D = { mount: mount };
})(typeof self !== 'undefined' ? self : this);
```

- [ ] **Step 3: 重写 `cube/index.html`**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>大模型三维定位 · 推理/成本/速度</title>
<link rel="stylesheet" href="../shared/cube3d.css">
</head>
<body>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
<script src="../shared/cube-core.js"></script>
<script src="../shared/cube3d.js"></script>
<script>
Cube3D.mount({
  title: '大模型三维定位',
  subtitle: '拖拽旋转 · 滚轮缩放 · 悬停看数值',
  note: '示例数据，仅供演示',
  axes: [
    { key: 'reasoning', label: '推理', unit: '分', better: 'high', color: '#8fd36b' },
    { key: 'cost',      label: '成本', unit: '元/百万 tokens', better: 'low', color: '#46b0e0' },
    { key: 'speed',     label: '速度', unit: 'tokens/s', better: 'high', color: '#f2c744' },
  ],
  weights: { reasoning: 0.5, cost: 0.25, speed: 0.25 },
  legendTop: 6,
  showLabels: 'hover',
  items: [
    { name: 'Claude 4.5',   reasoning: 95, cost: 3.7, speed: 93 },
    { name: 'GPT-5.2',      reasoning: 94, cost: 3.9, speed: 87 },
    { name: 'Gemini 3 Pro', reasoning: 90, cost: 2.9, speed: 105 },
    { name: 'DeepSeek-V4',  reasoning: 92, cost: 0.8, speed: 123 },
    { name: 'Qwen3-Max',    reasoning: 87, cost: 1.1, speed: 120 },
    { name: 'Kimi K2',      reasoning: 84, cost: 1.5, speed: 111 },
    { name: 'GLM-5',        reasoning: 83, cost: 1.3, speed: 117 },
    { name: 'Llama 4',      reasoning: 78, cost: 0.7, speed: 108 },
    { name: 'Mistral L',    reasoning: 76, cost: 0.9, speed: 126 },
    { name: 'Doubao 1.8',   reasoning: 77, cost: 1.0, speed: 132 },
    { name: 'Grok 4',       reasoning: 89, cost: 3.2, speed: 135 },
    { name: 'o4-mini',      reasoning: 91, cost: 1.9, speed: 99 },
  ],
});
</script>
</body>
</html>
```

- [ ] **Step 4: 语法检查**

Run: `node --check shared/cube3d.js && node --check shared/cube-core.js`
Expected: 无输出，退出码 0。

- [ ] **Step 5: 浏览器手动验证（静态渲染与基础控制）**

用浏览器直接打开 `cube/index.html`（或 `python -m http.server` 后访问 `/cube/`），逐项确认：

1. 控制台无报错；HUD 显示标题、副标题、示例数据说明。
2. 立方体线框、三个背面淡网格、三条轴各 5 个刻度数字 + 两行轴标签（标签颜色与配置一致，成本轴为「越低越好 · 元/百万 tokens」，其刻度从下到上数值递减（顶部为最小值 0.7））。
3. 12 个球体带光晕依次弹入；颜色暖=综合分高、球更大。
4. 右上角图例 6 行（名次、名称、综合分一位小数）与色带、说明「综合分 · 球体颜色与大小」。
5. 拖拽旋转、滚轮缩放、自转；拖拽时暂停、松手约 2.5s 恢复；「暂停自转 / 开启自转」切换正确；「复位视角」回到初始视角。
6. 窗口缩到 ≤720px：图例只显示前 3 行并有「展开全部 / 收起」按钮，副标题隐藏；恢复宽屏按钮消失。
7. DevTools 模拟 `prefers-reduced-motion: reduce` 并刷新：无入场动画、默认不自转（按钮文字「开启自转」）。
8. 断网刷新：显示「Three.js 加载失败」卡片。
9. 临时把脚本里的 `items` 改为 `[]` 刷新：显示「暂无可比较的数据」卡片；删掉 `title` 一行刷新：显示「配置错误」卡片。验证后还原。

- [ ] **Step 6: 提交**

```bash
git add shared/cube3d.css shared/cube3d.js cube/index.html
git -c user.name="zouzhi" -c user.email="zouz2@chinatelecom.cn" commit -m "feat: 抽取 cube3d 共享渲染运行时并将示例页改为配置化"
```

---

### Task 4: 图例 ↔ 球体悬停联动与 tooltip

**Files:**
- Modify: `shared/cube3d.js`

**Interfaces:**
- Consumes: Task 3 的 `start(model)` 内 DOM/场景变量 `rowEls`、`topRows`、`tip`、`meshes`、`halos`、`nameSprites`、`controls`、`camera`、`renderer`、`animScale`。
- Produces（`start` 内状态，供 Task 5 使用）：
  - `pointHover`、`legendHover`（行/球索引，-1 为无）、`focusIndex`（本任务恒为 -1，Task 5 启用）
  - `hoveredIndex(): number`、`refreshHighlight(): void`
  - `applyStates(now)`：按悬停/聚焦状态设置球体缩放、透明度、光晕、名称标签可见性
  - `updateTip()`：本任务实现 悬停球 → 指针锚点、悬停图例行 → 球投影锚点；聚焦态分支已写好但 `focusIndex` 仍为 -1
  - `raycastAt(clientX, clientY): number`（返回命中球索引或 -1）

- [ ] **Step 1: 插入交互状态块**

在 `/* ===== 图例 ===== */` 注释之前插入：

```js
    /* ===== 交互状态 ===== */
    var pointHover = -1, legendHover = -1, focusIndex = -1;
    var raycaster = new THREE.Raycaster();
    var pointerClient = { x: 0, y: 0 };
    var tipIndex = -1;

    function hoveredIndex(){ return pointHover !== -1 ? pointHover : legendHover; }

    function refreshHighlight(){
      var hv = hoveredIndex();
      rowEls.forEach(function(row, i){
        if (row) row.classList.toggle('hl', i === hv || i === focusIndex);
      });
    }
```

- [ ] **Step 2: 给图例行加悬停监听**

在 `topRows.forEach(function(entry){ ... })` 内、`rowEls[entry.index] = row;` 之后插入：

```js
      row.addEventListener('pointerenter', function(e){
        if (e.pointerType === 'touch') return;
        legendHover = entry.index;
        refreshHighlight();
      });
      row.addEventListener('pointerleave', function(){
        if (legendHover === entry.index){ legendHover = -1; refreshHighlight(); }
      });
```

- [ ] **Step 3: 插入悬停联动与 tooltip 函数**

在 `/* ===== 工具栏与自转 ===== */` 注释之前插入：

```js
    /* ===== 悬停联动与 tooltip ===== */
    function setTip(item){
      tip.innerHTML = '';
      var b = document.createElement('b');
      b.textContent = item.name;
      tip.appendChild(b);
      tip.appendChild(document.createElement('br'));
      tip.appendChild(document.createTextNode('综合 ' + item.composite.toFixed(1) + ' · 第 ' + item.rank + ' 名'));
      model.axes.forEach(function(a){
        tip.appendChild(document.createElement('br'));
        tip.appendChild(document.createTextNode(
          a.label + ' ' + root.CubeCore.formatRaw(item.raw[a.key]) + (a.unit ? ' ' + a.unit : '')
        ));
      });
    }

    function projectToScreen(index){
      var v = meshes[index].position.clone().project(camera);
      return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
    }

    function placeTip(ax, ay){
      var pad = 8, vw = innerWidth, vh = innerHeight;
      tip.style.opacity = 1;
      var w = tip.offsetWidth, h = tip.offsetHeight;
      var left = Math.max(pad, Math.min(vw - w - pad, ax - w / 2));
      var top = ay - h - 14;
      if (top < pad) top = ay + 18;
      top = Math.max(pad, Math.min(vh - h - pad, top));
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    }

    function updateTip(){
      var hv = hoveredIndex();
      var idx = -1, anchor = null;
      if (hv !== -1){
        idx = hv;
        anchor = pointHover !== -1 ? { x: pointerClient.x, y: pointerClient.y } : projectToScreen(hv);
      } else if (focusIndex !== -1){
        idx = focusIndex;
        anchor = projectToScreen(focusIndex);
      }
      if (idx === -1){
        tip.style.opacity = 0;
        tipIndex = -1;
        return;
      }
      if (tipIndex !== idx){ setTip(model.items[idx]); tipIndex = idx; }
      placeTip(anchor.x, anchor.y);
    }

    function applyStates(now){
      var hv = hoveredIndex();
      for (var i = 0; i < meshes.length; i++){
        var mesh = meshes[i], halo = halos[i], nameSp = nameSprites[i];
        var k = animScale(i, now);
        var scale = 1, opacity = 0.92;
        if (hv !== -1){
          if (i === hv){
            scale = (i === focusIndex) ? 1.35 : 1.3;
          } else {
            opacity = focusIndex !== -1 ? 0.15 : 0.35;
            if (i === focusIndex) scale = 1.35;
          }
        } else if (focusIndex !== -1){
          if (i === focusIndex) scale = 1.35; else opacity = 0.15;
        }
        mesh.scale.setScalar(scale * k);
        mesh.material.opacity = opacity;
        halo.scale.setScalar(halo.userData.baseScale * scale * k);
        halo.material.opacity = 0.55 * (opacity / 0.92);
        halo.visible = k > 0;
        var showName = model.showLabels === 'all'
          || (model.showLabels === 'hover' && (i === hv || i === focusIndex));
        nameSp.visible = showName && k > 0.5;
        nameSp.material.opacity = opacity === 0.15 ? 0.35 : 1;
        nameSp.position.y = mesh.position.y + model.items[i].radius * scale + 0.25;
      }
    }

    function raycastAt(cx, cy){
      var v = new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
      raycaster.setFromCamera(v, camera);
      var hits = raycaster.intersectObjects(meshes);
      return hits.length ? hits[0].object.userData.index : -1;
    }

    renderer.domElement.addEventListener('pointermove', function(e){
      if (e.pointerType === 'touch') return;
      pointerClient.x = e.clientX;
      pointerClient.y = e.clientY;
      var hit = raycastAt(e.clientX, e.clientY);
      if (hit !== pointHover){
        pointHover = hit;
        renderer.domElement.style.cursor = hit !== -1 ? 'pointer' : 'grab';
        refreshHighlight();
      }
    });
    renderer.domElement.addEventListener('pointerleave', function(){
      if (pointHover !== -1){
        pointHover = -1;
        renderer.domElement.style.cursor = '';
        refreshHighlight();
      }
    });
```

- [ ] **Step 4: 替换渲染循环**

把 `/* ===== 渲染循环 ===== */` 下整段替换为：

```js
    /* ===== 渲染循环 ===== */
    (function animate(now){
      requestAnimationFrame(animate);
      controls.update();
      applyStates(now);
      renderer.render(scene, camera);
      updateTip();
    })(performance.now());
```

- [ ] **Step 5: 语法检查**

Run: `node --check shared/cube3d.js`
Expected: 无输出，退出码 0。

- [ ] **Step 6: 浏览器手动验证（悬停联动）**

刷新 `cube/index.html`，确认：

1. 悬停任意球体：球放大 ~1.3×、其余球压暗、对应图例行高亮（accent 色背景/文字）、球上方出现名称、tooltip 跟随指针并显示「名称 / 综合 x · 第 n 名 / 推理 … / 成本 … / 速度 …」且带单位。
2. 悬停图例行：对应球放大高亮、其余压暗、tooltip 显示在该球投影附近；移开后全部恢复常态。
3. tooltip 在鼠标靠近视口顶部/左右边缘时被钳制在视口内，不越界。
4. 鼠标从球移到图例或空白：tooltip 隐藏、压暗恢复。
5. 自转开启时悬停图例行，tooltip 随球体移动。

- [ ] **Step 7: 提交**

```bash
git add shared/cube3d.js
git -c user.name="zouzhi" -c user.email="zouz2@chinatelecom.cn" commit -m "feat: 图例与数据点悬停联动及 tooltip"
```

---

### Task 5: 点击聚焦 / 隔离

**Files:**
- Modify: `shared/cube3d.js`

**Interfaces:**
- Consumes: Task 4 的 `focusIndex`、`refreshHighlight()`、`raycastAt()`、`updateTip()`（已含聚焦分支）、`applyStates()`（已含聚焦表现）。
- Produces: `targetTween`、`tweenTarget(x, y, z)`、`enterFocus(index)`、`exitFocus()`；图例行 `click`、画布点击判定、`Esc`、复位清空聚焦。

- [ ] **Step 1: 给图例行加点击监听**

在 Task 4 加在 `rowEls[entry.index] = row;` 之后的 `pointerleave` 监听之后，再插入：

```js
      row.addEventListener('click', function(){
        if (focusIndex === entry.index) exitFocus(); else enterFocus(entry.index);
      });
```

- [ ] **Step 2: 插入聚焦逻辑**

在 `/* ===== 渲染循环 ===== */` 注释之前插入：

```js
    /* ===== 点击聚焦 ===== */
    var targetTween = null;
    function tweenTarget(x, y, z){
      targetTween = { from: controls.target.clone(), to: new THREE.Vector3(x, y, z), start: performance.now(), dur: 400 };
    }
    function enterFocus(index){
      focusIndex = index;
      var p = meshes[index].position;
      tweenTarget(p.x, p.y, p.z);
      refreshHighlight();
    }
    function exitFocus(){
      if (focusIndex === -1) return;
      focusIndex = -1;
      tweenTarget(0, 0, 0);
      refreshHighlight();
    }
    window.addEventListener('keydown', function(e){
      if (e.key === 'Escape') exitFocus();
    });
    var downState = null;
    renderer.domElement.addEventListener('pointerdown', function(e){
      downState = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    });
    renderer.domElement.addEventListener('pointercancel', function(){ downState = null; });
    renderer.domElement.addEventListener('pointerup', function(e){
      if (!downState || downState.id !== e.pointerId) return;
      var dx = e.clientX - downState.x, dy = e.clientY - downState.y;
      var isClick = Math.sqrt(dx * dx + dy * dy) < 4 && performance.now() - downState.t < 300;
      downState = null;
      if (!isClick) return;
      var hit = raycastAt(e.clientX, e.clientY);
      if (hit !== -1){
        if (focusIndex === hit) exitFocus(); else enterFocus(hit);
      } else if (focusIndex !== -1){
        exitFocus();
      }
    });
```

- [ ] **Step 3: 复位按钮退出聚焦**

把 `btnReset.onclick = function(){ ... };` 替换为：

```js
    btnReset.onclick = function(){
      targetTween = null;
      focusIndex = -1;
      camera.position.set(CAM_HOME[0], CAM_HOME[1], CAM_HOME[2]);
      controls.target.set(0, 0, 0);
      controls.update();
      refreshHighlight();
    };
```

- [ ] **Step 4: 渲染循环加入 target 缓动**

把渲染循环开头：

```js
    (function animate(now){
      requestAnimationFrame(animate);
      controls.update();
```

替换为：

```js
    (function animate(now){
      requestAnimationFrame(animate);
      if (targetTween){
        var t = Math.min(1, (now - targetTween.start) / targetTween.dur);
        var e = 1 - Math.pow(1 - t, 3);
        controls.target.lerpVectors(targetTween.from, targetTween.to, e);
        if (t >= 1) targetTween = null;
      }
      controls.update();
```

- [ ] **Step 5: 语法检查**

Run: `node --check shared/cube3d.js`
Expected: 无输出，退出码 0。

- [ ] **Step 6: 浏览器手动验证（聚焦 / 隔离）**

刷新 `cube/index.html`，确认：

1. 单击球体：其余球压暗到很淡（0.15）、选中球放大 1.35× 并显示名称、视角中心平滑移向该球、详情 tooltip 固定跟随该球投影常显。
2. 聚焦中拖动旋转 / 滚轮缩放：绕聚焦点旋转缩放；自转仍绕该点；悬停其他球或图例行时临时显示悬停对象的 tooltip（松手/移开后回到聚焦对象）。
3. 再次点击同一球、点击空白处、按 `Esc`：退出聚焦，其余球恢复，视角中心平滑回到原点。
4. 点击图例行：聚焦对应球；再点同一行退出。
5. 拖拽旋转（位移 ≥ 4px）不会误触发聚焦切换。
6. 聚焦状态下按「复位视角」：相机回初始位置、退出聚焦并高亮清除。
7. DevTools 触屏模拟：点按球体聚焦并显示 tooltip；点空白退出。

- [ ] **Step 7: 提交**

```bash
git add shared/cube3d.js
git -c user.name="zouzhi" -c user.email="zouz2@chinatelecom.cn" commit -m "feat: 支持点击聚焦隔离对象与视角缓动"
```

---

### Task 6: 文档同步与整体回归

**Files:**
- Modify: `CLAUDE.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: Task 1–5 的全部文件与行为。
- Produces: 文档与新架构一致；完整回归通过。

- [ ] **Step 1: 更新 `CLAUDE.md` 为以下内容**

```markdown
# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Personal experiments/lab repo for comparison pages with different presentation forms. Currently: a reusable 3D cube comparison template (`shared/`) and its first instance `cube/index.html` — positioning LLMs on three axes: 推理 (reasoning, X), 成本 (cost, Y), 速度 (speed, Z).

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

- **`shared/cube-core.js`** — pure data logic, no DOM/THREE: config validation, per-axis normalization to 0–100 (`better: 'high' | 'low'`), cube coordinates (`L = 4`, all axes "better = outward"), weighted composite + rank, color/radius mapping, ticks. UMD-style: `window.CubeCore` in browser, `require()` in Node.
- **`shared/cube3d.js`** — rendering + UI: exposes `Cube3D.mount(config)`. Creates HUD/legend/toolbar/tooltip/overlay DOM, Three scene (wireframe cube, back-face grids, ticks, two-line axis labels, glowing spheres, entrance animation), OrbitControls, hover linkage, click focus/isolate, tooltip, auto-rotate/reset, responsive/reduced-motion/error states.
- **`shared/cube3d.css`** — all styles + design tokens (`--bg`, `--accent`, `--text`, `--sub`, `--panel`, `--border`), dark palette (`#0d1017` background, `#f2c744` accent).
- **`cube/index.html`** — reference page: HTML skeleton + `Cube3D.mount({...})` config only. New 3D comparison pages copy this skeleton into `<slug>/index.html` and change the config.
- **`tests/cube-core.test.js`** — Node built-in `assert` tests for `cube-core.js`.
- **`docs/superpowers/specs/2026-12-31-cube-template-design.md`** — template design spec (config contract, data flow, interactions).

## Notes

- Axis order is coupled: `axes[0] → X`, `axes[1] → Y`, `axes[2] → Z` drives coordinates, axis label positions, and tick edge placement.
- Item positions, ticks and tooltip values come from `CubeCore.buildModel`; the view never normalizes data itself.
- UI text is Chinese — keep new labels/tooltips in Chinese.
- `prefers-reduced-motion` disables the entrance animation and auto-rotate by default.
```

- [ ] **Step 2: 更新 `README.md` 为以下内容**

```markdown
# lab

个人实验仓库：收集不同表现形式的对比页面。

## 现有页面

- [`cube/index.html`](cube/index.html) — 大模型三维定位（推理 / 成本 / 速度），3D 立方体形式

## 运行

直接用浏览器打开页面（`file://` 即可，无需构建），或：

```sh
python -m http.server
```

页面需要联网从 jsDelivr CDN 加载 Three.js r128。核心逻辑单测：

```sh
node tests/cube-core.test.js
```

## 新增一个 3D 对比页

1. 新建目录 `<slug>/index.html`，复制下面的骨架。
2. 只改配置对象：`title`、`axes`（3 条，顺序即 X / Y / Z）、权重 `weights`、`items` 等。
3. 打开页面验证。

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>页面标题</title>
<link rel="stylesheet" href="../shared/cube3d.css">
</head>
<body>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
<script src="../shared/cube-core.js"></script>
<script src="../shared/cube3d.js"></script>
<script>
Cube3D.mount({
  title: '页面标题',
  subtitle: '拖拽旋转 · 滚轮缩放 · 悬停看数值',
  axes: [
    { key: 'x', label: '维度一', unit: '单位', better: 'high' },
    { key: 'y', label: '维度二', unit: '单位', better: 'low' },
    { key: 'z', label: '维度三', unit: '单位', better: 'high' },
  ],
  weights: { x: 0.4, y: 0.3, z: 0.3 },
  items: [
    { name: '对象A', x: 90, y: 1.2, z: 80 },
    { name: '对象B', x: 70, y: 3.5, z: 95 },
  ],
});
</script>
</body>
</html>
```

配置示例见 [`cube/index.html`](cube/index.html)，完整字段说明见设计文档 [`docs/superpowers/specs/2026-12-31-cube-template-design.md`](docs/superpowers/specs/2026-12-31-cube-template-design.md)。
```

- [ ] **Step 3: 运行单测**

Run: `node tests/cube-core.test.js`
Expected: `32 passed, 0 failed`，退出码 0。

- [ ] **Step 4: 整体手动回归（对齐 spec 8.2）**

在 `cube/index.html` 上一次性确认：

1. 控制台无报错；HUD、图例（6 行 + 色带）、工具栏、刻度、轴标签完整。
2. 三条轴刻度数值与数据量程一致且方向正确（成本轴越低越好：从上到下数值递增 0.7 → 3.9）。
3. 球↔图例双向联动；tooltip 显示名称、综合分/排名、原始值+单位，贴边不出界。
4. 点击聚焦 / 再次点击 / 空白 / `Esc` 退出；视角 target 平滑移动与回归。
5. 拖拽自转暂停、松手 2.5s 恢复；「暂停自转」「复位视角」正确；复位退出聚焦。
6. ≤720px 图例折叠可展开、不遮挡；`prefers-reduced-motion` 生效。
7. 断网卡片、空数据卡片、配置错误卡片均可出现（临时改配置验证后还原）。
8. 复制 README 骨架到临时目录（如 `tmp-check/index.html`，验证后删除）能独立渲染一个不同配置的对比页。

- [ ] **Step 5: 提交**

```bash
git add CLAUDE.md README.md
git -c user.name="zouzhi" -c user.email="zouz2@chinatelecom.cn" commit -m "docs: 同步 3D 对比模板用法与仓库说明"
```
