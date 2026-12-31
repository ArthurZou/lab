(function(root){
  'use strict';

  var CUBE_L = 4, HALF = CUBE_L / 2;
  var CAM_HOME = [-2.5, 4.6, -9.2];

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
    sp.userData = {worldW: worldH * w / h, worldH: worldH};
    return sp;
  }

  function contrastTextColor(colorStr){
    var m = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(colorStr || '');
    if (!m) return '#f4f7fb';
    var brightness = (299 * Number(m[1]) + 587 * Number(m[2]) + 114 * Number(m[3])) / 1000;
    return brightness > 150 ? '#0d1017' : '#f4f7fb';
  }

  function makeBallLabelTexture(name, colorStr){
    var size = 256;
    var cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    var ctx = cv.getContext('2d');
    var textColor = contrastTextColor(colorStr);
    var maxW = size * 0.79;
    var safeR = size * 0.92 / 2;
    var fontStack = '"PingFang SC","Microsoft YaHei",sans-serif';
    var words = String(name).trim().split(/\s+/).filter(Boolean);
    if (!words.length) words = [''];

    function setFont(px){ ctx.font = '700 ' + px + 'px ' + fontStack; }

    function wrapAt(wordsIn, px, allowBreak){
      setFont(px);
      var lines = [], line = '', overflow = false;
      function breakLong(token){
        var chunks = [], chunk = '';
        for (var i = 0; i < token.length; i++){
          var next = chunk + token[i];
          if (chunk && ctx.measureText(next).width > maxW){ chunks.push(chunk); chunk = token[i]; }
          else chunk = next;
        }
        if (chunk) chunks.push(chunk);
        return chunks;
      }
      wordsIn.forEach(function(word){
        if (overflow) return;
        if (ctx.measureText(word).width > maxW && !allowBreak){ overflow = true; return; }
        var candidate = line ? line + ' ' + word : word;
        if (ctx.measureText(candidate).width <= maxW){ line = candidate; return; }
        if (line){ lines.push(line); line = ''; }
        if (ctx.measureText(word).width > maxW){
          var chunks = breakLong(word);
          for (var i = 0; i < chunks.length - 1; i++) lines.push(chunks[i]);
          line = chunks[chunks.length - 1] || '';
        } else {
          line = word;
        }
      });
      if (overflow) return null;
      if (line) lines.push(line);
      return lines;
    }

    function lineWidths(lines, px){
      setFont(px);
      return lines.map(function(l){ return ctx.measureText(l).width; });
    }

    var fontSizes = [60, 52, 46, 40, 36, 32, 28, 24, 20];
    var chosen = null;
    for (var fi = 0; fi < fontSizes.length && !chosen; fi++){
      var px = fontSizes[fi];
      var lines = wrapAt(words, px, false);
      if (!lines || lines.length > 3) continue;
      var widths = lineWidths(lines, px);
      var blockW = Math.max.apply(null, widths);
      var blockH = lines.length * px * 1.15;
      if (blockW <= maxW && Math.sqrt(Math.pow(blockW / 2, 2) + Math.pow(blockH / 2, 2)) <= safeR){
        chosen = { px: px, lines: lines };
      }
    }
    if (!chosen){
      var minPx = 20;
      var lines2 = wrapAt(words, minPx, true);
      if (lines2.length > 3){
        lines2 = lines2.slice(0, 3);
        var last = lines2[2];
        while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
        lines2[2] = last + '…';
      }
      chosen = { px: minPx, lines: lines2 };
    }

    var fontPx = chosen.px;
    var lineH = fontPx * 1.15;
    var blockH = chosen.lines.length * lineH;
    setFont(fontPx);
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    chosen.lines.forEach(function(line, li){
      var y = size / 2 - blockH / 2 + lineH * (li + 0.5);
      ctx.fillText(line, size / 2, y);
    });

    var tex = new THREE.CanvasTexture(cv);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return { texture: tex, textColor: textColor };
  }

  function makeBallLabel(name, colorStr){
    var built = makeBallLabelTexture(name, colorStr);
    var mat = new THREE.SpriteMaterial({
      map: built.texture, transparent: true, depthTest: true, depthWrite: false,
    });
    var sp = new THREE.Sprite(mat);
    sp.renderOrder = 2;
    sp.userData = { textColor: built.textColor };
    return sp;
  }

  function updateBallLabelTexture(sp, name, colorStr){
    var next = contrastTextColor(colorStr);
    if (sp.userData.textColor === next) return;
    var built = makeBallLabelTexture(name, colorStr);
    if (sp.material.map) sp.material.map.dispose();
    sp.material.map = built.texture;
    sp.material.needsUpdate = true;
    sp.userData.textColor = built.textColor;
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
    start(model, config);
  }

  function start(model, config){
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

    var filterBox = makeEl('div', 'filters', hud);
    makeEl('span', 'filters-label', filterBox).textContent = '维度';
    var filterBtns = {};
    model.axes.forEach(function(axis){
      var btn = makeEl('button', 'filter-chip', filterBox);
      btn.type = 'button';
      btn.style.setProperty('--chip-color', axis.color);
      makeEl('span', 'chip-dot', btn);
      makeEl('span', 'chip-label', btn).textContent = axis.label;
      btn.addEventListener('click', function(){ toggleAxis(axis.key); });
      filterBtns[axis.key] = btn;
    });
    syncFilterButtons();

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

    /* ===== 图例 ===== */
    var legend = makeEl('div', 'legend', document.body);
    var rowsBox = makeEl('div', 'legend-rows', legend);
    var rowEls = [];
    var scaleBox = makeEl('div', 'scale', legend);
    var scaleBar = makeEl('div', 'scale-bar', scaleBox);
    scaleBar.style.background = 'linear-gradient(90deg,' + root.CubeCore.STOPS.map(function(c){
      return 'rgb(' + c.join(',') + ')';
    }).join(',') + ')';
    var scaleNum = makeEl('div', 'scale-num', scaleBox);
    makeEl('div', 'scale-cap', scaleBox).textContent = '综合分 · 球体颜色与大小';

    function renderLegend(){
      rowsBox.innerHTML = '';
      rowEls = new Array(model.items.length);
      var ranked = model.items.map(function(it, i){ return { item: it, index: i }; });
      ranked.sort(function(a, b){ return a.item.rank - b.item.rank; });
      var topRows = ranked.slice(0, Math.min(model.legendTop, ranked.length));
      topRows.forEach(function(entry){
        var row = makeEl('div', 'row', rowsBox);
        row.dataset.index = String(entry.index);
        makeEl('span', 'nm', row).textContent = entry.item.rank + '. ' + entry.item.name;
        makeEl('span', 'rk', row).textContent = entry.item.composite.toFixed(1);
        rowEls[entry.index] = row;
        row.addEventListener('pointerenter', function(e){
          if (e.pointerType === 'touch') return;
          legendHover = entry.index;
          refreshHighlight();
        });
        row.addEventListener('pointerleave', function(){
          if (legendHover === entry.index){ legendHover = -1; refreshHighlight(); }
        });
        row.addEventListener('click', function(){
          if (focusIndex === entry.index) exitFocus(); else enterFocus(entry.index);
        });
      });
      scaleNum.innerHTML = '';
      makeEl('span', null, scaleNum).textContent = model.compositeRange.min.toFixed(1);
      makeEl('span', null, scaleNum).textContent = model.compositeRange.max.toFixed(1);
      legendHover = -1;
      refreshHighlight();
    }
    renderLegend();

    var legendToggle = makeEl('button', 'legend-toggle', legend);
    var narrowQuery = root.matchMedia('(max-width: 720px)');
    var collapsed = narrowQuery.matches;
    if (collapsed) legend.classList.add('collapsed');
    function syncToggleText(){ legendToggle.textContent = collapsed ? '展开全部' : '收起'; }
    syncToggleText();
    function onNarrowChange(e){
      collapsed = e.matches;
      legend.classList.toggle('collapsed', collapsed);
      syncToggleText();
    }
    if (narrowQuery.addEventListener) narrowQuery.addEventListener('change', onNarrowChange);
    else if (narrowQuery.addListener) narrowQuery.addListener(onNarrowChange);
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

    /* 刻度：u 0 在原点角 (-HALF, -HALF, HALF)（各轴最小值），u 1 在棱的另一端（最大值）
       三条棱从原点角沿 +X / +Y / −Z 射出
       朝向/偏移/字号高度按默认视角（CAM_HOME）调校，保证刻度数字与轴标签互不重叠
       每个轴的刻度线与标签放在同一 Group，筛选时整组显示/隐藏 */
    var TICK_OFFSET = [0.42, 0.30, 0.36];
    var axisGroups = [];
    function axisTickEdge(ai, u){
      if (ai === 0) return { p: new THREE.Vector3(-HALF + u * CUBE_L, -HALF, HALF), dir: new THREE.Vector3(0, -1, 0) };
      if (ai === 1) return { p: new THREE.Vector3(-HALF, -HALF + u * CUBE_L, HALF), dir: new THREE.Vector3(-1, 0.08, 0).normalize() };
      return { p: new THREE.Vector3(-HALF, -HALF, HALF - u * CUBE_L), dir: new THREE.Vector3(-1, -1, 0).normalize() };
    }
    model.axes.forEach(function(axis, ai){
      var group = new THREE.Group();
      scene.add(group);
      axisGroups.push(group);
      var tickMarkPos = [];
      axis.ticks.forEach(function(tk){
        var e = axisTickEdge(ai, tk.u);
        var q = e.p.clone().addScaledVector(e.dir, 0.14);
        tickMarkPos.push(e.p.x, e.p.y, e.p.z, q.x, q.y, q.z);
        var sp = makeTextSprite(tk.text, {color: '#8b97aa', bold: false, height: 0.23, fontPx: 40});
        sp.position.copy(e.p).addScaledVector(e.dir, TICK_OFFSET[ai]);
        group.add(sp);
      });
      var tickGeo = new THREE.BufferGeometry();
      tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickMarkPos, 3));
      group.add(new THREE.LineSegments(tickGeo, new THREE.LineBasicMaterial({color: 0x4a5870})));
    });

    /* 轴标签：贴近各自带刻度的棱，顺序与坐标映射一致（axes[0]→X、[1]→Y、[2]→Z）
       X 在前底刻度棱下方居中；Y 在左前竖刻度棱顶端上方；Z 在左下刻度棱中段上方外侧 */
    var axisLabelPos = [
      new THREE.Vector3(0, -3.25, HALF),
      new THREE.Vector3(-2.4, 2.7, HALF),
      new THREE.Vector3(-3.2, -1.8, -0.3),
    ];
    var axisLabelGroups = [];
    model.axes.forEach(function(axis, ai){
      var main = makeTextSprite(axis.label, {color: axis.color, bold: true, height: 0.5, fontPx: 64});
      main.position.copy(axisLabelPos[ai]).add(new THREE.Vector3(0, 0.24, 0));
      axisGroups[ai].add(main);
      var sub = makeTextSprite(axis.subText, {color: '#9aa6b8', bold: false, height: 0.24, fontPx: 36});
      sub.position.copy(axisLabelPos[ai]).add(new THREE.Vector3(0, -0.2, 0));
      axisGroups[ai].add(sub);
      axisLabelGroups.push({main: main, sub: sub, anchor: axisLabelPos[ai], group: axisGroups[ai]});
    });

    /* 轴标签适配视口：窄屏时把超出左右/上下边缘的标签整体平移回视口内（保持贴着刻度棱的相对关系） */
    function fitAxisLabels(){
      camera.updateMatrixWorld();
      var fwdFit = new THREE.Vector3();
      camera.getWorldDirection(fwdFit);
      var rightFit = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      var upFit = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      var tanHalfFit = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      var v = new THREE.Vector3();
      function boxOf(sp){
        v.copy(sp.position).project(camera);
        var sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight;
        var depth = v.copy(sp.position).sub(camera.position).dot(fwdFit);
        var pxPerWorld = innerHeight / (2 * depth * tanHalfFit);
        var hw = sp.userData.worldW * pxPerWorld / 2, hh = sp.userData.worldH * pxPerWorld / 2;
        return [sx - hw, sy - hh, sx + hw, sy + hh];
      }
      axisLabelGroups.forEach(function(g){
        if (!g.group.visible) return;
        g.main.position.copy(g.anchor).add(new THREE.Vector3(0, 0.24, 0));
        g.sub.position.copy(g.anchor).add(new THREE.Vector3(0, -0.2, 0));
        var b1 = boxOf(g.main), b2 = boxOf(g.sub);
        var minX = Math.min(b1[0], b2[0]), maxX = Math.max(b1[2], b2[2]);
        var minY = Math.min(b1[1], b2[1]), maxY = Math.max(b1[3], b2[3]);
        var pad = 8, dx = 0, dy = 0;
        if (minX < pad) dx = pad - minX;
        else if (maxX > innerWidth - pad) dx = innerWidth - pad - maxX;
        if (minY < pad) dy = pad - minY;
        else if (maxY > innerHeight - pad) dy = innerHeight - pad - maxY;
        if (!dx && !dy) return;
        var depth = v.copy(g.anchor).sub(camera.position).dot(fwdFit);
        var pxPerWorld = innerHeight / (2 * depth * tanHalfFit);
        var off = new THREE.Vector3()
          .addScaledVector(rightFit, dx / pxPerWorld)
          .addScaledVector(upFit, -dy / pxPerWorld);
        g.main.position.add(off);
        g.sub.position.add(off);
      });
    }
    fitAxisLabels();

    /* 原点：三条带刻度棱的交汇角 (-HALF, -HALF, HALF)，即三轴最小值角
       白色小圆点 + 右上方「原点」文字，避开该角附近的刻度数字 */
    var originPos = new THREE.Vector3(-HALF, -HALF, HALF);
    var originDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 16, 16),
      new THREE.MeshBasicMaterial({color: 0xe8edf5})
    );
    originDot.position.copy(originPos);
    scene.add(originDot);
    var originSp = makeTextSprite('原点', {color: '#e8edf5', bold: true, height: 0.26, fontPx: 40});
    originSp.position.copy(originPos).add(new THREE.Vector3(0.7, 0.3, 0));
    scene.add(originSp);

    /* 数据点：共享单位球 + 光晕 + 球内名称精灵 */
    var haloTexture = makeHaloTexture();
    var sphereGeo = new THREE.SphereGeometry(1, 24, 24);
    var meshes = [], halos = [], nameSprites = [];
    model.items.forEach(function(it, i){
      var color = new THREE.Color(it.color);
      var mesh = new THREE.Mesh(
        sphereGeo,
        new THREE.MeshBasicMaterial({color: color, transparent: true, opacity: 0.92})
      );
      mesh.position.set(it.pos[0], it.pos[1], it.pos[2]);
      mesh.scale.setScalar(it.radius);
      mesh.userData = { index: i };
      scene.add(mesh);
      meshes.push(mesh);

      var halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: haloTexture, color: color.clone(), transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55,
      }));
      halo.position.copy(mesh.position);
      halo.scale.setScalar(it.radius * 5);
      scene.add(halo);
      halos.push(halo);

      var nameSp = makeBallLabel(it.name, it.color);
      nameSp.visible = model.showLabels === 'all';
      scene.add(nameSp);
      nameSprites.push(nameSp);
    });

    var displayState = model.items.map(function(it){
      return {
        pos: new THREE.Vector3(it.pos[0], it.pos[1], it.pos[2]),
        radius: it.radius,
        color: new THREE.Color(it.color),
      };
    });

    /* ===== 维度筛选与模型切换 ===== */
    var transition = null;

    function syncFilterButtons(){
      model.axes.forEach(function(axis){
        var btn = filterBtns[axis.key];
        var on = axis.active;
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.disabled = on && model.activeKeys.length === 1;
        btn.title = btn.disabled ? '至少保留一个维度' : '';
      });
    }

    function toggleAxis(key){
      var cur = model.activeKeys.slice();
      var idx = cur.indexOf(key);
      if (idx !== -1){
        if (cur.length === 1) return;
        cur.splice(idx, 1);
      } else {
        cur.push(key);
      }
      var canonical = model.axes.map(function(a){ return a.key; })
        .filter(function(k){ return cur.indexOf(k) !== -1; });
      applyModel(root.CubeCore.buildModel(config, { activeKeys: canonical }));
    }

    function applyModel(nextModel){
      var entries = displayState.map(function(disp, i){
        var it = nextModel.items[i];
        return {
          fromPos: disp.pos.clone(),
          toPos: new THREE.Vector3(it.pos[0], it.pos[1], it.pos[2]),
          fromRadius: disp.radius,
          toRadius: it.radius,
          fromColor: disp.color.clone(),
          toColor: new THREE.Color(it.color),
        };
      });
      model = nextModel;
      axisGroups.forEach(function(g, ai){ g.visible = nextModel.axes[ai].active; });
      fitAxisLabels();
      syncFilterButtons();
      renderLegend();
      tipIndex = -1;
      if (reducedMotion){
        transition = null;
        entries.forEach(function(en, i){
          displayState[i].pos.copy(en.toPos);
          displayState[i].radius = en.toRadius;
          displayState[i].color.copy(en.toColor);
        });
      } else {
        transition = { start: performance.now(), dur: 350, entries: entries };
      }
      nameSprites.forEach(function(sp, i){
        updateBallLabelTexture(sp, nextModel.items[i].name, nextModel.items[i].color);
      });
      if (focusIndex !== -1){
        var fp = nextModel.items[focusIndex].pos;
        tweenTarget(fp[0], fp[1], fp[2]);
      }
    }

    function stepTransition(now){
      if (!transition) return;
      var t = Math.min(1, (now - transition.start) / transition.dur);
      var e = 1 - Math.pow(1 - t, 3);
      transition.entries.forEach(function(en, i){
        var d = displayState[i];
        d.pos.lerpVectors(en.fromPos, en.toPos, e);
        d.radius = en.fromRadius + (en.toRadius - en.fromRadius) * e;
        d.color.copy(en.fromColor).lerp(en.toColor, e);
      });
      if (t >= 1) transition = null;
    }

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

    /* ===== 悬停联动与 tooltip ===== */
    function setTip(item){
      tip.innerHTML = '';
      var b = document.createElement('b');
      b.textContent = item.name;
      tip.appendChild(b);
      tip.appendChild(document.createElement('br'));
      tip.appendChild(document.createTextNode('综合 ' + item.composite.toFixed(1) + ' · 第 ' + item.rank + ' 名'));
      model.axes.forEach(function(a){
        if (!a.active) return;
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

    var _camDir = new THREE.Vector3();
    function applyStates(now){
      var hv = hoveredIndex();
      camera.getWorldDirection(_camDir);
      for (var i = 0; i < meshes.length; i++){
        var mesh = meshes[i], halo = halos[i], nameSp = nameSprites[i];
        var disp = displayState[i];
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
        var curRadius = disp.radius * scale * k;
        mesh.position.copy(disp.pos);
        mesh.material.color.copy(disp.color);
        mesh.material.opacity = opacity;
        mesh.scale.setScalar(curRadius);
        halo.position.copy(disp.pos);
        halo.material.color.copy(disp.color);
        halo.scale.setScalar(curRadius * 5);
        halo.material.opacity = 0.55 * (opacity / 0.92);
        halo.visible = k > 0;
        var showName = model.showLabels === 'all'
          || (model.showLabels === 'hover' && (i === hv || i === focusIndex));
        nameSp.visible = showName && k > 0.5;
        nameSp.material.opacity = opacity < 0.5 ? opacity : 1;
        var labelSize = curRadius * 2;
        nameSp.scale.set(labelSize, labelSize, 1);
        nameSp.position.copy(disp.pos).addScaledVector(_camDir, -curRadius * 1.02);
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

    /* ===== 工具栏与自转 ===== */
    var userPaused = reducedMotion;
    var resumeTimer = null;
    controls.autoRotate = !userPaused;
    function syncAutoButton(){ btnAuto.textContent = userPaused ? '开启自转' : '暂停自转'; }
    syncAutoButton();
    btnReset.textContent = '复位视角';
    btnAuto.onclick = function(){
      userPaused = !userPaused;
      clearTimeout(resumeTimer);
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
      resumeTimer = setTimeout(function(){ if (!userPaused) controls.autoRotate = true; }, 2500);
    });
    btnReset.onclick = function(){
      targetTween = null;
      focusIndex = -1;
      camera.position.set(CAM_HOME[0], CAM_HOME[1], CAM_HOME[2]);
      controls.target.set(0, 0, 0);
      controls.update();
      fitAxisLabels();
      refreshHighlight();
    };

    /* ===== 自适应 ===== */
    addEventListener('resize', function(){
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
      fitAxisLabels();
    });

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

    /* ===== 渲染循环 ===== */
    (function animate(now){
      requestAnimationFrame(animate);
      if (targetTween){
        var t = Math.min(1, (now - targetTween.start) / targetTween.dur);
        var e = 1 - Math.pow(1 - t, 3);
        controls.target.lerpVectors(targetTween.from, targetTween.to, e);
        if (t >= 1) targetTween = null;
      }
      controls.update();
      stepTransition(now);
      applyStates(now);
      renderer.render(scene, camera);
      updateTip();
    })(performance.now());
  }

  root.Cube3D = { mount: mount };
})(typeof self !== 'undefined' ? self : this);
