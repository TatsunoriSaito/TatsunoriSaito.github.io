/* Tatsunori Saito — opening film “FROM SIGNAL TO INTELLIGENCE”
 * (vanilla JS + WebGL / GLSL, no dependencies)
 *
 *   ACQUIRE      走査線が空間をなぞり、ノイズを含んだ観測点が一本の波形へ整う
 *   RECONSTRUCT  その波形は放射状の波の「断面」。奥行きへ展開して立体の点群になる
 *   IDENTIFY     点群が中心へ収束し、そこから「TS.」が現れる
 *   REVEAL       ロゴがヘッダーの定位置へ移動し、Hero の要素が順に立ち上がる
 *
 * 自己完結したコンポーネント。<head> で同期的に読み込むと、初回描画の前に
 * オーバーレイを用意するのでメインページが一瞬見えることがない。
 * メインページ側の読み込み・初期化はオーバーレイの下でそのまま進む。
 *
 *   再生条件   同一セッションで未再生（sessionStorage）かつ
 *              prefers-reduced-motion が無効のとき
 *   開発時     localhost / file:// では毎回再生（prefers-reduced-motion も無視）
 *   URL 指定   ?opening=play で強制再生、?opening=off で無効化
 *   コンソール OpeningAnimation.play() / OpeningAnimation.skip()
 *
 * ページ側との連携（Hero の背景 assets/js/hero.js が使う）:
 *   OpeningAnimation.active / .revealed    再生中か、REVEAL に入ったか
 *   window のイベント  opening:start, opening:reveal, opening:end
 *
 * 見た目とタイミングの調整は、すぐ下の CONFIG だけを編集すればよい。
 */
(function (window, document) {
  'use strict';

  /* ======================================================================
     設定値（時間の単位はすべて秒。[a, b] は開始と終了の時刻）
     ====================================================================== */
  var CONFIG = {
    storageKey: 'ts:opening-played', // sessionStorage のキー
    queryParam: 'opening',           // ?opening=play | off
    devAlwaysPlay: true,             // 開発環境では毎回再生する
    duration: 3.2,                   // 全体の長さ（この時点でオーバーレイを破棄）
    skipFade: 0.45,                  // クリック・キー・スクロールでスキップしたときのフェード

    colors: {
      background: '#050506',         // メインページの --bg と同じ値にしておく
      primary: '#F5F5F5',
      secondary: '#808080'
    },

    // 描画負荷。画面幅で desktop / mobile を選び、処理落ちを検出したら low に落とす
    quality: {
      desktop: { particles: 9000, maxPixelRatio: 2 },
      mobile: { particles: 4200, maxPixelRatio: 1.5 },
      low: { particles: 2600, maxPixelRatio: 1 },
      mobileBreakpoint: 768,
      slowFrameMs: 26                // 序盤の平均フレーム時間がこれを超えたら low へ
    },

    // 構図：点群の半径（画面に対する割合）と遠近感
    stage: {
      radiusX: 0.40,                 // 画面幅に対する割合
      radiusY: 0.34,                 // 画面高さに対する割合（小さい方を採用）
      perspective: 0.4,              // 遠近の強さ
      pointSize: [1.0, 2.0]          // 粒子の直径（px）
    },

    // Phase 1 — ACQUIRE
    acquire: {
      scan: [0.0, 0.72],             // 走査線が左から右へ横切る
      scanAlpha: 0.5,
      denoise: [0.5, 0.95],          // 観測点のばらつきが波形へ収束する
      noise: 0.26,                   // ばらつきの大きさ
      lineZoom: 1.35,                // 波形の段階での拡大率
      lineWidth: 0.75,               // 走査線・波紋の線幅（px）
      // 波紋  at: 発生時刻 / life: 寿命 / alpha: 最大不透明度 / reach: 到達半径（画面中心〜角を 1）
      rings: [
        { at: 0.00, life: 1.3, alpha: 0.28, reach: 0.85 },
        { at: 0.20, life: 1.3, alpha: 0.20, reach: 0.85 },
        { at: 0.40, life: 1.3, alpha: 0.13, reach: 0.85 },
        { at: 2.34, life: 0.86, alpha: 0.16, reach: 1.25 } // REVEAL でページへ広がる波
      ]
    },

    // Phase 2 — RECONSTRUCT
    reconstruct: {
      unfold: [0.55, 1.42],          // 波形 → 立体の点群（奥行きへの展開）
      tilt: [0.6, 1.6],              // 視点が上へ回り込む
      tiltAngle: 30,                 // その角度（度）。小さいほど横から、90 で真上から
      yawStart: 0.55,
      yawSpeed: 0.42,                // ゆっくりした水平回転（rad/s）
      amplitude: [0.30, 0.24],       // 波の高さ（波形のとき, 点群のとき）
      waveNumber: 15.7,              // 半径あたりの波の数（2π で 1 波長）
      waveSpeed: 5.0,                // 波が外へ伝わる速さ
      damping: 1.7,                  // 外周に向かう減衰
      flow: 0.012                    // フローフィールドによる揺らぎ
    },

    // Phase 3 — IDENTIFY
    identify: {
      converge: [1.45, 2.18],        // 点群が中心へ収束して消える
      swirl: 2.3,                    // 収束中の回転量（rad）
      inflow: 0.025,                 // 収束中のフローフィールドの強さ
      mark: 'TS.',
      name: 'TATSUNORI SAITO',
      markIn: [1.8, 2.36],           // マスクの下からせり上がる
      nameIn: [1.98, 2.44],          // 透明度と字間の変化
      nameOut: [2.4, 2.66],
      nameTracking: [0.95, 0.6, 0.72], // 字間（em）：出現前, 定位置, 退場後
      markSize: 'clamp(4.5rem, 13vw, 10rem)',
      nameSize: 'clamp(0.625rem, 0.95vw, 0.75rem)',
      fontFamily: '"Inter", "Helvetica Neue", Helvetica, Arial, sans-serif'
    },

    // 画面隅のキャプション（マスク付きのスライドで切り替わる）
    captions: {
      tagline: { text: 'From signal to intelligence', at: [0.15, 2.3] },
      phases: [
        { text: '01 — Acquire', at: [0.1, 0.52] },
        { text: '02 — Reconstruct', at: [0.7, 1.4] },
        { text: '03 — Identify', at: [1.58, 2.36] }
      ]
    },

    // Phase 4 — REVEAL
    reveal: {
      start: 2.4,
      background: [2.4, 2.85],       // オーバーレイの背景が消える（ページと同色なので継ぎ目は出ない）
      pulse: [2.34, 3.2],            // 収束した点群が波面としてページ全体へ広がる
      pulseAlpha: 0.5,
      flight: [2.42, 3.14],          // ロゴがヘッダーの定位置へ移動する
      flightTarget: '.site-header .brand-mark',
      unlock: 2.6,                   // スクロールと操作を解放する時刻
      itemDuration: 0.7,             // Hero の各要素が立ち上がる時間
      // at: REVEAL 開始からの遅れ / each: 複数要素のときの時間差
      // kind: rise（下から）, drop（上から）, mask（マスク）, fade
      sequence: [
        { sel: '.hero .eyebrow', at: 0.10, kind: 'rise' },
        { sel: '.hero h1', at: 0.16, kind: 'mask' },
        { sel: '.hero .hero-portrait', at: 0.22, kind: 'rise' },
        { sel: '.hero .lead', at: 0.28, kind: 'rise' },
        { sel: '.site-nav li, .nav-toggle', at: 0.30, each: 0.045, kind: 'drop' },
        { sel: '.hero .tag-list li', at: 0.38, each: 0.04, kind: 'rise' },
        { sel: '.hero .hero-actions', at: 0.48, kind: 'rise' },
        { sel: '.hero .social-links li', at: 0.54, each: 0.035, kind: 'rise' },
        { sel: '.site-header .brand-name', at: 0.60, kind: 'fade' }
      ]
    }
  };

  /* ======================================================================
     再生判定
     ====================================================================== */
  var root = document.documentElement;

  function isDevHost() {
    var host = window.location.hostname;
    return window.location.protocol === 'file:' ||
      host === 'localhost' || host === '127.0.0.1' || host === '[::1]' ||
      /\.local$/.test(host) || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host);
  }

  function queryFlag() {
    var m = new RegExp('[?&]' + CONFIG.queryParam + '=([^&#]*)').exec(window.location.search);
    return m ? m[1].toLowerCase() : null;
  }

  function prefersReducedMotion() {
    return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function hasPlayed() {
    try { return window.sessionStorage.getItem(CONFIG.storageKey) === '1'; }
    catch (e) { return false; }
  }

  function markPlayed() {
    try { window.sessionStorage.setItem(CONFIG.storageKey, '1'); }
    catch (e) { /* ストレージが使えない環境では記録しない */ }
  }

  function shouldAutoPlay() {
    var flag = queryFlag();
    var reduced = prefersReducedMotion();
    if (flag === 'off' || flag === '0' || flag === 'false') return false;
    // 明示的な指定と開発環境は prefers-reduced-motion よりも優先する（確認用）
    if (flag === 'play' || flag === '1' || flag === 'true') return true;
    if (isDevHost() && CONFIG.devAlwaysPlay) {
      if (reduced && window.console) {
        console.info('[opening] この端末は prefers-reduced-motion が有効です。' +
          '開発環境なので再生しますが、本番では再生されません。');
      }
      return true;
    }
    if (reduced) return false;
    return !hasPlayed();
  }

  /* ======================================================================
     イージングとユーティリティ
     ====================================================================== */
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function span(t, a, b) { return clamp01((t - a) / (b - a)); }
  function smoothstep(a, b, v) { var k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); }

  // CSS の cubic-bezier() と同じ曲線を返す
  function bezier(x1, y1, x2, y2) {
    function calc(t, a1, a2) { return (((1 - 3 * a2 + 3 * a1) * t + (3 * a2 - 6 * a1)) * t + 3 * a1) * t; }
    function slope(t, a1, a2) { return 3 * (1 - 3 * a2 + 3 * a1) * t * t + 2 * (3 * a2 - 6 * a1) * t + 3 * a1; }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var t = x;
      for (var i = 0; i < 8; i++) {
        var s = slope(t, x1, x2);
        if (Math.abs(s) < 1e-6) break;
        t = clamp01(t - (calc(t, x1, x2) - x) / s);
      }
      return calc(t, y1, y2);
    };
  }

  var EASE = {
    inOut: bezier(0.65, 0, 0.2, 1),      // 加速して滑らかに止まる（展開・視点移動）
    out: bezier(0.16, 1, 0.3, 1),        // 素早く出て長く減速する（文字の出現）
    into: bezier(0.55, 0, 0.9, 0.45),    // ゆっくり動き出して加速する（退場）
    gather: bezier(0.6, 0, 0.75, 0.6),   // 中心へ引き込まれる（収束）
    flight: bezier(0.7, 0, 0.18, 1)      // ロゴの移動
  };
  var CSS_EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  // 再現性のある疑似乱数（毎回同じ構図になる）
  function createRandom(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ======================================================================
     シェーダ
     ====================================================================== */
  var MAX_RINGS = 6;

  // 粒子：位置のモーフィング・回転・遠近・明るさをすべて GPU 側で計算する
  var POINT_VERT = [
    'precision highp float;',
    'attribute vec2 aDisc;',   // 単位円内の位置 (x, z)。葉序（黄金角）配列
    'attribute vec2 aSeed;',   // 粒子ごとの乱数 ×2
    'uniform float uTime, uScanX, uDenoise, uNoise, uUnfold, uAmp, uTilt, uYaw;',
    'uniform float uConverge, uSwirl, uFlow, uInflow, uRelease, uReleaseAlpha;',
    'uniform float uZoom, uPerspective, uPixelRatio, uWaveK, uWaveSpeed, uDamping;',
    'uniform vec2 uScale, uSize;',
    'varying float vAlpha;',
    'varying float vSize;',
    'void main() {',
    '  float r0 = length(aDisc);',

    // RECONSTRUCT：手前の粒子から順に奥行きへ展開する
    '  float u = clamp(uUnfold * 1.4 - abs(aDisc.y) * 0.4, 0.0, 1.0);',
    '  u = u * u * (3.0 - 2.0 * u);',
    '  vec3 p = vec3(aDisc.x, 0.0, aDisc.y * u);',
    '  float r = length(p.xz);',

    // IDENTIFY：外周から順に中心へ引き込まれる
    '  float c = clamp(uConverge * 1.31 - (1.0 - r0) * 0.25 - aSeed.x * 0.06, 0.0, 1.0);',
    '  c = c * c * (3.0 - 2.0 * c);',

    // 減衰しながら外へ伝わる放射状の波。展開前はその断面＝一本の波形になる
    '  float rs = sqrt(r * r + 0.012);', // 中心で波形が折れないよう、半径をわずかに丸める
    '  p.y = uAmp * cos(uWaveK * rs - uWaveSpeed * uTime) * exp(-uDamping * r * r) * (1.0 - c);',

    // ACQUIRE：走査線が通過した粒子から現れる。直後はばらつき、やがて波形に整う
    '  float d = uScanX - aDisc.x;',
    '  float acquired = smoothstep(0.0, 0.02, d);',
    '  float fresh = exp(-max(d, 0.0) * 1.8) * (1.0 - uDenoise);',
    '  p.y += (aSeed.x + aSeed.y - 1.0) * uNoise * fresh;',

    // 収束時の渦と、REVEAL で波面として広がるときの拡大
    '  float k = (1.0 - c) + uRelease * 2.6;',
    '  float ang = c * c * uSwirl + uRelease * 0.35;',
    '  float ca = cos(ang), sa = sin(ang);',
    '  p.xz = vec2(ca * p.x - sa * p.z, sa * p.x + ca * p.z) * k;',

    // フローフィールド：位置と時刻だけで決まるので、近くの粒子は揃って流れる
    '  vec3 flow = vec3(',
    '    sin(p.z * 4.0 + uTime * 1.1),',
    '    cos(p.x * 3.3 - uTime * 0.9) * sin(p.z * 2.1 + uTime * 0.6),',
    '    sin(p.x * 3.7 + p.z * 2.9 + uTime));',
    '  p += flow * (uFlow * u + uInflow * sin(3.14159 * c)) * (1.0 - step(0.0001, uRelease));',

    // 視点：水平回転 → 見下ろし
    '  float cy = cos(uYaw), sy = sin(uYaw);',
    '  p.xz = vec2(cy * p.x - sy * p.z, sy * p.x + cy * p.z);',
    '  float ct = cos(uTilt), st = sin(uTilt);',
    '  vec3 q = vec3(p.x, ct * p.y + st * p.z, ct * p.z - st * p.y);',
    '  float w = 1.0 + q.z * uPerspective;',
    '  gl_Position = vec4(q.xy * uScale * uZoom / w, 0.0, 1.0);',

    // 奥行きに応じた大きさ。1px 未満は大きさを保ったまま薄くする
    '  float size = mix(uSize.x, uSize.y, aSeed.y) * uPixelRatio / w;',
    '  float thin = min(1.0, size * size);',
    '  size = max(size, 1.0);',
    '  vSize = size;',
    '  gl_PointSize = size + 1.0;',

    // 明るさ：手前ほど明るく、ごく弱く明滅する
    '  float depthFade = mix(1.0, 0.22, smoothstep(-0.9, 0.9, q.z));',
    '  float flicker = 0.84 + 0.16 * sin(uTime * (2.0 + aSeed.x * 3.0) + aSeed.y * 6.2832);',
    '  float a = mix(0.35, 1.0, aSeed.y) * flicker * depthFade * thin;',
    '  a *= acquired * (1.0 + 1.2 * exp(-max(d, 0.0) * 9.0) * (1.0 - uDenoise));',
    '  a *= 1.0 - smoothstep(0.5, 1.0, c);',
    // REVEAL：波の山だけが明るい同心円状の帯として広がる
    '  float crest = pow(0.5 + 0.5 * cos(10.0 * r0 - uRelease * 9.0), 3.0);',
    '  a += uReleaseAlpha * (0.2 + 0.8 * crest) * mix(0.3, 1.0, aSeed.y) * thin;',
    '  vAlpha = min(a, 1.0);',
    '}'
  ].join('\n');

  var POINT_FRAG = [
    'precision mediump float;',
    'uniform vec3 uColor;',
    'varying float vAlpha;',
    'varying float vSize;',
    'void main() {',
    '  float d = length(gl_PointCoord - 0.5) * (vSize + 1.0);',
    '  float a = vAlpha * (1.0 - smoothstep(vSize * 0.5 - 0.5, vSize * 0.5 + 0.5, d));',
    '  gl_FragColor = vec4(uColor * a, a);', // premultiplied alpha
    '}'
  ].join('\n');

  // 極細の線（同心円の波紋と走査線）を距離関数で描く
  var LINE_VERT = [
    'attribute vec2 aPos;',
    'void main() { gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');

  var LINE_FRAG = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 uResolution;',
    'uniform vec2 uRings[' + MAX_RINGS + '];', // (半径 px, 不透明度)
    'uniform float uScanPx, uScanAlpha, uHalfWidth;',
    'uniform vec3 uColor;',
    'void main() {',
    '  vec2 p = gl_FragCoord.xy - uResolution * 0.5;',
    '  float dist = length(p);',
    '  float a = 0.0;',
    '  for (int i = 0; i < ' + MAX_RINGS + '; i++) {',
    '    a += uRings[i].y * (1.0 - smoothstep(uHalfWidth - 0.5, uHalfWidth + 0.5, abs(dist - uRings[i].x)));',
    '  }',
    // 走査線は上下の端に向かって消える
    '  float ends = 1.0 - smoothstep(0.16, 0.36, abs(gl_FragCoord.y / uResolution.y - 0.5));',
    '  a += uScanAlpha * ends * (1.0 - smoothstep(uHalfWidth - 0.5, uHalfWidth + 0.5, abs(gl_FragCoord.x - uScanPx)));',
    '  a = min(a, 1.0);',
    '  gl_FragColor = vec4(uColor * a, a);',
    '}'
  ].join('\n');

  /* ======================================================================
     WebGL レンダラ
     ====================================================================== */
  function createRenderer(canvas, particleCount) {
    var options = {
      alpha: true, premultipliedAlpha: true, antialias: false,
      depth: false, stencil: false, preserveDrawingBuffer: false
    };
    var gl = null;
    try {
      gl = canvas.getContext('webgl', options) || canvas.getContext('experimental-webgl', options);
    } catch (e) { gl = null; }
    if (!gl) return null;

    var resources = { shaders: [], programs: [], buffers: [] };
    var lost = false;

    function compile(type, source) {
      var shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      resources.shaders.push(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) || 'shader compile failed');
      }
      return shader;
    }

    function link(vert, frag, uniformNames) {
      var program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, vert));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, frag));
      gl.linkProgram(program);
      resources.programs.push(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'program link failed');
      }
      var uniforms = {};
      for (var i = 0; i < uniformNames.length; i++) {
        uniforms[uniformNames[i]] = gl.getUniformLocation(program, uniformNames[i]);
      }
      return { program: program, uniforms: uniforms };
    }

    function onLost(e) { e.preventDefault(); lost = true; }

    function dispose() {
      canvas.removeEventListener('webglcontextlost', onLost);
      var i;
      try {
        for (i = 0; i < resources.buffers.length; i++) gl.deleteBuffer(resources.buffers[i]);
        for (i = 0; i < resources.programs.length; i++) gl.deleteProgram(resources.programs[i]);
        for (i = 0; i < resources.shaders.length; i++) gl.deleteShader(resources.shaders[i]);
        // コンテキストごと手放して GPU メモリを即座に解放する
        var ext = gl.getExtension('WEBGL_lose_context');
        if (ext) ext.loseContext();
      } catch (e) { /* すでに失われている場合は何もしない */ }
      canvas.width = canvas.height = 1;
    }

    canvas.addEventListener('webglcontextlost', onLost);

    var points, lines, pointBuffer, quadBuffer, aDisc, aSeed, aPos;
    try {
      points = link(POINT_VERT, POINT_FRAG, [
        'uTime', 'uScanX', 'uDenoise', 'uNoise', 'uUnfold', 'uAmp', 'uTilt', 'uYaw',
        'uConverge', 'uSwirl', 'uFlow', 'uInflow', 'uRelease', 'uReleaseAlpha', 'uZoom', 'uPerspective',
        'uPixelRatio', 'uWaveK', 'uWaveSpeed', 'uDamping', 'uScale', 'uSize', 'uColor'
      ]);
      lines = link(LINE_VERT, LINE_FRAG, [
        'uResolution', 'uRings[0]', 'uScanPx', 'uScanAlpha', 'uHalfWidth', 'uColor'
      ]);
      aDisc = gl.getAttribLocation(points.program, 'aDisc');
      aSeed = gl.getAttribLocation(points.program, 'aSeed');
      aPos = gl.getAttribLocation(lines.program, 'aPos');

      // 粒子の配置：葉序（Vogel spiral）で円内を均等に埋める。
      // 並び順はシャッフルしておき、先頭 n 個だけ描いても全体が均等に間引かれるようにする
      var random = createRandom(20260601);
      var order = new Uint32Array(particleCount);
      var i, j, tmp;
      for (i = 0; i < particleCount; i++) order[i] = i;
      for (i = particleCount - 1; i > 0; i--) {
        j = Math.floor(random() * (i + 1));
        tmp = order[i]; order[i] = order[j]; order[j] = tmp;
      }
      var GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
      var data = new Float32Array(particleCount * 4);
      for (i = 0; i < particleCount; i++) {
        var n = order[i];
        var radius = Math.sqrt((n + 0.5) / particleCount);
        var theta = n * GOLDEN_ANGLE;
        data[i * 4] = Math.cos(theta) * radius;
        data[i * 4 + 1] = Math.sin(theta) * radius;
        data[i * 4 + 2] = random();
        data[i * 4 + 3] = random();
      }
      pointBuffer = gl.createBuffer();
      resources.buffers.push(pointBuffer);
      gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

      quadBuffer = gl.createBuffer();
      resources.buffers.push(quadBuffer);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);
    } catch (err) {
      if (window.console && isDevHost()) console.warn('[opening] WebGL の初期化に失敗しました:', err);
      dispose();
      return null;
    }

    var color = hexToRgb(CONFIG.colors.primary);
    var drawCount = particleCount;
    var ringData = new Float32Array(MAX_RINGS * 2);

    return {
      dispose: dispose,
      setCount: function (n) { drawCount = Math.min(particleCount, n); },
      resize: function (width, height, pixelRatio) {
        canvas.width = Math.max(1, Math.round(width * pixelRatio));
        canvas.height = Math.max(1, Math.round(height * pixelRatio));
      },
      // s: timeline() が返す 1 フレームぶんの状態
      draw: function (s) {
        if (lost) return;
        var u;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (s.linesVisible) {
          u = lines.uniforms;
          for (var i = 0; i < MAX_RINGS; i++) {
            ringData[i * 2] = i < s.rings.length ? s.rings[i].radius * s.pixelRatio : 0;
            ringData[i * 2 + 1] = i < s.rings.length ? s.rings[i].alpha : 0;
          }
          gl.useProgram(lines.program);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
          gl.enableVertexAttribArray(aPos);
          gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
          gl.uniform2f(u.uResolution, canvas.width, canvas.height);
          gl.uniform2fv(u['uRings[0]'], ringData);
          gl.uniform1f(u.uScanPx, (s.scanX * s.scaleX * s.zoom * 0.5 + 0.5) * canvas.width);
          gl.uniform1f(u.uScanAlpha, s.scanAlpha);
          gl.uniform1f(u.uHalfWidth, CONFIG.acquire.lineWidth * s.pixelRatio * 0.5);
          gl.uniform3f(u.uColor, color[0], color[1], color[2]);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.disableVertexAttribArray(aPos);
        }

        if (s.pointsVisible) {
          u = points.uniforms;
          gl.useProgram(points.program);
          gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
          gl.enableVertexAttribArray(aDisc);
          gl.enableVertexAttribArray(aSeed);
          gl.vertexAttribPointer(aDisc, 2, gl.FLOAT, false, 16, 0);
          gl.vertexAttribPointer(aSeed, 2, gl.FLOAT, false, 16, 8);
          gl.uniform1f(u.uTime, s.time);
          gl.uniform1f(u.uScanX, s.scanX);
          gl.uniform1f(u.uDenoise, s.denoise);
          gl.uniform1f(u.uNoise, CONFIG.acquire.noise);
          gl.uniform1f(u.uUnfold, s.unfold);
          gl.uniform1f(u.uAmp, s.amplitude);
          gl.uniform1f(u.uTilt, s.tilt);
          gl.uniform1f(u.uYaw, s.yaw);
          gl.uniform1f(u.uConverge, s.converge);
          gl.uniform1f(u.uSwirl, CONFIG.identify.swirl);
          gl.uniform1f(u.uFlow, CONFIG.reconstruct.flow);
          gl.uniform1f(u.uInflow, CONFIG.identify.inflow);
          gl.uniform1f(u.uRelease, s.release);
          gl.uniform1f(u.uReleaseAlpha, s.releaseAlpha);
          gl.uniform1f(u.uZoom, s.zoom);
          gl.uniform1f(u.uPerspective, CONFIG.stage.perspective);
          gl.uniform1f(u.uPixelRatio, s.pixelRatio);
          gl.uniform1f(u.uWaveK, CONFIG.reconstruct.waveNumber);
          gl.uniform1f(u.uWaveSpeed, CONFIG.reconstruct.waveSpeed);
          gl.uniform1f(u.uDamping, CONFIG.reconstruct.damping);
          gl.uniform2f(u.uScale, s.scaleX, s.scaleY);
          gl.uniform2f(u.uSize, CONFIG.stage.pointSize[0], CONFIG.stage.pointSize[1]);
          gl.uniform3f(u.uColor, color[0], color[1], color[2]);
          gl.drawArrays(gl.POINTS, 0, drawCount);
          gl.disableVertexAttribArray(aDisc);
          gl.disableVertexAttribArray(aSeed);
        }
      }
    };
  }

  /* ======================================================================
     スタイル（設定値から生成して <head> に挿入）
     ====================================================================== */
  function holdSelector() {
    return CONFIG.reveal.sequence.map(function (item) {
      return item.sel.split(',').map(function (sel) { return 'html.opening-hold ' + sel.trim(); }).join(',');
    }).join(',');
  }

  function buildCss() {
    var c = CONFIG.colors;
    var id = CONFIG.identify;
    var pad = 'clamp(20px, 4vw, 44px)';
    return [
      'html.opening-lock{overflow:hidden;scrollbar-gutter:stable;}',
      // <body> が生成されるまでのカバー（メインページの一瞬の露出を防ぐ）
      'html.opening-pending::before{content:"";position:fixed;top:0;right:0;bottom:0;left:0;' +
        'z-index:2147483646;background:' + c.background + ';}',
      // REVEAL で順に立ち上げる要素は、それまで隠しておく
      holdSelector() + '{opacity:0!important;}',
      // ヘッダーのロゴは、オープニングのロゴが到着するまで隠す
      'html.opening-flight ' + CONFIG.reveal.flightTarget + '{visibility:hidden;}',

      '.opening{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;overflow:hidden;' +
        'color:' + c.primary + ';font-family:' + id.fontFamily + ';line-height:1;' +
        '-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;' +
        'cursor:default;contain:strict;}',
      '.opening__bg{position:absolute;top:0;right:0;bottom:0;left:0;background:' + c.background + ';}',
      '.opening__canvas{position:absolute;top:0;left:0;width:100%;height:100%;display:block;}',

      // ロゴ：画面中央＝点群が収束する点にぴったり合わせる
      '.opening__logo{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);' +
        'text-align:center;white-space:nowrap;}',
      '.opening__mask{overflow:hidden;padding:0.14em 0.08em;will-change:transform;}',
      '.opening__mark{display:inline-block;font-size:' + id.markSize + ';font-weight:600;' +
        'letter-spacing:-0.045em;line-height:1;opacity:0;will-change:transform,opacity;}',
      '.opening__name{position:absolute;top:100%;left:50%;margin-top:clamp(0.9rem,2vw,1.5rem);' +
        'transform:translateX(-50%);font-size:' + id.nameSize + ';font-weight:500;' +
        'color:' + c.secondary + ';opacity:0;}',

      // キャプション
      '.opening__caption{position:absolute;left:max(' + pad + ',env(safe-area-inset-left));right:' + pad + ';' +
        'height:1.5em;overflow:hidden;font-size:0.6875rem;font-weight:500;line-height:1.5;' +
        'letter-spacing:0.26em;text-transform:uppercase;color:' + c.secondary + ';}',
      '.opening__caption--top{top:max(' + pad + ',env(safe-area-inset-top));}',
      '.opening__caption--bottom{bottom:max(' + pad + ',env(safe-area-inset-bottom));}',
      '.opening__caption span{position:absolute;top:0;left:0;white-space:nowrap;' +
        'transform:translate3d(0,110%,0);will-change:transform;}',

      '@media print{.opening,html.opening-pending::before{display:none!important;}' +
        'html.opening-lock{overflow:visible;}' + holdSelector() + '{opacity:1!important;}' +
        'html.opening-flight ' + CONFIG.reveal.flightTarget + '{visibility:visible;}}'
    ].join('\n');
  }

  /* ======================================================================
     本体
     ====================================================================== */
  var running = false;
  var skipRequested = false;
  var api = { config: CONFIG, play: play, skip: skip, active: false, revealed: false };

  // ページ側へ進行を知らせる（Hero の背景が REVEAL に合わせて現れるため）
  function emit(name) {
    try { window.dispatchEvent(new CustomEvent('opening:' + name)); }
    catch (e) { /* CustomEvent を生成できない環境では通知しない */ }
  }

  function skip() { if (running) skipRequested = true; }

  function play() {
    if (running) return;
    running = true;
    skipRequested = false;
    markPlayed();
    api.active = true;
    api.revealed = false;
    emit('start');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-opening', '');
    styleEl.textContent = buildCss();
    (document.head || root).appendChild(styleEl);
    root.classList.add('opening-lock', 'opening-pending', 'opening-hold', 'opening-flight');

    var overlay, bgEl, canvas, maskEl, markEl, nameEl, taglineEl;
    var phaseEls = [];
    var renderer = null;
    var quality = null;
    var width = 0, height = 0, pixelRatio = 1;
    var rafId = 0, watchdogId = 0;
    var clock = 0, lastNow = null;
    var frames = 0, frameTimeSum = 0, qualityChecked = false;
    var finished = false;
    var revealed = false;   // Hero の立ち上げを開始したか
    var unlocked = false;   // スクロールと操作を解放したか
    var landed = false;     // ロゴがヘッダーに到着したか
    var flight = null;      // { dx, dy, scale } ロゴの移動量
    var skipping = null;    // { t0 } スキップによるフェード中
    var cache = {};         // 直前に書き込んだスタイル値（変化したときだけ DOM を触る）

    function setStyle(el, key, prop, value) {
      if (cache[key] === value) return;
      cache[key] = value;
      el.style[prop] = value;
    }

    /* ---------- 終了処理：描画を止め、GPU リソース・要素・状態をすべて片付ける ---------- */
    function finish() {
      if (finished) return;
      finished = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(watchdogId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('touchstart', skip);
      window.removeEventListener('wheel', skip);
      if (renderer) renderer.dispose();
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      root.classList.remove('opening-lock', 'opening-pending', 'opening-hold', 'opening-flight');
      if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      renderer = overlay = bgEl = canvas = maskEl = markEl = nameEl = taglineEl = null;
      phaseEls = [];
      running = false;
      api.active = false;
      emit('end');
    }

    function onKey(e) {
      if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return;
      skip();
    }

    function resize() {
      if (!overlay) return;
      width = overlay.clientWidth;
      height = overlay.clientHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
      if (renderer) renderer.resize(width, height, pixelRatio);
    }

    /* ---------- 時刻 t における描画状態（シェーダへ渡す値） ---------- */
    function timeline(t) {
      var a = CONFIG.acquire, r = CONFIG.reconstruct, i = CONFIG.identify, v = CONFIG.reveal, st = CONFIG.stage;
      var radius = Math.min(width * st.radiusX, height * st.radiusY);
      var lineZoom = Math.min(a.lineZoom, (width * 0.47) / radius);
      var unfold = EASE.inOut(span(t, r.unfold[0], r.unfold[1]));
      var pulse = span(t, v.pulse[0], v.pulse[1]);
      var yawT = Math.max(0, t - r.yawStart);

      var rings = [];
      var halfDiagonal = Math.sqrt(width * width + height * height) / 2;
      for (var n = 0; n < a.rings.length && rings.length < MAX_RINGS; n++) {
        var ring = a.rings[n];
        var p = (t - ring.at) / ring.life;
        if (p <= 0 || p >= 1) continue;
        rings.push({
          radius: ring.reach * halfDiagonal * p * (2 - p),
          alpha: ring.alpha * Math.min(1, p / 0.06) * Math.pow(1 - p, 1.7)
        });
      }
      var scanAlpha = a.scanAlpha * smoothstep(a.scan[0], a.scan[0] + 0.1, t) *
        (1 - smoothstep(a.scan[1] - 0.14, a.scan[1] + 0.06, t));

      return {
        time: t,
        pixelRatio: pixelRatio,
        scaleX: radius / (width / 2),
        scaleY: radius / (height / 2),
        zoom: lerp(lineZoom, 1, EASE.inOut(span(t, r.unfold[0], r.unfold[1] + 0.1))),
        scanX: lerp(-1.1, 1.1, EASE.inOut(span(t, a.scan[0], a.scan[1]))),
        scanAlpha: scanAlpha,
        denoise: EASE.inOut(span(t, a.denoise[0], a.denoise[1])),
        unfold: unfold,
        amplitude: lerp(r.amplitude[0], r.amplitude[1], unfold),
        // 収束しきった点群は見えないので、その間に真上からの視点へ切り替える
        tilt: pulse > 0 ? Math.PI / 2 : r.tiltAngle * Math.PI / 180 * EASE.inOut(span(t, r.tilt[0], r.tilt[1])),
        yaw: r.yawSpeed * yawT * yawT / (yawT + 0.25),
        converge: EASE.gather(span(t, i.converge[0], i.converge[1])),
        release: EASE.out(pulse),
        releaseAlpha: v.pulseAlpha * smoothstep(0, 0.12, pulse) * Math.pow(1 - pulse, 1.6),
        rings: rings,
        linesVisible: rings.length > 0 || scanAlpha > 0.002,
        pointsVisible: t < i.converge[1] + 0.02 || (pulse > 0 && pulse < 1)
      };
    }

    /* ---------- タイポグラフィ ---------- */
    function slide(t, range) {
      // マスクの下から現れ、上へ抜けていく
      return (1 - EASE.out(span(t, range[0], range[0] + 0.45))) * 110 -
        EASE.into(span(t, range[1], range[1] + 0.26)) * 110;
    }

    function measureFlight() {
      var target = document.querySelector(CONFIG.reveal.flightTarget);
      if (!target || !target.getClientRects().length) return { fade: true };
      var from = markEl.getBoundingClientRect();
      var to = target.getBoundingClientRect();
      if (!from.height || !to.height) return { fade: true };
      return {
        dx: (to.left + to.width / 2) - (from.left + from.width / 2),
        dy: (to.top + to.height / 2) - (from.top + from.height / 2),
        scale: to.height / from.height
      };
    }

    // ヘッダー側の本物のロゴと入れ替える
    // hideMark: 到着したオープニング側のロゴを消す（スキップ時はオーバーレイごと消えるので不要）
    function land(hideMark) {
      if (landed) return;
      landed = true;
      root.classList.remove('opening-flight');
      if (hideMark && maskEl) maskEl.style.opacity = '0';
    }

    function updateTypography(t) {
      var i = CONFIG.identify, v = CONFIG.reveal, cap = CONFIG.captions;

      // イニシャル：マスクの下からせり上がる
      var m = EASE.out(span(t, i.markIn[0], i.markIn[1]));
      setStyle(markEl, 'markT', 'transform', 'translate3d(0,' + ((1 - m) * 125).toFixed(2) + '%,0)');
      setStyle(markEl, 'markO', 'opacity', smoothstep(i.markIn[0], i.markIn[0] + 0.3, t).toFixed(3));

      // 名前：透明度と字間
      var nIn = EASE.out(span(t, i.nameIn[0], i.nameIn[1]));
      var nOut = EASE.inOut(span(t, i.nameOut[0], i.nameOut[1]));
      var tracking = (lerp(i.nameTracking[0], i.nameTracking[1], nIn) +
        (i.nameTracking[2] - i.nameTracking[1]) * nOut).toFixed(3) + 'em';
      setStyle(nameEl, 'nameO', 'opacity', (smoothstep(i.nameIn[0], i.nameIn[0] + 0.35, t) * (1 - nOut)).toFixed(3));
      setStyle(nameEl, 'nameL', 'letterSpacing', tracking);
      setStyle(nameEl, 'nameP', 'paddingLeft', tracking); // 末尾の字間ぶんを相殺して中央に保つ

      // キャプション
      setStyle(taglineEl, 'tag', 'transform', 'translate3d(0,' + slide(t, cap.tagline.at).toFixed(2) + '%,0)');
      for (var n = 0; n < phaseEls.length; n++) {
        setStyle(phaseEls[n], 'phase' + n, 'transform',
          'translate3d(0,' + slide(t, cap.phases[n].at).toFixed(2) + '%,0)');
      }

      // 背景：ページと同色なので、消えても継ぎ目は見えない
      setStyle(bgEl, 'bg', 'opacity', (1 - EASE.inOut(span(t, v.background[0], v.background[1]))).toFixed(3));

      // ロゴの移動：中央の「TS.」がそのままヘッダーのロゴになる
      if (landed) return;
      if (t >= v.flight[0] && !flight) flight = measureFlight();
      if (flight) {
        var f = EASE.flight(span(t, v.flight[0], v.flight[1]));
        if (flight.fade) {
          setStyle(maskEl, 'maskO', 'opacity', (1 - f).toFixed(3));
        } else {
          setStyle(maskEl, 'maskT', 'transform',
            'translate3d(' + (flight.dx * f).toFixed(2) + 'px,' + (flight.dy * f).toFixed(2) + 'px,0) ' +
            'scale(' + lerp(1, flight.scale, f).toFixed(5) + ')');
        }
        if (t >= v.flight[1]) land(true);
      }
    }

    /* ---------- Hero の要素を時間差で立ち上げる（Web Animations API） ---------- */
    function revealPage(speed) {
      if (revealed) return;
      revealed = true;
      root.classList.remove('opening-hold');
      api.revealed = true;
      emit('reveal');
      if (!window.Element || !Element.prototype.animate) return;
      var v = CONFIG.reveal;
      var keyframes = {
        rise: [{ opacity: 0, transform: 'translate3d(0,18px,0)' }, { opacity: 1, transform: 'none' }],
        drop: [{ opacity: 0, transform: 'translate3d(0,-10px,0)' }, { opacity: 1, transform: 'none' }],
        fade: [{ opacity: 0 }, { opacity: 1 }],
        mask: [
          { opacity: 0, clipPath: 'inset(0 0 100% 0)', transform: 'translate3d(0,0.45em,0)' },
          { opacity: 1, clipPath: 'inset(0 0 -25% 0)', transform: 'none' }
        ]
      };
      v.sequence.forEach(function (item) {
        var els;
        try { els = document.querySelectorAll(item.sel); } catch (e) { return; }
        for (var n = 0; n < els.length; n++) {
          try {
            els[n].animate(keyframes[item.kind] || keyframes.rise, {
              duration: v.itemDuration * 1000,
              delay: (item.at + n * (item.each || 0)) * 1000 / speed,
              easing: CSS_EASE_OUT,
              fill: 'backwards'
            });
          } catch (e) { /* 未対応のプロパティがあっても、要素はそのまま表示される */ }
        }
      });
    }

    function unlock() {
      if (unlocked) return;
      unlocked = true;
      root.classList.remove('opening-lock');
    }

    /* ---------- メインループ ---------- */
    function frame(now) {
      if (finished) return;
      try {
        // 経過時間は「実際に描画できた時間」で積算する。
        // バックグラウンドタブや一時的な処理落ちで時間が飛ばないようにするため。
        var dt = lastNow === null ? 0 : (now - lastNow) / 1000;
        lastNow = now;
        clock += Math.min(dt, 0.066);

        // 序盤のフレーム時間を見て、重い端末では解像度と粒子数を下げる
        if (!qualityChecked && renderer && dt > 0) {
          frames++;
          if (frames > 6) frameTimeSum += dt;
          if (frames === 26) {
            qualityChecked = true;
            if (frameTimeSum / 20 * 1000 > CONFIG.quality.slowFrameMs) {
              quality = CONFIG.quality.low;
              renderer.setCount(quality.particles);
              resize();
            }
          }
        }

        var v = CONFIG.reveal;
        if (renderer) renderer.draw(timeline(clock));
        updateTypography(clock);

        if (skipRequested) {
          skipRequested = false;
          // REVEAL に入っていれば残りはわずかなので、そのまま最後まで見せる
          if (!skipping && clock < v.start) {
            skipping = { t0: clock };
            unlock();
            revealPage(1.8);
            land(false);
          }
        }

        if (skipping) {
          var s = span(clock, skipping.t0, skipping.t0 + CONFIG.skipFade);
          overlay.style.opacity = (1 - EASE.inOut(s)).toFixed(3);
          if (s >= 1) { finish(); return; }
        } else {
          if (clock >= v.start) revealPage(1);
          if (clock >= v.unlock && !unlocked) {
            unlock();
            overlay.style.pointerEvents = 'none';
          }
          if (clock >= CONFIG.duration) { land(true); finish(); return; }
        }
      } catch (err) {
        if (window.console && isDevHost()) console.warn('[opening] 中断しました:', err);
        finish();
        return;
      }
      rafId = window.requestAnimationFrame(frame);
    }

    /* ---------- 何らかの理由で進行が止まった場合の保険 ---------- */
    function armWatchdog() {
      watchdogId = window.setTimeout(function () {
        if (finished) return;
        if (document.hidden) armWatchdog(); else finish();
      }, (CONFIG.duration + 5) * 1000);
    }

    function el(tag, className, text) {
      var node = document.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    }

    /* ---------- <body> が使えるようになり次第マウントして開始 ---------- */
    function mount() {
      if (finished) return;
      try {
        var q = CONFIG.quality;
        var narrow = Math.min(window.innerWidth, (window.screen && window.screen.width) || Infinity) < q.mobileBreakpoint;
        quality = narrow ? q.mobile : q.desktop;

        overlay = el('div', 'opening');
        overlay.setAttribute('aria-hidden', 'true');
        bgEl = el('div', 'opening__bg');
        canvas = el('canvas', 'opening__canvas');

        var logo = el('div', 'opening__logo');
        maskEl = el('div', 'opening__mask');
        markEl = el('span', 'opening__mark', CONFIG.identify.mark);
        nameEl = el('div', 'opening__name', CONFIG.identify.name);
        maskEl.appendChild(markEl);
        logo.appendChild(maskEl);
        logo.appendChild(nameEl);

        var top = el('div', 'opening__caption opening__caption--top');
        taglineEl = el('span', '', CONFIG.captions.tagline.text);
        top.appendChild(taglineEl);
        var bottom = el('div', 'opening__caption opening__caption--bottom');
        CONFIG.captions.phases.forEach(function (phase) {
          var node = el('span', '', phase.text);
          bottom.appendChild(node);
          phaseEls.push(node);
        });

        overlay.appendChild(bgEl);
        overlay.appendChild(canvas);
        overlay.appendChild(logo);
        overlay.appendChild(top);
        overlay.appendChild(bottom);
        document.body.appendChild(overlay);
        root.classList.remove('opening-pending');

        // WebGL が使えない環境では、粒子なしでタイポグラフィと遷移だけを再生する
        renderer = createRenderer(canvas, quality.particles);
        resize();

        window.addEventListener('resize', resize);
        window.addEventListener('keydown', onKey);
        window.addEventListener('pointerdown', skip, { passive: true });
        window.addEventListener('touchstart', skip, { passive: true });
        window.addEventListener('wheel', skip, { passive: true });

        rafId = window.requestAnimationFrame(frame);
      } catch (err) {
        if (window.console && isDevHost()) console.warn('[opening] 開始できませんでした:', err);
        finish();
      }
    }

    armWatchdog();
    if (document.body) {
      mount();
    } else if (window.MutationObserver) {
      var observer = new MutationObserver(function () {
        if (document.body) { observer.disconnect(); mount(); }
      });
      observer.observe(root, { childList: true });
    } else {
      document.addEventListener('DOMContentLoaded', mount);
    }
  }

  window.OpeningAnimation = api;

  try {
    if (shouldAutoPlay()) play();
  } catch (err) {
    root.classList.remove('opening-lock', 'opening-pending', 'opening-hold', 'opening-flight');
  }
})(window, document);
