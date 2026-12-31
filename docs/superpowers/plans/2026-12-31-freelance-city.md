# 自由职业落脚城市三维定位页 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增 `city/index.html`（18 座国内城市的三维定位页）和 `tests/city-page.test.js`，并同步 `CLAUDE.md`、`README.md`。

**Architecture:** 页面只复制 `cube/index.html` 的 HTML 骨架并写一份内联配置（`Cube3D.mount(config)`）+ 顶部数据来源注释，全部渲染/计算复用未改动的 `shared/` 模板。测试用 Node `vm` 拦截 `Cube3D.mount` 取出配置，再经 `CubeCore.buildModel` 校验原始数据、归一化后的综合分与排名、单轴筛选、量程刻度与来源口径；不改共享代码、无构建依赖。

**Tech Stack:** 静态 HTML + Three.js r128（jsDelivr CDN，非 module 全局脚本）；Node 内置 `assert` / `fs` / `path` / `vm` 跑测试（`node tests/city-page.test.js`）。

**Spec:** `docs/superpowers/specs/2026-12-31-freelance-city-design.md`

## Global Constraints

- 不改 `shared/cube-core.js`、`shared/cube3d.js`、`shared/cube3d.css`；不改 `cube/`、`llm/`、`company/`。
- 无构建、无 npm 依赖；`city/index.html` 的 `file://` 直接打开可用；Three.js 走 jsDelivr CDN r128。
- UI 文案中文；页面 `items` 必须与设计文档 3.2 的 18 城顺序与数值完全一致。
- `weights: { cost: 1, climate: 1, food: 1 }`；模板对三轴各自按 18 城 min/max 归一化到 0–100 后再加权（等权 = 归一化后各 1/3）。
- `note` 必须包含「主观合成」「中指研究院」「必吃榜」「快照 2026-12-31」「中国房价行情平台」。
- 分支 `worktree-freelance-city` 基于 `889173b`；`main` 当前无 company 文档改动（worktree 的 `CLAUDE.md`/`README.md` 不含 company 行）。文档只加 city 行，不复制主工作区未提交的 company 文档与未跟踪的 `tests/company-page.test.js`，不回退既有内容。
- 每个任务结束提交一次（提交信息末行 `Co-Authored-By: Claude Code <noreply@anthropic.com>`）。

## Review Focus

1. **用 `file://` 直接打开**：页面引用的样式、CDN 脚本、`../shared/*` 脚本必须与 `cube/index.html` 完全同序，否则双击打开时 404 或 `THREE`/`Cube3D` 未定义 → Task 1 的「页面骨架引用与 cube 页一致」测试。
2. **只选部分维度筛选**：单轴/双轴筛选会按所选轴重新归一化排位，单维结论不能被破坏（只选美食→成都第 1；只选气候→大理、威海；只选生活成本→威海第 1）→ Task 1 的「单轴筛选排名」测试。
3. **生活成本刻度精度**：原始租金是两位小数（16.34–48.82），模板按 0 位小数生成刻度文字 `16/24/33/41/49`；实现若写错 `unit` 或期望两位小数刻度会验收失败 → Task 1 的「量程与刻度文字」测试。
4. **口径声明被文案精简时删掉**：`note` 或顶部注释漏掉「主观合成」或大理/威海「中国房价行情平台」口径，会把混合口径当单一权威数据 → Task 1 的 `note` 与注释测试。
5. **文档同步误删既有行**：编辑 `CLAUDE.md`/`README.md` 时删掉已有 cube/llm/共享代码说明 → Task 2 的 `git diff` 只增不删检查。

---

### Task 1: city 页面与测试

**Files:**
- Create: `tests/city-page.test.js`
- Create: `city/index.html`

**Interfaces:**
- Consumes: `CubeCore.buildModel(config, { activeKeys? })`（已存在；返回 `{ axes, items, weights, warnings }`，`items[]` 含 `name, raw, score, composite, rank`，`axes[]` 含 `min, max, ticks[{u, raw, text}]`）；浏览器全局 `Cube3D.mount(config)`（测试中用 stub 拦截）。
- Produces: `city/index.html` 的内联配置（`title, subtitle, note, axes, weights, showLabels, items`）；`tests/city-page.test.js` 可用 `node tests/city-page.test.js` 运行，输出 `11 passed, 0 failed` 且退出码 0。

- [ ] **Step 1: 写失败测试 `tests/city-page.test.js`**

写入以下完整内容：

```js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const CubeCore = require(path.join(__dirname, '..', 'shared', 'cube-core.js'));

let passed = 0, failed = 0;
function test(name, fn){
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (err) { failed++; console.error('  FAIL ' + name + '\n       ' + (err && err.message)); }
}

function loadPage(){
  const file = path.join(__dirname, '..', 'city', 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const script = /<script>([\s\S]*?)<\/script>/.exec(html);
  assert.ok(script, '页面应包含内联配置脚本');
  let config = null;
  vm.runInNewContext(script[1], {
    Cube3D: { mount: function(c){ config = c; } },
  }, { filename: 'city/index.html' });
  assert.ok(config, '内联脚本应调用 Cube3D.mount(config)');
  return { html: html, config: JSON.parse(JSON.stringify(config)) };
}
function loadPageConfig(){ return loadPage().config; }

const EXPECTED_NAMES = ['昆明', '大理', '成都', '重庆', '杭州', '苏州', '厦门', '泉州', '福州',
  '青岛', '威海', '大连', '长沙', '贵阳', '西安', '珠海', '海口', '三亚'];

test('city 页：18 座城市配置通过 CubeCore 校验且无 warning', function(){
  const model = CubeCore.buildModel(loadPageConfig());
  assert.strictEqual(model.warnings.length, 0);
  assert.deepStrictEqual(model.items.map(function(it){ return it.name; }), EXPECTED_NAMES);
});

test('city 页：三条轴为生活成本(低优)/气候和自然环境(高优)/美食(高优)', function(){
  const model = CubeCore.buildModel(loadPageConfig());
  assert.deepStrictEqual(model.axes.map(function(a){ return a.label; }), ['生活成本', '气候和自然环境', '美食']);
  assert.deepStrictEqual(model.axes.map(function(a){ return a.better; }), ['low', 'high', 'high']);
});

test('city 页：三轴等权', function(){
  const cfg = loadPageConfig();
  assert.deepStrictEqual(cfg.weights, { cost: 1, climate: 1, food: 1 });
  const model = CubeCore.buildModel(cfg);
  ['cost', 'climate', 'food'].forEach(function(k){
    assert.ok(Math.abs(model.weights[k] - 1 / 3) < 1e-9, k + ' 权重应为 1/3');
  });
});

test('city 页：climate/food 为 0–100 整数，cost 为真实租金且低优', function(){
  const model = CubeCore.buildModel(loadPageConfig());
  model.items.forEach(function(it){
    ['climate', 'food'].forEach(function(k){
      const v = it.raw[k];
      assert.ok(Number.isInteger(v) && v >= 0 && v <= 100, it.name + '.' + k + ' 应为 0–100 整数，实际 ' + v);
    });
    assert.ok(typeof it.raw.cost === 'number' && it.raw.cost >= 10 && it.raw.cost <= 60,
      it.name + '.cost 应为 10–60 的租金，实际 ' + it.raw.cost);
  });
  const byName = Object.fromEntries(model.items.map(function(it){ return [it.name, it]; }));
  assert.strictEqual(byName['威海'].score.cost, 100);
  assert.strictEqual(byName['杭州'].score.cost, 0);
  assert.strictEqual(model.axes[0].min, 16.34);
  assert.strictEqual(model.axes[0].max, 48.82);
});

test('city 页：抽样原始值', function(){
  const model = CubeCore.buildModel(loadPageConfig());
  const raw = Object.fromEntries(model.items.map(function(it){ return [it.name, it.raw]; }));
  assert.strictEqual(raw['成都'].food, 99);
  assert.strictEqual(raw['威海'].food, 33);
  assert.strictEqual(raw['大理'].climate, 81);
  assert.strictEqual(raw['威海'].climate, 81);
  assert.strictEqual(raw['三亚'].climate, 55);
  assert.strictEqual(raw['威海'].cost, 16.34);
  assert.strictEqual(raw['杭州'].cost, 48.82);
  assert.strictEqual(raw['三亚'].cost, 41.1);
});

test('city 页：综合分与排名按模板逐轴归一化计算', function(){
  const model = CubeCore.buildModel(loadPageConfig());
  const ranked = model.items.slice().sort(function(a, b){ return a.rank - b.rank; });
  assert.deepStrictEqual(ranked.slice(0, 3).map(function(it){ return it.name; }), ['威海', '昆明', '贵阳']);
  assert.strictEqual(ranked[0].composite.toFixed(1), '66.7');
  assert.strictEqual(ranked[1].composite.toFixed(1), '65.2');
  assert.strictEqual(ranked[2].composite.toFixed(1), '60.6');
  assert.strictEqual(ranked[17].name, '三亚');
  assert.strictEqual(ranked[17].composite.toFixed(1), '11.0');
});

test('city 页：单轴筛选排名', function(){
  const cfg = loadPageConfig();
  function order(keys){
    const m = CubeCore.buildModel(cfg, { activeKeys: keys });
    return m.items.slice().sort(function(a, b){ return a.rank - b.rank; })
      .map(function(it){ return it.name; });
  }
  assert.strictEqual(order(['food'])[0], '成都');
  assert.deepStrictEqual(order(['climate']).slice(0, 2), ['大理', '威海']);
  assert.strictEqual(order(['cost'])[0], '威海');
});

test('city 页：量程与刻度文字', function(){
  const model = CubeCore.buildModel(loadPageConfig());
  assert.strictEqual(model.axes[0].min, 16.34);
  assert.strictEqual(model.axes[0].max, 48.82);
  assert.deepStrictEqual(model.axes[0].ticks.map(function(t){ return t.text; }), ['16', '24', '33', '41', '49']);
  assert.strictEqual(model.axes[1].min, 55);
  assert.strictEqual(model.axes[1].max, 81);
  assert.deepStrictEqual(model.axes[1].ticks.map(function(t){ return t.text; }), ['55', '62', '68', '75', '81']);
  assert.strictEqual(model.axes[2].min, 33);
  assert.strictEqual(model.axes[2].max, 99);
  assert.deepStrictEqual(model.axes[2].ticks.map(function(t){ return t.text; }), ['33', '50', '66', '83', '99']);
});

test('city 页：note 注明主观合成、来源与快照日期', function(){
  const cfg = loadPageConfig();
  assert.ok(/主观合成/.test(cfg.note), 'note 应包含“主观合成”');
  assert.ok(/中指研究院/.test(cfg.note), 'note 应包含“中指研究院”');
  assert.ok(/必吃榜/.test(cfg.note), 'note 应包含“必吃榜”');
  assert.ok(/2026-12-31/.test(cfg.note), 'note 应包含快照日期“2026-12-31”');
});

test('city 页：注明大理/威海租金口径与数据来源注释', function(){
  const page = loadPage();
  assert.ok(/中国房价行情平台/.test(page.config.note), 'note 应注明大理/威海为中国房价行情平台口径');
  assert.ok(/<!--[\s\S]*中指研究院[\s\S]*-->/.test(page.html), '顶部注释应列出租金来源');
  assert.ok(/<!--[\s\S]*生态环境部[\s\S]*-->/.test(page.html), '顶部注释应列出空气质量来源');
  assert.ok(/<!--[\s\S]*必吃榜[\s\S]*-->/.test(page.html), '顶部注释应列出美食来源');
});

test('city 页：页面骨架引用与 cube 页一致（file:// 可打开）', function(){
  function assets(html){
    const out = [];
    const re = /<(?:script\s+src|link\s+rel="stylesheet"\s+href)="([^"]+)"/g;
    let m;
    while ((m = re.exec(html))) out.push(m[1]);
    return out;
  }
  const cityHtml = loadPage().html;
  const cubeHtml = fs.readFileSync(path.join(__dirname, '..', 'cube', 'index.html'), 'utf8');
  assert.deepStrictEqual(assets(cityHtml), assets(cubeHtml));
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node tests/city-page.test.js`
Expected: 11 项全部 `FAIL`（错误为 `ENOENT ... city/index.html`），最后一行 `0 passed, 11 failed`，退出码 1。

- [ ] **Step 3: 创建 `city/index.html`**

骨架逐行照抄 `cube/index.html`（`<!DOCTYPE html>` 到 `</html>`，包括 `<meta charset>`、viewport、`<link rel="stylesheet" href="../shared/cube3d.css">`、四条 script 标签的顺序不变），仅改 `<title>`、在 `<body>` 开头加 HTML 数据来源注释、替换内联 `Cube3D.mount({...})` 配置：

- `<title>`：`自由职业落脚城市三维定位 · 生活成本/气候和自然环境/美食`
- 顶部注释必须包含（可用下列文字，注意注释内不得出现 `--`）：

```html
<!--
  自由职业落脚城市三维定位 · 数据快照：2026-12-31
  生活成本（X，越低越好）：住宅平均租金，元/㎡·月
    - 16 城（2025-12）：中指研究院《中国房地产指数系统百城价格指数报告（2025年12月）》50城住宅平均租金
      https://fdc.fang.com/news/2026-01-04/54076188.htm
    - 大理、威海（2025-11 挂牌均价）：中国房价行情平台（与中指 50 城样本口径不同，仅供参考）
      https://www.creprice.cn/report/dali/2025-11.html
      https://www.creprice.cn/report/weihai/2025-11.html
    - 重庆为主城区口径（23.98）；威海另有第三方口径约 24 元/㎡·月
  气候和自然环境（Y，越高越好，0–100 主观合成）：
    - 气象：中国气象局 1991–2020 年气候常年值（年均温、1月/7月均温、相对湿度、年降水量）
    - 空气质量：生态环境部 2025 年 1—12 月全国城市空气质量（综合指数、PM2.5）；威海/泉州取地方公报，三亚/海口取海南公报，大理为州口径（云南公报）
    - 公式：0.35×空气 + 0.20×湿度 + 0.25×冬夏温度 + 0.20×四季分明，逐子项换算后四舍五入
      A = clamp((4.5 − 综合指数) / 3.0 × 100, 0, 100)
      H = clamp(100 − max(0, 相对湿度% − 65) × 5, 0, 100)
      T = 100 − 5 × [max(0, 5 − 1月均温) + max(0, 1月均温 − 12) + max(0, 22 − 7月均温) + max(0, 7月均温 − 27)]
      S = clamp(100 − max(0, 18 − (7月均温 − 1月均温)) × 5, 0, 100)
    - 来源：https://finance.sina.com.cn/jjxw/2026-01-28/doc-inhiwahw4921217.shtml
      威海 https://www.weihai.gov.cn/art/2026/6/5/art_58817_6403049.html
      泉州 https://sthjj.quanzhou.gov.cn/xxgk/gzdt/qxdt/202606/t20260605_3297849.htm
  美食（Z，越高越好，0–100 主观合成）：
    - 2025 大众点评必吃榜各城上榜数（144 城 3091 家，大理按大理州 12 家）https://36kr.com/newsflashes/3351751345042048
    - 2025 黑珍珠餐厅指南各城上榜数（成都 19、杭州 18、苏州 8、厦门/西安/重庆 6、长沙 5、昆明 4、福州/泉州/三亚 2，其余 0）http://www.163.com/tech/article/JLA04C3800098IEO.html
    - 地方风味为 0–100 主观分；food = round(0.5 × min(100, 10×√N) + 0.25 × min(100, B/19×100) + 0.25 × F)
  综合分：weights { cost: 1, climate: 1, food: 1 }，模板逐轴按 18 城 min/max 归一化到 0–100 后等权平均。
-->
```

- 内联配置（`title`、`note`、`axes` 字符串逐字照抄；`items` 顺序与数值逐字照抄设计文档 3.2）：

```js
Cube3D.mount({
  title: '自由职业落脚城市三维定位',
  subtitle: '拖拽旋转 · 滚轮缩放 · 悬停看数值',
  note: '生活成本＝2025-12 住宅平均租金（中指研究院 50 城；大理/威海为中国房价行情平台 2025-11 挂牌均价）· 气候和自然环境、美食为 0–100 主观合成（空气质量：生态环境部 2025；气象：1991–2020 常年值；美食：2025 必吃榜/黑珍珠）· 快照 2026-12-31',
  axes: [
    { key: 'cost',    label: '生活成本',       unit: '元/㎡·月', better: 'low',  color: '#8fd36b' },
    { key: 'climate', label: '气候和自然环境', unit: '分',      better: 'high', color: '#46b0e0' },
    { key: 'food',    label: '美食',           unit: '分',      better: 'high', color: '#f2c744' },
  ],
  weights: { cost: 1, climate: 1, food: 1 },
  showLabels: 'all',
  items: [
    { name: '昆明', cost: 20.88, climate: 76, food: 52 },
    { name: '大理', cost: 25.90, climate: 81, food: 37 },
    { name: '成都', cost: 32.23, climate: 60, food: 99 },
    { name: '重庆', cost: 23.98, climate: 63, food: 80 },
    { name: '杭州', cost: 48.82, climate: 64, food: 84 },
    { name: '苏州', cost: 33.85, climate: 64, food: 72 },
    { name: '厦门', cost: 39.10, climate: 72, food: 62 },
    { name: '泉州', cost: 22.70, climate: 70, food: 49 },
    { name: '福州', cost: 32.47, climate: 78, food: 54 },
    { name: '青岛', cost: 25.90, climate: 69, food: 52 },
    { name: '威海', cost: 16.34, climate: 81, food: 33 },
    { name: '大连', cost: 29.01, climate: 71, food: 49 },
    { name: '长沙', cost: 25.29, climate: 60, food: 61 },
    { name: '贵阳', cost: 20.17, climate: 73, food: 49 },
    { name: '西安', cost: 24.62, climate: 56, food: 70 },
    { name: '珠海', cost: 34.65, climate: 62, food: 40 },
    { name: '海口', cost: 26.47, climate: 58, food: 39 },
    { name: '三亚', cost: 41.10, climate: 55, food: 39 },
  ],
});
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node tests/city-page.test.js`
Expected: 11 行 `ok`，最后一行 `11 passed, 0 failed`，退出码 0。
Run: `node tests/cube-core.test.js`
Expected: 现有测试全部通过（`shared/` 未改动）。

- [ ] **Step 5: 提交**

```bash
git add city/index.html tests/city-page.test.js
git commit -m "$(cat <<'EOF'
feat: 新增自由职业落脚城市三维定位页 (city)

Co-Authored-By: Claude Code <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: 文档同步（`CLAUDE.md`、`README.md`）

**Files:**
- Modify: `CLAUDE.md`（Overview 第 7 行、Running 测试命令块、Architecture 列表）
- Modify: `README.md`（「现有页面」列表、测试命令块）

**Interfaces:**
- Consumes: Task 1 的 `city/index.html` 与 `tests/city-page.test.js`。
- Produces: 文档中记录 city 页三轴、数据口径与测试命令，且不回退既有行。

- [ ] **Step 1: 确认文档基线**

Run: `git log main -1 --oneline && git show main:CLAUDE.md | grep -c company`
Expected: 输出 `889173b a` 与 `0`（`main` 尚无 company 文档改动，本分支的 `CLAUDE.md`/`README.md` 以当前 worktree 文件为准，只加 city 行）。若 `main` 已前进且 grep 结果非 0，先把 `main` 合入本分支（`git merge main`）再执行以下编辑。

- [ ] **Step 2: 编辑 `CLAUDE.md`**

1. 第 7 行 Overview：把下面这段（旧，位于 `Currently: a reusable 3D cube comparison template (`shared/`)` 之后）

```
with two instances — `cube/index.html` (示例数据) and `llm/index.html` (真实数据，Artificial Analysis 2026-12-31 snapshot) — positioning LLMs on three axes: 推理 (reasoning, X), 成本 (cost, Y), 速度 (speed, Z).
```

替换为（新）

```
with three instances — `cube/index.html` (示例数据) and `llm/index.html` (真实数据，Artificial Analysis 2026-12-31 snapshot) positioning LLMs on 推理 (reasoning, X) / 成本 (cost, Y) / 速度 (speed, Z); and `city/index.html` (真实租金 + 主观合成，2026-12-31 snapshot) positioning 18 座国内城市 on 生活成本 (cost, X) / 气候和自然环境 (climate, Y) / 美食 (food, Z).
```

2. Running 的测试命令块：在 `node tests/cube-core.test.js` 后加一行 `node tests/city-page.test.js`。
3. Architecture 列表：在 `cube/index.html` 条目后插入一行：

```
- **`city/index.html`** — 自由职业落脚城市三维定位：生活成本（低优，2025-12 住宅平均租金，元/㎡·月）/ 气候和自然环境（高优，0–100 主观合成）/ 美食（高优，0–100 主观合成），18 座城市，等权综合分（模板逐轴归一化后等权）；数据来源与打分公式写在页面顶部注释。
```

在 `tests/cube-core.test.js` 条目后插入一行：

```
- **`tests/city-page.test.js`** — validates `city/index.html` inline config through `CubeCore.buildModel` (18 城顺序与原始值、三轴方向与等权、归一化综合分排名、单轴筛选、量程刻度、`note`/注释口径).
```

在两条 specs 条目后追加一行：

```
- **`docs/superpowers/specs/2026-12-31-freelance-city-design.md`** — city page design spec (data sources, scoring formulas, config, tests).
```

- [ ] **Step 3: 编辑 `README.md`**

1. 「现有页面」列表在 `llm/index.html` 行后追加一行：

```
- [`city/index.html`](city/index.html) — 自由职业落脚城市三维定位：生活成本 / 气候和自然环境 / 美食，18 座城市等权综合分；生活成本取 2025-12 住宅平均租金，气候和自然环境与美食为 0–100 主观合成（2026-12-31 快照）
```

2. 测试命令块在 `node tests/cube-core.test.js` 后加一行 `node tests/city-page.test.js`。

- [ ] **Step 4: 校验文档改动并重跑测试**

Run: `git diff CLAUDE.md README.md`
Expected: 只有新增行（`+`），无删除行（`-`，diff 头部除外）；`city/index.html`、`node tests/city-page.test.js` 出现在两份文档中。
Run: `node tests/city-page.test.js`
Expected: `11 passed, 0 failed`。

- [ ] **Step 5: 提交**

```bash
git add CLAUDE.md README.md
git commit -m "$(cat <<'EOF'
docs: 同步 city 页说明与测试命令

Co-Authored-By: Claude Code <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: 整分支验收

**Files:** 仅验证，不改文件。

**Interfaces:**
- Consumes: Task 1、Task 2 的产物；设计文档第 8 节验收标准。

- [ ] **Step 1: 跑全部测试**

Run: `node tests/cube-core.test.js && node tests/city-page.test.js`
Expected: 两份测试均通过，退出码 0（`tests/city-page.test.js` 末行 `11 passed, 0 failed`）。

- [ ] **Step 2: 确认改动范围**

Run: `git diff 889173b --stat`
Expected: 只包含 `city/index.html`、`tests/city-page.test.js`、`CLAUDE.md`、`README.md`、`docs/superpowers/specs/2026-12-31-freelance-city-design.md`、`docs/superpowers/plans/2026-12-31-freelance-city.md`；`shared/`、`cube/`、`llm/`、`company/` 无改动。
Run: `git status --short`
Expected: 工作区干净。

- [ ] **Step 3: 浏览器手动核对（交给用户/实现者人工确认）**

打开 `city/index.html`（`file://` 或 `python -m http.server` 后访问 `/city/`）：
- 18 个球、三条轴刻度齐备：生活成本 16/24/33/41/49，气候和自然环境 55/62/68/75/81，美食 33/50/66/83/99；右上角榜单 18 行，前三 威海、昆明、贵阳，末位 三亚。
- tooltip 显示「生活成本 x 元/㎡·月」「气候和自然环境 x 分」「美食 x 分」；单维筛选：只选美食→成都第 1，只选气候→大理第 1、威海第 2，只选生活成本→威海第 1。
