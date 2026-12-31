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

test('坐标映射：原始值 min→原点角端，max→棱另一端（X/Y 正向、Z 反向）', function(){
  const m = CubeCore.buildModel(baseConfig());
  assert.deepStrictEqual(m.items[0].pos, [-2, 2, -2]);
  assert.deepStrictEqual(m.items[1].pos, [0, -2, 2]);
  assert.deepStrictEqual(m.items[2].pos, [2, 0, -2]);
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
    { name: 'Infinity', a: Infinity, b: 1, c: 1 },
    { name: '正常', a: 10, b: 2, c: 20 },
  ]});
  const m = CubeCore.buildModel(cfg);
  assert.strictEqual(m.items.length, 1);
  assert.strictEqual(m.items[0].name, '正常');
  assert.strictEqual(m.items[0].sourceIndex, 6);
  assert.strictEqual(m.warnings.length, 6);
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

test('配置错误：原型链同名轴 key（toString）不被误判为重复', function(){
  const cfg = baseConfig({ items: [{ name: 'A', toString: 1, b: 2, c: 3 }] });
  cfg.axes[0] = { key: 'toString', label: 'T', better: 'high' };
  const m = CubeCore.buildModel(cfg);
  assert.strictEqual(m.items.length, 1);
  assert.strictEqual(m.items[0].raw.toString, 1);
});

test('配置错误：weights 含原型链同名未知 key（toString）', function(){
  const cfg = baseConfig();
  cfg.weights = { a: 1, b: 1, c: 1, toString: 1 };
  assert.throws(function(){ CubeCore.buildModel(cfg); }, /weights/);
});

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
  approx(m.items[0].radius, 0.20);
  assert.strictEqual(m.items[0].color, CubeCore.colorAt(0));
  approx(m.items[2].compositeT, 1);
  approx(m.items[2].radius, 0.36);
  assert.strictEqual(m.items[2].color, CubeCore.colorAt(1));
  approx(m.items[1].compositeT, 1 / 3);
  approx(m.items[1].radius, 0.20 + 0.16 / 3);
});

test('相对映射：全部综合分相等时取 t=0.5、半径 0.28', function(){
  const flat = CubeCore.buildModel(baseConfig({ items: [
    { name: 'X', a: 1, b: 1, c: 1 },
    { name: 'Y', a: 1, b: 1, c: 1 },
  ]}));
  approx(flat.items[0].compositeT, 0.5);
  approx(flat.items[1].compositeT, 0.5);
  approx(flat.items[0].radius, 0.28);
  assert.strictEqual(flat.items[0].color, CubeCore.colorAt(0.5));
});

test('刻度：5 个、u 0..1、high 轴原始值递增且端点等于 min/max', function(){
  const m = CubeCore.buildModel(baseConfig());
  const axisA = m.axes[0];
  assert.strictEqual(axisA.ticks.length, 5);
  assert.deepStrictEqual(axisA.ticks.map(function(t){ return t.u; }), [0, 0.25, 0.5, 0.75, 1]);
  approx(axisA.ticks[0].raw, 10);
  approx(axisA.ticks[2].raw, 20);
  approx(axisA.ticks[4].raw, 30);
  for (let i = 1; i < 5; i++) assert.ok(axisA.ticks[i].raw > axisA.ticks[i - 1].raw);
  assert.deepStrictEqual(axisA.ticks.map(function(t){ return t.text; }), ['10', '15', '20', '25', '30']);
  assert.strictEqual(axisA.min, 10);
  assert.strictEqual(axisA.max, 30);
});

test('刻度：low 轴也从小到大（原始值递增、端点等于 min/max）', function(){
  const m = CubeCore.buildModel(baseConfig());
  const axisB = m.axes[1];
  assert.deepStrictEqual(axisB.ticks.map(function(t){ return t.u; }), [0, 0.25, 0.5, 0.75, 1]);
  approx(axisB.ticks[0].raw, 1);
  approx(axisB.ticks[4].raw, 5);
  for (let i = 1; i < 5; i++) assert.ok(axisB.ticks[i].raw > axisB.ticks[i - 1].raw);
  assert.deepStrictEqual(axisB.ticks.map(function(t){ return t.text; }), ['1', '2', '3', '4', '5']);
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
  assert.deepStrictEqual(m.axes[0].ticks.map(function(t){ return t.u; }), [0, 0.25, 0.5, 0.75, 1]);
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
  assert.strictEqual(m.legendTop, 3);
  assert.deepStrictEqual(m.activeKeys, ['a', 'b', 'c']);
  assert.deepStrictEqual(m.axes.map(function(a){ return a.active; }), [true, true, true]);
  assert.strictEqual(m.showLabels, 'hover');
  assert.strictEqual(m.subtitle, '');
  assert.strictEqual(m.note, '');
});

test('activeKeys：选 2 个维度时未选轴压到原点角一侧（立方体面）', function(){
  const mAB = CubeCore.buildModel(baseConfig(), { activeKeys: ['a', 'b'] });
  assert.deepStrictEqual(mAB.activeKeys, ['a', 'b']);
  assert.deepStrictEqual(mAB.axes.map(function(a){ return a.active; }), [true, true, false]);
  assert.deepStrictEqual(mAB.items[0].pos, [-2, 2, 2]);
  assert.deepStrictEqual(mAB.items[1].pos, [0, -2, 2]);
  assert.deepStrictEqual(mAB.items[2].pos, [2, 0, 2]);

  const mAC = CubeCore.buildModel(baseConfig(), { activeKeys: ['a', 'c'] });
  assert.deepStrictEqual(mAC.items[0].pos, [-2, -2, -2]);
  assert.deepStrictEqual(mAC.items[1].pos, [0, -2, 2]);

  const mBC = CubeCore.buildModel(baseConfig(), { activeKeys: ['b', 'c'] });
  assert.deepStrictEqual(mBC.items[0].pos, [-2, 2, -2]);
  assert.deepStrictEqual(mBC.items[1].pos, [-2, -2, 2]);
});

test('activeKeys：只选 1 个维度时点落在对应刻度棱上', function(){
  const mA = CubeCore.buildModel(baseConfig(), { activeKeys: ['a'] });
  assert.deepStrictEqual(mA.items[0].pos, [-2, -2, 2]);
  assert.deepStrictEqual(mA.items[1].pos, [0, -2, 2]);
  assert.deepStrictEqual(mA.items[2].pos, [2, -2, 2]);

  const mB = CubeCore.buildModel(baseConfig(), { activeKeys: ['b'] });
  assert.deepStrictEqual(mB.items[0].pos, [-2, 2, 2]);
  assert.deepStrictEqual(mB.items[1].pos, [-2, -2, 2]);
  assert.deepStrictEqual(mB.items[2].pos, [-2, 0, 2]);

  const mC = CubeCore.buildModel(baseConfig(), { activeKeys: ['c'] });
  assert.deepStrictEqual(mC.items[0].pos, [-2, -2, -2]);
  assert.deepStrictEqual(mC.items[1].pos, [-2, -2, 2]);
  assert.deepStrictEqual(mC.items[2].pos, [-2, -2, -2]);
});

test('activeKeys：权重在所选维度间按原比例重新归一化', function(){
  const cfg = baseConfig({ weights: { a: 2, b: 1, c: 1 } });
  const mAB = CubeCore.buildModel(cfg, { activeKeys: ['a', 'b'] });
  approx(mAB.weights.a, 2 / 3);
  approx(mAB.weights.b, 1 / 3);
  assert.strictEqual(mAB.weights.c, 0);
  approx(mAB.items[1].composite, 50 * 2 / 3 + 100 * 1 / 3);

  const mA = CubeCore.buildModel(cfg, { activeKeys: ['a'] });
  assert.strictEqual(mA.weights.a, 1);
  assert.strictEqual(mA.weights.b, 0);
  assert.strictEqual(mA.weights.c, 0);

  const mBC = CubeCore.buildModel(cfg, { activeKeys: ['b', 'c'] });
  assert.strictEqual(mBC.weights.a, 0);
  approx(mBC.weights.b, 0.5);
  approx(mBC.weights.c, 0.5);

  const mDefault = CubeCore.buildModel(baseConfig(), { activeKeys: ['a', 'b'] });
  approx(mDefault.weights.a, 0.5);
  approx(mDefault.weights.b, 0.5);
  assert.strictEqual(mDefault.weights.c, 0);
});

test('activeKeys：综合分、排名、颜色与半径按所选维度重算', function(){
  const mA = CubeCore.buildModel(baseConfig(), { activeKeys: ['a'] });
  approx(mA.items[0].composite, 0);
  approx(mA.items[1].composite, 50);
  approx(mA.items[2].composite, 100);
  assert.strictEqual(mA.items[2].rank, 1);
  assert.strictEqual(mA.items[1].rank, 2);
  assert.strictEqual(mA.items[0].rank, 3);
  assert.strictEqual(mA.items[2].color, CubeCore.colorAt(1));
  approx(mA.items[2].radius, 0.36);
  assert.strictEqual(mA.items[0].color, CubeCore.colorAt(0));
  approx(mA.items[0].radius, 0.20);

  const mB = CubeCore.buildModel(baseConfig(), { activeKeys: ['b'] });
  approx(mB.items[0].composite, 0);
  approx(mB.items[1].composite, 100);
  approx(mB.items[2].composite, 50);
  assert.strictEqual(mB.items[1].rank, 1);
  assert.strictEqual(mB.items[2].rank, 2);
  assert.strictEqual(mB.items[0].rank, 3);
  approx(mB.items[1].radius, 0.36);
});

test('activeKeys：所选轴原权重全为 0 时降级为等权，不出现 NaN', function(){
  const cfg = baseConfig({ weights: { a: 0, b: 1, c: 1 } });
  const m = CubeCore.buildModel(cfg, { activeKeys: ['a'] });
  assert.strictEqual(m.weights.a, 1);
  assert.strictEqual(m.weights.b, 0);
  assert.strictEqual(m.weights.c, 0);
  approx(m.items[0].composite, 0);
  approx(m.items[1].composite, 50);
  approx(m.items[2].composite, 100);
  m.items.forEach(function(it){ assert.ok(Number.isFinite(it.composite)); });
});

test('activeKeys：非法输入抛中文错误', function(){
  assert.throws(function(){ CubeCore.buildModel(baseConfig(), 'x'); }, /options 必须是对象/);
  assert.throws(function(){ CubeCore.buildModel(baseConfig(), { activeKeys: 'a' }); }, /activeKeys 必须是数组/);
  assert.throws(function(){ CubeCore.buildModel(baseConfig(), { activeKeys: [] }); }, /至少包含 1 个维度/);
  assert.throws(function(){ CubeCore.buildModel(baseConfig(), { activeKeys: ['z'] }); }, /未知轴/);
  assert.throws(function(){ CubeCore.buildModel(baseConfig(), { activeKeys: ['a', 'a'] }); }, /重复轴/);
});

test('activeKeys：输出按 axes 顺序规范化', function(){
  const m = CubeCore.buildModel(baseConfig(), { activeKeys: ['c', 'a'] });
  assert.deepStrictEqual(m.activeKeys, ['a', 'c']);
  assert.deepStrictEqual(m.axes.map(function(a){ return a.active; }), [true, false, true]);
  assert.deepStrictEqual(m.items[0].pos, [-2, -2, -2]);
});

test('legendTop：显式配置取 min(config.legendTop, items.length)', function(){
  assert.strictEqual(CubeCore.buildModel(baseConfig({ legendTop: 2 })).legendTop, 2);
  assert.strictEqual(CubeCore.buildModel(baseConfig({ legendTop: 10 })).legendTop, 3);
});

test('空 items 配合 activeKeys：返回空模型且 legendTop 为 0', function(){
  const m = CubeCore.buildModel(baseConfig({ items: [] }), { activeKeys: ['a'] });
  assert.deepStrictEqual(m.items, []);
  assert.deepStrictEqual(m.activeKeys, ['a']);
  assert.strictEqual(m.legendTop, 0);
  assert.strictEqual(m.compositeRange.min, 0);
  assert.strictEqual(m.compositeRange.max, 0);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
