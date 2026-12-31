(function(root, factory){
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CubeCore = factory();
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';

  var L = 4;
  /* 三条刻度棱从原点角 (-L/2, -L/2, +L/2) 沿 +X / +Y / −Z 射出，原始值一律从原点角向外递增 */
  var AXIS_ORIGIN = [-L / 2, -L / 2, L / 2];
  var AXIS_SIGN = [1, 1, -1];
  var TICK_US = [0, 0.25, 0.5, 0.75, 1];
  var DEFAULT_COLORS = ['#8fd36b', '#46b0e0', '#f2c744'];
  var RADIUS_MIN = 0.20, RADIUS_MAX = 0.36;
  var STOPS = [[30,51,88],[47,127,208],[70,176,224],[143,211,107],[242,199,68],[242,128,60]];

  function isObject(v){ return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isFiniteNumber(v){ return typeof v === 'number' && Number.isFinite(v); }
  function nonEmptyString(v){ return typeof v === 'string' && v.trim() !== ''; }

  /* 原始值 ↔ 轴占比（0=最小值，1=最大值；等值轴取 0.5） */
  function rawToFrac(v, min, max){
    return max === min ? 0.5 : (v - min) / (max - min);
  }
  function fracToRaw(u, min, max){
    return max === min ? min : min + (max - min) * u;
  }
  function axisCoord(ai, u){
    return AXIS_ORIGIN[ai] + AXIS_SIGN[ai] * L * u;
  }

  function validateConfig(config){
    if (!isObject(config)) throw new Error('配置必须是一个对象');
    if (!nonEmptyString(config.title)) throw new Error('title 必须是非空字符串');
    if (config.subtitle !== undefined && typeof config.subtitle !== 'string') throw new Error('subtitle 必须是字符串');
    if (config.note !== undefined && typeof config.note !== 'string') throw new Error('note 必须是字符串');
    if (!Array.isArray(config.axes) || config.axes.length !== 3) throw new Error('axes 必须是恰好 3 条轴的数组');
    var seen = Object.create(null);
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

  function normalizeWeights(axes, weights, activeMap){
    var out = {};
    var active = axes.filter(function(a){ return activeMap[a.key]; });
    var sum = 0;
    active.forEach(function(a){ sum += weights ? weights[a.key] : 1; });
    if (!(sum > 0)){
      axes.forEach(function(a){
        out[a.key] = activeMap[a.key] ? 1 / active.length : 0;
      });
      return out;
    }
    axes.forEach(function(a){
      out[a.key] = activeMap[a.key] ? (weights ? weights[a.key] : 1) / sum : 0;
    });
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

  function buildModel(config, options){
    validateConfig(config);
    if (options !== undefined && !isObject(options)) throw new Error('options 必须是对象');
    var activeSet = null;
    if (options && options.activeKeys !== undefined){
      var keys = options.activeKeys;
      if (!Array.isArray(keys)) throw new Error('activeKeys 必须是数组');
      if (!keys.length) throw new Error('activeKeys 至少包含 1 个维度');
      var axisKeys = Object.create(null);
      config.axes.forEach(function(a){ axisKeys[a.key] = true; });
      activeSet = Object.create(null);
      keys.forEach(function(k){
        if (typeof k !== 'string' || !axisKeys[k]) throw new Error('activeKeys 含未知轴 "' + String(k) + '"');
        if (activeSet[k]) throw new Error('activeKeys 含重复轴 "' + k + '"');
        activeSet[k] = true;
      });
    }
    var axesCfg = resolveAxes(config);
    var activeMap = Object.create(null);
    axesCfg.forEach(function(a){
      if (!activeSet || activeSet[a.key]) activeMap[a.key] = true;
    });
    var activeKeys = axesCfg.filter(function(a){ return activeMap[a.key]; })
      .map(function(a){ return a.key; });
    var weights = normalizeWeights(axesCfg, config.weights, activeMap);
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
      axesCfg.forEach(function(a, ai){
        var v = r.item[a.key];
        var rg = ranges[a.key];
        var u = rawToFrac(v, rg.min, rg.max);
        raw[a.key] = v;
        score[a.key] = (a.better === 'low' ? 1 - u : u) * 100;
        pos.push(axisCoord(ai, activeMap[a.key] ? u : 0));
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

    items.forEach(function(it){
      it.compositeT = cMax === cMin ? 0.5 : (it.composite - cMin) / (cMax - cMin);
      it.color = colorAt(it.compositeT);
      it.radius = RADIUS_MIN + it.compositeT * (RADIUS_MAX - RADIUS_MIN);
    });

    var axes = axesCfg.map(function(a){
      var rg = ranges[a.key];
      var flat = rg.max === rg.min;
      var rawTicks = TICK_US.map(function(u){
        return fracToRaw(u, rg.min, rg.max);
      });
      var decimals = flat ? 0 : pickDecimals(rawTicks);
      var ticks = rawTicks.map(function(raw, i){
        return { u: TICK_US[i], raw: raw, text: flat ? formatRaw(raw) : tickText(raw, decimals) };
      });
      var directionText = a.better === 'low' ? '越低越好' : '越高越好';
      return {
        key: a.key, label: a.label, unit: a.unit, better: a.better, color: a.color,
        active: !!activeMap[a.key],
        min: rg.min, max: rg.max,
        directionText: directionText,
        subText: directionText + (a.unit ? ' · ' + a.unit : ''),
        ticks: ticks,
      };
    });

    return {
      title: config.title,
      subtitle: config.subtitle || '',
      note: config.note || '',
      showLabels: config.showLabels || 'hover',
      legendTop: config.legendTop !== undefined
        ? Math.min(config.legendTop, items.length)
        : items.length,
      activeKeys: activeKeys,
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
    STOPS: STOPS,
    colorAt: colorAt,
    formatRaw: formatRaw,
    tickText: tickText,
  };
});
