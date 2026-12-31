# 3D 对比模板（cube）设计文档

- 日期：2026-12-31
- 状态：设计已确认，待实施
- 迭代说明：球体半径范围、`legendTop` 默认值、名称标签、默认视角与图例/维度筛选行为已由 [`2026-12-31-cube-labels-legend-filter-design.md`](2026-12-31-cube-labels-legend-filter-design.md) 更新，冲突处以新文档为准。
- 范围：`cube/`（大模型三维对比示例页）+ `shared/`（3D 立方体对比共享运行时）+ `tests/`（核心逻辑单测）

## 1. 背景与目标

仓库将承载一系列不同表现形式的对比页面，前期以 3D 形式为主。现状 `cube/index.html` 是单文件页面，数据（0–100 评分）、权重、配色、刻度全部硬编码，无法直接复用到下一个对比主题。

目标：

1. 抽出可复用的 **3D 立方体对比模板**：共享运行时 + 每页配置，后续新增 3D 对比页只需写一份配置。
2. 以大模型在**推理 / 成本 / 速度**三个维度的对比作为第一个实例，同时验证模板的通用性。
3. 模板支持**任意数值量纲的轴**（含单位与“越高/越低越好”方向），综合分权重可配。
4. 继续优化页面：可读性（刻度与标尺）、图例与点联动、视觉打磨、适配与健壮性。
5. 保持仓库现有约束：无构建工具、无 npm 依赖，`cube/index.html` 可 `file://` 双击直接打开（Three.js r128 仍走 jsDelivr CDN 的 global 脚本）。

非目标（本次不做）：

- 其他表现形式（非立方体的 3D / 2D）的模板；
- 构建脚本、打包器、npm 工程化；
- 真实数据的来源校准（示例数据仅用于演示模板能力）；
- 国际化、主题切换。

## 2. 设计决策摘要

| 决策点 | 结论 |
| --- | --- |
| 模板形态 | 共享运行时 + 每页配置（非复制单文件、非构建生成） |
| 数据能力 | 通用数值轴 + 方向（`high` / `low`）；原始值统一从原点角向外小→大，`better` 只影响得分（综合分/颜色/大小/排名）与方向文案；自动按本页数据量程归一化 |
| 综合分 | 保留；权重可配，缺省等权；驱动颜色、球体大小、图例排名 |
| 代码结构 | 核心逻辑（纯函数，Node 可测）/ 渲染与交互 / 样式 三层 |
| 优化范围 | 刻度与标尺、图例↔点联动与点击聚焦、视觉打磨、适配与健壮性（全部纳入） |

## 3. 文件结构与人机契约

```
shared/
  cube-core.js        纯逻辑：配置校验、归一化、综合分、排名、刻度、颜色/半径。浏览器挂 window.CubeCore，Node 可 require
  cube3d.js           Three.js 渲染 + DOM/交互，暴露 window.Cube3D.mount(config)
  cube3d.css          HUD / 图例 / 工具栏 / tooltip / 状态卡片样式
cube/
  index.html          瘦身后的示例页：页面骨架 + 一份配置对象 + Cube3D.mount(config)
tests/
  cube-core.test.js   Node 内置 assert 跑纯逻辑（node tests/cube-core.test.js）
```

运行时通过 `window.Cube3D.mount(config)` 挂载，自行创建并插入 HUD、图例、工具栏、tooltip、状态卡片的 DOM（挂到 `document.body`）。所有脚本均为非 module 的普通脚本（`file://` 下可加载）。

**后续新增一个 3D 对比页的标准骨架**（仅 `<title>` 与 `Cube3D.mount({...})` 的配置不同）：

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
  /* 配置见第 4 节 */
});
</script>
</body>
</html>
```

## 4. 配置契约

```js
Cube3D.mount({
  title: '大模型三维定位',                       // 必填，非空字符串
  subtitle: '拖拽旋转 · 滚轮缩放 · 悬停看数值',    // 可选，字符串
  note: '示例数据，仅供演示',                     // 可选，HUD 第三行小字
  axes: [                                        // 必填，恰好 3 条；顺序即 X / Y / Z
    { key: 'reasoning', label: '推理', unit: '分',              better: 'high', color: '#8fd36b' },
    { key: 'cost',      label: '成本', unit: '元/百万 tokens',  better: 'low',  color: '#46b0e0' },
    { key: 'speed',     label: '速度', unit: 'tokens/s',        better: 'high', color: '#f2c744' },
  ],
  weights: { reasoning: 0.5, cost: 0.25, speed: 0.25 }, // 可选；缺省等权
  legendTop: 6,                                        // 可选；缺省 6
  showLabels: 'hover',                                 // 可选：'hover' | 'all' | 'none'；缺省 'hover'
  items: [                                             // 必填数组，可为空数组
    { name: 'DeepSeek-V4', reasoning: 92, cost: 0.8, speed: 123 },
  ],
});
```

字段规则：

- `axes[i].key`：必填，非空且三条轴互不重复；同时是 `items` 中取值的字段名。
- `axes[i].label`：必填，非空字符串。
- `subtitle`、`note`：可选，缺省 `''`。
- `axes[i].unit`：可选，缺省 `''`。
- `axes[i].better`：可选，`'high'`（默认，越高越好）或 `'low'`（越低越好）。只决定得分方向与方向文案，不改变摆位与刻度朝向（所有轴都按原始值从原点角向外从小到大）。
- `axes[i].color`：可选，缺省按轴序取 `['#8fd36b', '#46b0e0', '#f2c744']`。
- `weights`：可选对象。若提供：key 必须全部是轴 key（出现未知 key 报错），每条轴都必须给出且为有限非负数，总和必须 > 0；内部按总和归一化。省略时每条轴等权（1/3）。
- `legendTop`：可选，正整数（`Number.isInteger` 且 ≥ 1）；缺省 6；实际显示条数为 `min(legendTop, items.length)`。
- `showLabels`：可选，取值外报错。
- `items[i]`：`name` 为非空字符串；三个轴 key 对应的值必须为有限数字（`typeof === 'number' && Number.isFinite`）；允许携带额外字段（忽略）。

**错误处理分级**

- 配置级错误（`title` 缺失/空、`axes` 非数组或长度 ≠ 3、key 重复、`better`/`showLabels` 非法、`weights` 违反上述规则、`items` 非数组）：`CubeCore.validateConfig` 抛出带中文说明的 `Error`；`Cube3D.mount` 捕获后显示居中错误卡片（「配置错误：…」），不白屏、不抛到控制台未捕获。
- 数据行级错误（某行不是对象、`name` 为空、任一轴值缺失/非数字）：跳过该行，并在 `console.warn` 输出行号与原因；其余行正常渲染。所有行都被跳过时按空数据展示。
- 空数据（`items: []` 或无有效行）：显示居中空态卡片「暂无可比较的数据」。
- `window.THREE` 或 `THREE.OrbitControls` 缺失（CDN 失败）：`mount` 先检测，显示错误卡片「Three.js 加载失败，请检查网络」。

## 5. 数据处理（`cube-core.js`，纯逻辑）

对外接口（同时支持浏览器全局 `window.CubeCore` 与 Node `module.exports`）：

- `validateConfig(config)`：不合法时抛 `Error`，合法返回 `undefined`。
- `buildModel(config)`：先 `validateConfig`，再返回渲染模型（见 5.8）。`items` 为空或全部无效时返回 `items: []` 的模型，不抛错。

### 5.1 逐轴归一化为 0–100 分

对每条轴，取全部**有效行**在该轴上的 `min`、`max`，并定义原始值占比 `u`（0=最小值，1=最大值）：

- 若 `max === min`（含仅 1 条数据）：`u = 0.5`，该轴所有行得分固定为 `50`。
- 否则 `u = (v - min) / (max - min)`。
- `better === 'high'`：`score = u * 100`
- `better === 'low'`：`score = (1 - u) * 100`

`u` 同时驱动坐标与刻度（见 5.2、5.6）；`better` 只影响 `score`（综合分、排名、颜色、半径）与方向文案，不影响几何朝向。

### 5.2 立方体坐标

`L = 4`。三条刻度棱从**原点角** `O = (-L/2, -L/2, +L/2)` 射出，按轴序（`axes[0]`→X，`axes[1]`→Y，`axes[2]`→Z）分别沿 `+X`、`+Y`、`−Z` 方向。对每条轴的原始值占比 `u`（见 5.1）：

`pos = O + L × u × 棱方向`，即：

- `x = (u - 0.5) * L`
- `y = (u - 0.5) * L`
- `z = (0.5 - u) * L`

所有轴统一**原始值从原点角沿棱向外从小到大**（原点角即三轴最小值角）；`better` 只影响得分换算（5.1），不改变几何朝向与刻度顺序。

### 5.3 综合分与排名

- `composite = Σ(weights[key] × score[key])`，范围 0–100。
- 排名：按 `composite` 降序稳定排序（并列时保持 `items` 原始顺序），`rank = 排序后下标 + 1`。

### 5.4 颜色映射

- 沿用现有 `STOPS = [[30,51,88],[47,127,208],[70,176,224],[143,211,107],[242,199,68],[242,128,60]]` 的冷→暖分段线性插值。
- 相对映射：`t = (composite - compositeMin) / (compositeMax - compositeMin)`；`compositeMax === compositeMin` 时 `t = 0.5`。`t ∈ [0,1]` 映射到 `STOPS` 全程（`t * (STOPS.length - 1)` 插值）。
- 输出 `rgb(r,g,b)` 字符串（`Math.round`）。

### 5.5 球体半径

- 相对映射同 5.4 的 `t`：`radius = 0.13 + t * (0.27 - 0.13)`；`compositeMax === compositeMin` 时 `radius = 0.20`。

### 5.6 刻度

- 每条轴 5 个刻度：轴占比 `u = 0, 0.25, 0.5, 0.75, 1`（沿棱从原点角向外）。
- 原始值换算：`raw = min + (max - min) * u`；所有轴（含 `better === 'low'`）原始数值都从原点角向外递增。
- 刻度文字：按步长 `(max - min) / 4` 自适应小数位（0 / 1 / 2 位），保证同轴 5 个刻度文字互不相同、不出现长尾浮点；`max === min` 时 5 个刻度都显示该值。
- 轴标签第二行文字：方向词（`high` → `越高越好`，`low` → `越低越好`）与单位用 ` · ` 连接；单位为空时只显示方向词。

### 5.7 内部辅助函数

颜色插值、刻度格式化、`clamp` 等实现为纯函数；至少 `colorAt(t)`、`tickText(raw, step)` 通过 `CubeCore` 导出，便于单测。

### 5.8 `buildModel` 返回模型

```js
{
  title, subtitle, note, showLabels,
  axes: [{
    key, label, unit, better, color,
    min, max,                        // 原始值量程
    directionText,                   // '越高越好' | '越低越好'
    subText,                         // '越高越好 · 分'
    ticks: [{ u, raw, text }],       // 5 个，u 升序（0→1），raw 从小到大
  }],
  weights: { [key]: normalizedWeight },
  compositeRange: { min, max },
  items: [{                          // 原始顺序；排名单独用 rank 字段
    name,
    raw:    { [key]: number },
    score:  { [key]: 0..100 },
    pos:    [x, y, z],
    composite, compositeT,           // compositeT = 5.4 的 t
    rank,
    color,                           // 'rgb(...)'
    radius,
    sourceIndex,                     // 原始 items 下标
  }],
  warnings: [string],                // 被跳过行的说明
}
```

`items` 数组保持有效行的原始顺序（渲染入场动画按此顺序错峰）；排名只体现在 `rank` 字段。

## 6. 渲染与交互（`cube3d.js` + `cube3d.css`）

### 6.1 DOM 结构（由 `cube3d.js` 创建并插入 `body`）

```
.hud        左上：title、subtitle、note（pointer-events:none）
.legend     右上：排名行（名次 / 名称 / 综合分）+ 综合分色带 + 窄屏折叠按钮
.bar        底部居中：暂停自转 / 复位视角
#tip        tooltip（opacity 过渡）
.cube-overlay  状态卡片（配置错误 / 空数据 / Three 加载失败），居中
```

样式提供 `:root` 设计令牌：`--bg:#0d1017`、`--accent:#f2c744`、`--text:#cdd6e4`、`--sub:#7c8798`、`--panel:rgba(18,22,30,.72)`、`--border:#222c3d`，字体栈沿用现有 `-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`。UI 文案全部中文。

### 6.2 场景

- 背景：`body` 用 CSS 径向渐变（中心 `#121a2a` → 边缘 `#0a0d14`）；renderer `WebGLRenderer({antialias:true, alpha:true})`，透明画布叠在渐变上；`setPixelRatio(Math.min(devicePixelRatio, 2))`。
- 相机：`PerspectiveCamera(48, aspect, 0.1, 200)`，初始位置 `(6.2, 4.6, 7.2)`。
- OrbitControls：`enableDamping`、`dampingFactor 0.08`、`autoRotate`（默认开启，速度 1.1）、`minDistance 4`、`maxDistance 22`。
- 立方体线框：`EdgesGeometry(BoxGeometry(4,4,4))`，颜色 `0x39445a`。
- 参考网格：在三个背面（`x=-2`、`y=-2`、`z=-2`）绘制 4×4 等距淡网格线（每面两方向各 3 条内部线，与刻度 25% 步长对齐），颜色深于线框（约 `#1a2333`）、低不透明度，不重复描棱边。
- 刻度：每条轴 5 个刻度，贴在三条可见棱外侧（具体偏移实现时按默认视角微调）：
  - X 轴（推理）：前底棱 `y=-L/2, z=+L/2`，文字在棱下方外侧；
  - Y 轴（成本）：左前竖棱 `x=-L/2, z=+L/2`，文字在棱左侧外侧；
  - Z 轴（速度）：左下棱 `x=-L/2, y=-L/2`，文字在棱下方外侧。
  每个刻度 = 一小段刻度短线 + canvas 文字精灵（`depthTest:false`），沿棱从原点角 `(-L/2, -L/2, +L/2)` 向外按 `u` 从 0 到 1 排列（X/Y 沿正向、Z 沿 `−Z` 方向；原点角为各轴最小值，棱另一端为最大值）。
- 轴标签：两行 canvas 精灵，第一行 `label`（轴色，粗体大字），第二行 `subText`（浅灰小字）；贴近各自带刻度的棱放置（与 5.2 轴序耦合：`axes[0]→X`、`axes[1]→Y`、`axes[2]→Z`）：
  - X 轴：前底刻度棱下方居中；
  - Y 轴：左前竖刻度棱顶端上方；
  - Z 轴：左下刻度棱中段上方外侧。
- 原点标识：三条带刻度棱的交汇角 `(-L/2, -L/2, +L/2)` 处放置白色小圆点与「原点」文字精灵；静态常显，不参与悬停隔离。

### 6.3 数据点

- 球体：`SphereGeometry(radius, 24, 24)` + `MeshBasicMaterial({color, transparent:true, opacity:0.92})`，位置 `model.items[i].pos`。
- 光晕：每球附一个 additive 混合的 Sprite（canvas 径向渐变纹理：轴/综合色 → 透明），尺寸约 `radius × 5`，不写深度（`depthWrite:false`）。
- 入场动画：球体与光晕从缩放 0 到目标尺寸，ease-out，单球 500ms，按 `items` 原始顺序错峰 40ms；结束后恢复目标缩放。
- 点名称标签：canvas 精灵，`depthTest:false`，默认位于球体上方；每帧做屏幕空间避让布局，按排名顺序依次选择第一个不与刻度数字、轴标签、原点文字、其它球体、已放置名称及视口边缘重叠的候选位（上 → 下 → 右 → 左 → 斜向 → 逐步外扩，仍无位则向上堆叠），位置平滑过渡：
  - `showLabels: 'hover'`（默认）：仅悬停或聚焦中的对象显示（此时位于球体上方）；
  - `'all'`：全部常显并参与避让；
  - `'none'`：永不显示。

### 6.4 图例

- 右上角，列出本页 `composite` 排名前 `min(legendTop, items.length)` 的行：`名次. 名称` + 综合分（一位小数，tabular-nums），按 `rank` 升序。
- 行下方：综合分色带（`STOPS` 全域 CSS 线性渐变），左右端标注 `compositeRange.min` / `max`（一位小数），并有一行小字「综合分 · 球体颜色与大小」。
- 窄屏（`max-width: 720px`）：图例默认折叠，只显示前 3 行，图例底部有「展开全部 / 收起」按钮切换全部行；色带与说明保持可见。宽屏不显示该按钮。

### 6.5 悬停联动

- 悬停图例行（`mouseenter`/`pointerenter`）：
  - 对应球体放大到 1.3 倍、保持全不透明；其余球体 opacity 降到 0.35；
  - 对应图例行高亮（accent 色）；tooltip 显示在该球体的屏幕投影位置。
- 悬停球体：对应图例行高亮，tooltip 跟随指针；其余球体压暗到 0.35；该球放大到 1.3 倍。
- 移出后恢复常态（若处于聚焦态则恢复聚焦态表现）。

### 6.6 点击聚焦 / 隔离

- 区分点击与拖拽：`pointerdown` 到 `pointerup` 位移 < 4px 且间隔 < 300ms 视为点击。
- 点击球体或图例行 → 进入聚焦（target 为该对象）：
  - 选中球放大到 1.35 倍并显示名称标签（`showLabels:'none'` 时不显示名称但仍有其余聚焦效果）；
  - 其余球体 opacity 降到 0.15；
  - `controls.target` 在约 400ms 内以缓动从当前值过渡到该球坐标；
  - 选中对象的详情 tooltip 固定跟随该球屏幕投影常显（每帧更新，触屏可见）；若此时指针悬停在其他球/图例行上，悬停对象的 tooltip 临时优先，移开后回到聚焦对象的 tooltip；
  - 自转若未被用户暂停，继续围绕当前 target（即聚焦点）旋转。
- 退出聚焦：再次点击同一对象、点击空白画布、按 `Esc`。退出后其余球恢复常态，`controls.target` 在约 400ms 内缓动回 `(0,0,0)`。
- 点击空白（非球体）且未处于聚焦时无动作。

### 6.7 Tooltip

- 内容（多行）：
  - 第一行：`名称`（accent 色加粗）
  - 第二行：`综合 {composite.toFixed(1)} · 第 {rank} 名`
  - 其后每轴一行：`{label} {raw} {unit}`。`raw` 最多保留 2 位小数并去掉尾随 0（整数直接显示整数）；`unit` 为空时该行不显示单位。
- 定位：鼠标悬停时以指针为锚点；图例悬停/聚焦态以对应球的屏幕投影为锚点。每次显示后用自身宽高钳制在视口内（四周至少留 8px），不越界。
- 显示/隐藏用 `opacity` 过渡（0.12s），隐藏时不拦截指针（`pointer-events:none`）。

### 6.8 工具栏与自转

- 按钮「暂停自转 / 开启自转」：切换用户暂停状态并更新文案（沿用现有语义）。
- 按钮「复位视角」：相机位置回到 `(6.2, 4.6, 7.2)`、`controls.target` 回 `(0,0,0)`、退出聚焦、`controls.update()`；不改变用户的自转暂停状态。
- 自转：拖拽 `start` 时暂停自转并清除恢复定时器；`end` 时若用户未暂停，2.5s 后恢复自转。
- 触屏：统一走 pointer 事件；点按球体/图例行 = 点击聚焦并显示 tooltip。

### 6.9 适配与降级

- `resize`：更新相机 aspect、投影矩阵、renderer 尺寸，以及 tooltip 钳制所需视口尺寸。
- `prefers-reduced-motion: reduce`：跳过入场动画；默认不自转（按钮初始为「开启自转」）。
- 状态卡片（`.cube-overlay`）覆盖在画面中央，包含标题与说明文字：
  - 配置错误：「配置错误」+ 具体错误信息；
  - 空数据：「暂无可比较的数据」；
  - Three 加载失败：「Three.js 加载失败，请检查网络」。
- 脏数据行跳过时 `console.warn`，页面不显示额外告警（模型内 `warnings` 保留供调试与单测）。

## 7. 示例页：`cube/index.html`

页面结构变为第 3 节的标准骨架 + 以下配置；原有 `DATA` / `comp` / `STOPS` / `map` 等硬编码逻辑全部移入 `shared/`。

- `title`: `大模型三维定位`
- `subtitle`: `拖拽旋转 · 滚轮缩放 · 悬停看数值`
- `note`: `示例数据，仅供演示`
- 轴（顺序 X / Y / Z）：
  1. `reasoning` 推理，单位 `分`，`better:'high'`，色 `#8fd36b`
  2. `cost` 成本，单位 `元/百万 tokens`，`better:'low'`，色 `#46b0e0`
  3. `speed` 速度，单位 `tokens/s`，`better:'high'`，色 `#f2c744`
- 权重：`{ reasoning: 0.5, cost: 0.25, speed: 0.25 }`
- 数据（由原 0–100 示例评分换算：`reasoning = r`；`cost = 0.2 + (100 - c) × 0.06` 取 1 位小数；`speed = s × 1.5`；均为示例数值）：

| name | reasoning | cost | speed |
| --- | ---: | ---: | ---: |
| Claude 4.5 | 95 | 3.7 | 93 |
| GPT-5.2 | 94 | 3.9 | 87 |
| Gemini 3 Pro | 90 | 2.9 | 105 |
| DeepSeek-V4 | 92 | 0.8 | 123 |
| Qwen3-Max | 87 | 1.1 | 120 |
| Kimi K2 | 84 | 1.5 | 111 |
| GLM-5 | 83 | 1.3 | 117 |
| Llama 4 | 78 | 0.7 | 108 |
| Mistral L | 76 | 0.9 | 126 |
| Doubao 1.8 | 77 | 1.0 | 132 |
| Grok 4 | 89 | 3.2 | 135 |
| o4-mini | 91 | 1.9 | 99 |

## 8. 验证与文档

### 8.1 单元测试 `tests/cube-core.test.js`

运行：`node tests/cube-core.test.js`（仅用 Node 内置 `assert`/`console`，失败退出码 1，逐项打印通过/失败）。覆盖：

1. high 轴归一化：最小值→0、最大值→100、中点→50。
2. low 轴归一化：最小值→100、最大值→0（方向反转）。
3. 等值轴（含单条数据）：得分 50，坐标 0，不出现 NaN。
4. 坐标映射：所有轴原始值 min→原点角端、max→棱另一端（X/Y 正向、Z 反向），顺序对应 axes[0..2] 的 x/y/z；等值轴取各轴中点。
5. 综合分：缺省等权；自定义权重按总和归一化；加权结果正确。
6. 排名：降序、并列时保持原始顺序、`rank` 连续。
7. 颜色：`colorAt(0)`/`colorAt(1)` 等于 STOPS 首尾色；`colorAt(0.5)` 落在中段；所有等综合分时取 `t=0.5`。
8. 半径：最小综合分→0.13、最大→0.27；全等→0.20。
9. 刻度：5 个刻度 `u` 为 0..1；所有轴（含 low 轴）原始值均递增；端点等于 min/max；刻度文字无重复、无长尾浮点；`max===min` 时 5 个相同且 `u` 仍为 0..1。
10. 脏数据：缺轴值、非数字（字符串/NaN/Infinity）、空 `name`、非对象行被跳过且 `warnings` 记录；有效行保留原始顺序；`sourceIndex` 正确。
11. 配置校验错误：缺 `title`、`axes` 少于/多于 3 条、key 重复、非法 `better`/`showLabels`、`weights` 含未知 key / 缺轴 / 负值 / 总和 0、`items` 非数组，均抛中文 `Error`。
12. 空 `items`：返回 `items: []` 的模型，不抛错。

### 8.2 浏览器手动验证清单（`file://` 打开 `cube/index.html`）

- 页面正常渲染，控制台无报错；HUD、图例（6 行 + 色带）、工具栏、刻度、轴标签显示完整。
- 默认视角三条轴刻度均从小到大：推理左→右 76→95、成本下→上 0.7→3.9、速度左→右 87→135；原点角为各轴最小值（推理 76 / 成本 0.7 / 速度 87）。
- 悬停球体 ↔ 图例行双向高亮联动，tooltip 显示名称、综合分/排名、原始值+单位，且贴近视口边缘时不出界。
- 点击球体/图例行进入聚焦：其余点压暗、target 平滑移动、tooltip 跟随；再次点击/点空白/`Esc` 退出聚焦并回中。
- 拖拽自转暂停、松手 2.5s 恢复；「暂停自转」「复位视角」行为正确；复位会退出聚焦。
- 窗口缩至 ≤720px：图例折叠为 3 行可展开，副标题/图例不遮挡操作。
- DevTools 模拟 `prefers-reduced-motion`：无入场动画、默认不自转。
- 断网（或屏蔽 CDN）打开：显示「Three.js 加载失败，请检查网络」卡片。
- 临时把配置改为 `items: []` 或删掉 `title` 后刷新：分别显示空态卡片、配置错误卡片。

### 8.3 文档同步

- `CLAUDE.md`：更新 Overview / Architecture / Notes，反映 `shared/` 分层、`cube/index.html` 配置化、测试命令 `node tests/cube-core.test.js`、轴序耦合说明。
- `README.md`：补充「3D 对比页模板」用法：页面骨架、配置字段说明、新增一个页面的步骤。

## 9. 约束与验收标准

约束：

- 无构建、无 npm 依赖；`shared/*.js` 为非 module 脚本，`file://` 可直接运行。
- Three.js 保持 r128 CDN（`build/three.min.js` 与 `examples/js/controls/OrbitControls.js`）。
- 界面文案中文；深色底 `#0d1017` + 强调色 `#f2c744` 基调不变。
- 轴序耦合：`axes[0]→X`、`axes[1]→Y`、`axes[2]→Z` 同时驱动坐标映射、轴标签位置与刻度放置。

验收标准：

1. `cube/index.html` 仅包含骨架 + 配置 + `Cube3D.mount(config)`，硬编码的渲染/数据逻辑全部在 `shared/`。
2. 新增一个 3D 对比页只需新建一个目录与一份配置（不改 `shared/`）。
3. 第 8.1 节单测全部通过；第 8.2 节手动清单全部通过。
4. 第 3 节文件中列出的新增/修改文件齐备；`CLAUDE.md`、`README.md` 已同步。
