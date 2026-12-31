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

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
