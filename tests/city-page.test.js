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

test('city 页：note 估算宽度不超过 HUD 可用宽度（1024 视口不与榜单重叠）', function(){
  const cfg = loadPageConfig();
  // 11px 字号近似：中文/全角 11px、空格 3px、其余 6px；1024 视口减去左 16px、榜单约 212px、右 16px 与 12px 间隙后约 768px 可用
  let width = 0;
  for (const ch of cfg.note){
    const c = ch.codePointAt(0);
    width += ((c > 0x2e80 && c < 0xffef) || c === 0x2014 || c === 0x2212 || c === 0xb7) ? 11 : (c === 0x20 ? 3 : 6);
  }
  assert.ok(width <= 760, 'note 估算宽度 ' + width + 'px 应 ≤ 760px，避免在 1024 宽视口伸入右上角榜单下方');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
