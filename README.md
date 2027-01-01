# lab

个人实验仓库：收集不同表现形式的对比页面。

## 现有页面

- [`cube/index.html`](cube/index.html) — 大模型三维定位（推理 / 成本 / 速度），3D 立方体形式，示例数据
- [`llm/index.html`](llm/index.html) — 大模型三维定位 · 真实数据：前沿与国产/开源代表模型，来源 Artificial Analysis（2026-12-31 快照）
- [`company/index.html`](company/index.html) — 国内大厂三维定位：工作强度 / 福利待遇 / 公司氛围，18 家互联网与科技公司，0–100 主观估算分（基于公开信息整理，仅供参考，2026-12-31 快照）
- [`city/index.html`](city/index.html) — 自由职业落脚城市三维定位：生活成本 / 气候和自然环境 / 美食，18 座城市等权综合分；生活成本取 2025-12 住宅平均租金，气候和自然环境与美食为 0–100 主观合成（2026-12-31 快照）

## 运行

直接用浏览器打开页面（`file://` 即可，无需构建），或：

```sh
python -m http.server
```

页面需要联网从 jsDelivr CDN 加载 Three.js r128。核心逻辑单测：

```sh
node tests/cube-core.test.js
node tests/company-page.test.js
node tests/city-page.test.js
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

方向规则：三条轴都按原始值从立方体原点角沿各自刻度棱向外从小到大摆位和显示刻度；`better: 'high' | 'low'` 只决定综合分、排名、颜色、大小的好坏方向与方向文案（越高越好 / 越低越好），不改变摆位和刻度顺序。

- 图例默认展示全部有效条目；如需限制只展示前 N 名，可配置正整数 `legendTop`。
- 页面内置 1 / 2 / 3 维筛选：只选部分维度时，未选维度压到原点角一侧（2 维落在立方体面、1 维落在对应刻度棱），综合分、排名、颜色与球大小按所选维度对原 `weights` 重新归一化计算；`CubeCore.buildModel(config, { activeKeys })` 可在纯逻辑层完成同样计算。
- 名称绘制在球体内部（`showLabels: 'all'` 常显，`'hover'` 悬停/聚焦显示），球体半径为 `0.20–0.36`。

配置示例见 [`cube/index.html`](cube/index.html)，完整字段说明见设计文档 [`docs/superpowers/specs/2026-12-31-cube-template-design.md`](docs/superpowers/specs/2026-12-31-cube-template-design.md) 与 [`docs/superpowers/specs/2026-12-31-cube-labels-legend-filter-design.md`](docs/superpowers/specs/2026-12-31-cube-labels-legend-filter-design.md)。
