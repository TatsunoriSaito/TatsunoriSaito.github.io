/* Tatsunori Saito — Hero background “Signal Sphere”
 * (ES module, Three.js + GLSL)
 *
 * オープニングで観測した「放射状の波」が、そのまま球面を巡りつづける装置。
 *
 *   表層   フィボナッチ格子（黄金角）で均等に並べた粒子の球殻。
 *          球面上を移動する複数の波源から、減衰しながら伝わる波が干渉し、
 *          その値が「半径方向の起伏」と「明るさ」になる
 *   内核   逆向きに回る小さな球殻（奥行きの手がかり）
 *   走査   極から極へ往復する緯度円。通過した緯度の粒子がわずかに浮いて明るくなる
 *   軌道   球を囲む 2 本の傾いた軌道。明るい弧がゆっくり周回する
 *   反応   マウスを近づけると粒子が離れ、通り過ぎると元の形に戻る。
 *          マウスの軌跡（折れ線）をシェーダへ渡し、そこから離れる向きへ画面上で押しのける
 *
 * オープニングとの接続：
 *   オープニングの点群は、葉序配列の円盤が中心へ収束して終わる。球面のフィボナッチ格子は
 *   その円盤を面積を保ったまま丸めたもの（ランベルト正積方位図法の逆）なので、
 *   REVEAL の合図で「収束点から円盤が開く → 丸まって球になる → Hero の右側へ移動する」
 *   を一続きの変形として描ける。オープニングを再生しないときは、定位置でそのまま開く。
 *
 *   描画の停止  Hero が画面外にあるとき、タブが非表示のときは描画しない
 *   動きの抑制  prefers-reduced-motion が有効なら静止画を 1 枚だけ描く
 *               （localhost では確認のため動かす）
 *   URL 指定    ?hero=off で無効、?hero=static で静止画、?hero=play で常に動かす
 *   コンソール  HeroField.replay() / HeroField.destroy()
 *
 * 見た目とタイミングの調整は、すぐ下の CONFIG だけを編集すればよい。
 */

/* ======================================================================
   設定値（時間は秒、角度はラジアン、長さは「球の半径 = 1」が基準）
   ====================================================================== */
const CONFIG = {
  three: '../vendor/three/three.module.min.js', // このファイルからの相対パス
  queryParam: 'hero',                // ?hero=off | static | play
  devAlwaysAnimate: true,            // 開発環境では prefers-reduced-motion でも動かす
  container: '.hero',                // canvas を敷くセクション
  color: '#F5F5F5',                  // オープニングの primary と同じ値

  // 粒子数（合計が 2,000〜5,000 に収まるようにする）
  quality: {
    desktop: { shell: 3000, core: 640, orbit: 280, scan: 200, maxPixelRatio: 2 },
    mobile: { shell: 1700, core: 360, orbit: 170, scan: 130, maxPixelRatio: 1.5 },
    slowFrameMs: 26                  // 平均フレーム時間がこれを超えたら解像度を等倍に落とす
  },

  // 配置。anchor の中心に球の中心を置く
  layout: {
    mobileQuery: '(max-width: 760px)', // style.css のブレークポイントと合わせる
    desktop: {
      anchor: '.hero-portrait img',  // この要素を球が包む
      radiusScale: 1.26,             // 半径 = anchor の対角線の半分 × この値
      radius: [190, 350],            // 半径の下限と上限（px）
      offset: [0, -0.04],            // 中心のずらし（半径に対する割合。右・下が正）
      opacity: 1
    },
    mobile: {
      anchor: '.hero h1',            // この要素の高さに合わせる
      x: 0.98,                       // 中心の x（画面幅に対する割合）。右端から半分のぞかせる
      radius: 0.5,                   // 半径（画面幅に対する割合）
      offset: [0, -0.2],
      opacity: 0.45                  // 本文と重なるので全体を薄くする
    },
    textColumn: '.hero .lead',       // この右端より左では粒子を薄くする（本文の可読性）
    textDim: 0.32,                   // 薄くしたときの濃さ
    textSoft: 70,                    // 切り替わりの幅（px）
    edgeFade: 90,                    // canvas の下端に向かって消える幅（px）
    perspective: 5                   // カメラまでの距離（半径の何倍か）。小さいほど遠近が強い
  },

  // 粒子の見た目
  points: {
    size: [1.0, 2.6],                // 直径（px）：奥, 手前
    backAlpha: 0.2,                  // 奥側の粒子の濃さ（手前を 1 として）
    troughAlpha: 0.4,                // 波の谷にある粒子の濃さ（山を 1 として）
    coreAlpha: 0.5,
    orbitAlpha: [0.2, 0.95],         // 軌道：通常, 明るい弧
    scanAlpha: 0.45
  },

  // 形と動き
  field: {
    relief: 0.085,                   // 波による起伏の大きさ
    lobe: 0.045,                     // ゆっくりした低次の膨らみ
    damping: 0.55,                   // 波源から離れるほど弱まる度合い
    // 波源：amp 強さ / k 波数 / speed 伝わる速さ（負で波源へ向かう）
    sources: [
      { amp: 1.0, k: 9.0, speed: 1.5 },   // 1 番目は極から出発する（オープニングの同心円と重なる）
      { amp: 0.7, k: 12.0, speed: -1.0 },
      { amp: 0.5, k: 6.5, speed: 0.7 }
    ],
    drift: 0.09,                     // 波源が球面上を移動する速さ
    twist: 0.22                      // 緯度帯ごとのずれ（差動回転）の大きさ
  },
  motion: {
    spin: 0.1,                       // 自転（rad/s）
    coreSpin: -1.7,                  // 内核の自転（表層に対する比）
    tilt: [-0.42, 0.2],              // 姿勢：X 軸, Z 軸まわりの傾き
    coreRadius: 0.56,
    scanSpeed: 0.33,                 // 走査の往復の速さ
    scanRange: 0.82,                 // 走査が届く範囲（1 で極まで）
    orbitRadius: [1.2, 1.36],
    orbitTilt: [[1.18, 0.35], [1.42, -0.5]], // 各軌道の傾き（X 軸, Y 軸まわり）
    orbitSpeed: 0.035,               // 軌道上の粒子の周回（rad/s）
    sweepSpeed: 0.42                 // 明るい弧の周回（rad/s）
  },

  // マウスによる控えめなパララックス（マウス操作のときだけ）
  parallax: {
    rotate: [0.16, 0.1],             // 最大の回転（Y 軸, X 軸）
    shift: [9, 6],                   // 最大の平行移動（px）
    damping: 3.2,                    // 追従の速さ（大きいほど速い）
    scroll: 0.07                     // スクロール量に対する遅れ（奥にあるように見せる）
  },

  // マウスへの反応：近づくと粒子が離れ、通り過ぎると元の形に戻る（マウス操作のときだけ）
  interact: {
    radius: 0.3,                     // 反応が及ぶ範囲（球の半径に対する割合）
    push: 0.2,                       // 押しのける最大距離（同上）。radius より小さくしておく
    backPush: 0.35,                  // 奥側の粒子が動く割合（手前を 1 として）。開いた穴から裏側が透けて見える
    glow: 0.35,                      // 押しのけられた粒子の明るさの増分
    follow: 16,                      // マウスへの追従の速さ（大きいほど速い）
    recover: 0.6,                    // 通り過ぎたあと、元の形に戻るまでの時間
    fade: 5                          // マウスが画面に出入りしたときの立ち上がり・消え方の速さ
  },

  // 出現：REVEAL の合図（オープニングなしのときは読み込み完了）からの時刻
  intro: {
    appear: [0.0, 0.55],             // 不透明度
    expand: [0.0, 0.9],              // 収束点から円盤が開く
    curl: [0.45, 2.05],              // 円盤が丸まって球になる
    travel: [0.4, 1.95],             // 画面中央から定位置へ（オープニングから続くときだけ）
    engage: [0.7, 2.6],              // 自転・差動回転・姿勢の傾きが立ち上がる
    aux: [1.7, 3.0],                 // 内核・走査・軌道が現れる
    flatRadius: 1.12,                // 円盤のときの半径
    directSpeed: 1.3                 // オープニングなしのときの再生速度
  },
  staticTime: 14                     // 静止画として描くときの時刻
};

/* ======================================================================
   判定とユーティリティ
   ====================================================================== */
const root = document.documentElement;

function isDevHost() {
  const host = window.location.hostname;
  return window.location.protocol === 'file:' ||
    host === 'localhost' || host === '127.0.0.1' || host === '[::1]' ||
    /\.local$/.test(host) || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host);
}

function queryFlag() {
  const m = new RegExp('[?&]' + CONFIG.queryParam + '=([^&#]*)').exec(window.location.search);
  return m ? m[1].toLowerCase() : null;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, k) => a + (b - a) * k;
const span = (t, range) => clamp01((t - range[0]) / (range[1] - range[0]));
const smooth = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => (k >= 1 ? 1 : 1 - Math.pow(2, -9 * k) * (1 - k)); // 素早く出て長く減速する
const easeInOut = (k) => (k < 0.5 ? 16 * k * k * k * k * k : 1 - Math.pow(-2 * k + 2, 5) / 2);

function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// 再現性のある疑似乱数（毎回同じ構図になる）
function createRandom(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// el の位置を「ancestor の左上」基準で返す。transform の影響を受けないよう offset で測る
function offsetBox(el, ancestor) {
  let x = 0, y = 0, node = el;
  while (node && node !== ancestor) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent;
  }
  if (node !== ancestor) {
    const a = ancestor.getBoundingClientRect(), b = el.getBoundingClientRect();
    x = b.left - a.left;
    y = b.top - a.top;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

// WebGL2 のコンテキストを実際に作れるか（確認用のコンテキストはすぐ手放す）
function supportsWebGL2() {
  if (!window.WebGL2RenderingContext) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
    return true;
  } catch (err) {
    return false;
  }
}

/* ======================================================================
   シェーダ
   position = (t, φ, 0)   t: 極からの面積比 0..1 / φ: 経度（軌道と走査では周上の角度）
   aLayer   = 0 表層, 1 内核, 2・3 軌道, 4 走査
   ====================================================================== */
const TRAIL = 9; // マウスの軌跡の点数（先頭が現在位置）

const VERTEX = /* glsl */ `
#define TRAIL ${TRAIL}
attribute float aLayer;
attribute float aRand;

uniform float uTime, uCurl, uSpin, uCoreSpin, uTwist, uAux, uAlpha, uPixelRatio;
uniform float uRadius, uCenterZ, uScanZ, uRelief, uLobe, uDamping, uCoreRadius;
uniform float uBackAlpha, uTroughAlpha, uCoreAlpha, uScanAlpha, uOrbitSpeed, uSweepSpeed;
uniform float uMask, uTextEdge, uTextSoft, uTextDim, uEdgeFade;
uniform vec2 uSize, uOrbitRadius, uOrbitAlpha;
uniform vec4 uOrbitTilt;
uniform vec3 uSrc[3];
uniform vec3 uSrcAmp, uSrcK, uSrcSpeed;
uniform vec3 uTrail[TRAIL];   // xy: canvas の中心からの位置（px, 上が正） / z: 強さ 0..1
uniform vec2 uHalf;           // canvas の幅・高さの半分（px）
uniform float uPushRadius, uPush, uBackPush, uPushGlow;

varying float vAlpha;
varying float vSize;

vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x); }

// 球面上の波源から、減衰しながら伝わる波の重ね合わせ（-1..1）
float field(vec3 d) {
  float f = 0.0;
  for (int i = 0; i < 3; i++) {
    // 波源からの距離は弦の長さで測る。わずかに丸めて、波源の真上で折れ目ができないようにする
    float c = sqrt(2.0 * (1.0 - dot(d, uSrc[i])) + 0.02);
    f += uSrcAmp[i] * cos(uSrcK[i] * c - uSrcSpeed[i] * uTime) * exp(-uDamping * c * c);
  }
  return f / (uSrcAmp.x + uSrcAmp.y + uSrcAmp.z);
}

// マウスの軌跡（折れ線）から離れる向き × 強さ（0..1）。
// 強さは最も強く効いている線分のもの、向きは全線分の重み付き平均なので、軌跡の継ぎ目で途切れない
vec2 repel(vec2 x) {
  vec2 dir = vec2(0.0);
  float peak = 0.0;
  for (int i = 0; i < TRAIL - 1; i++) {
    vec2 a = uTrail[i].xy;
    vec2 ab = uTrail[i + 1].xy - a;
    float h = clamp(dot(x - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
    vec2 d = x - (a + ab * h);
    float c = mix(uTrail[i].z, uTrail[i + 1].z, h) * exp(-dot(d, d) / (uPushRadius * uPushRadius));
    dir += c * d / max(length(d), 1e-3);
    peak = max(peak, c);
  }
  float len = length(dir);
  return len > 1e-5 ? dir / len * peak : vec2(0.0);
}

void main() {
  float t = position.x;
  float phi = position.y;
  vec3 p;
  float a;
  float sizeScale = 1.0;

  if (aLayer < 1.5) {
    // ---- 表層・内核 ----
    float core = step(0.5, aLayer);
    float z1 = 1.0 - 2.0 * t;

    // 差動回転：緯度帯ごとに経度がゆっくりずれる
    phi += uTwist * sin(z1 * 2.6 + uTime * 0.23) * mix(1.0, -1.5, core);

    // 最終的な球面上の向き（波はここで評価するので、模様は粒子と一緒に運ばれる）
    float sF = 2.0 * sqrt(t * (1.0 - t));
    vec3 dir = vec3(sF * cos(phi), sF * sin(phi), z1);
    float f = field(mix(dir, dir.zxy, core));
    float lobe = sin(2.0 * dir.x + uTime * 0.21) * sin(2.3 * dir.y - uTime * 0.17) * sin(1.7 * dir.z + uTime * 0.13);

    // 面積を保ったまま、円盤（k = 0）を球（k = 1）へ丸める：半径 1/k の球冠
    float k = uCurl;
    float q = sqrt(max(t * (1.0 - t * k * k), 0.0));
    vec3 base = vec3(2.0 * q * cos(phi), 2.0 * q * sin(phi), k * z1);
    vec3 normal = vec3(2.0 * k * q * cos(phi), 2.0 * k * q * sin(phi), 1.0 - 2.0 * t * k * k);

    // 走査している緯度の近くは、わずかに浮いて明るくなる
    float scan = exp(-pow((z1 - uScanZ) * 11.0, 2.0)) * uAux * (1.0 - core);

    p = base + normal * (uRelief * f + uLobe * lobe * k + 0.03 * scan);
    p *= mix(1.0, uCoreRadius, core);
    p = rotY(p, uSpin * mix(1.0, uCoreSpin, core));

    float crest = smoothstep(-0.25, 0.9, f);
    a = mix(uTroughAlpha, 1.0, crest * crest) * (1.0 + 1.3 * scan);
    a *= mix(1.0, uCoreAlpha * uAux, core);
  } else if (aLayer < 3.5) {
    // ---- 軌道 ----
    float second = step(2.5, aLayer);
    float way = mix(1.0, -1.0, second);
    float ang = phi + uTime * uOrbitSpeed * way;
    p = vec3(cos(ang), sin(ang), 0.0) * mix(uOrbitRadius.x, uOrbitRadius.y, second) * mix(0.9, 1.0, uAux);
    vec2 tilt = mix(uOrbitTilt.xy, uOrbitTilt.zw, second);
    p = rotY(rotX(p, tilt.x), tilt.y);
    float sweep = pow(0.5 + 0.5 * cos(ang + uTime * uSweepSpeed * way), 9.0);
    a = mix(uOrbitAlpha.x, uOrbitAlpha.y, sweep) * uAux;
    sizeScale = mix(0.72, 1.0, sweep);
  } else {
    // ---- 走査（緯度円） ----
    float ring = sqrt(max(1.0 - uScanZ * uScanZ, 0.0));
    p = rotY(vec3(ring * cos(phi), ring * sin(phi), uScanZ) * 1.03, uSpin);
    a = uScanAlpha * uAux;
    sizeScale = 0.7;
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vec2 ndc = gl_Position.xy / gl_Position.w;

  // 奥行き：手前ほど大きく、明るい
  float front = smoothstep(-1.05, 1.05, (mv.z - uCenterZ) / uRadius);
  float size = mix(uSize.x, uSize.y, front) * mix(0.75, 1.25, aRand) * sizeScale * uPixelRatio;
  float thin = min(1.0, size * size);   // 1px 未満は大きさを保ったまま薄くする
  size = max(size, 1.0);
  vSize = size;
  gl_PointSize = size + 1.0;

  // マウスへの反応：画面上で軌跡から離れる向きへ押しのける。手前の粒子ほど大きく動く
  vec2 push = repel(ndc * uHalf);
  gl_Position.xy += push * uPush * mix(uBackPush, 1.0, front) / uHalf * gl_Position.w;
  a *= 1.0 + uPushGlow * length(push);

  a *= mix(uBackAlpha, 1.0, pow(front, 1.4)) * mix(0.55, 1.0, aRand) * thin;
  // 本文の列に重なる部分と、canvas の下端は薄くする
  a *= mix(1.0, mix(uTextDim, 1.0, smoothstep(uTextEdge - uTextSoft, uTextEdge + uTextSoft, ndc.x)), uMask);
  a *= smoothstep(-1.0, -1.0 + uEdgeFade, ndc.y);
  vAlpha = min(a * uAlpha, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
varying float vSize;
void main() {
  float d = length(gl_PointCoord - 0.5) * (vSize + 1.0);
  float a = vAlpha * (1.0 - smoothstep(vSize * 0.5 - 0.5, vSize * 0.5 + 0.5, d));
  gl_FragColor = vec4(uColor * a, a); // premultiplied alpha
}
`;

/* ======================================================================
   本体
   ====================================================================== */
async function init() {
  const hero = document.querySelector(CONFIG.container);
  const flag = queryFlag();
  if (!hero || flag === 'off' || flag === '0' || flag === 'false') return false;
  if (!supportsWebGL2()) return false; // 使えない環境では Three.js も読み込まない（ページはそのまま）

  const reduced = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let isStatic = flag === 'static';
  if (reduced && flag !== 'play' && !isStatic) {
    if (isDevHost() && CONFIG.devAlwaysAnimate) {
      console.info('[hero] この端末は prefers-reduced-motion が有効です。' +
        '開発環境なので動かしますが、本番では静止画になります。');
    } else {
      isStatic = true;
    }
  }

  const THREE = await import(new URL(CONFIG.three, import.meta.url).href);

  const narrowQuery = window.matchMedia(CONFIG.layout.mobileQuery);
  const quality = narrowQuery.matches ? CONFIG.quality.mobile : CONFIG.quality.desktop;
  let maxPixelRatio = quality.maxPixelRatio;

  /* ---------- canvas とレンダラ ---------- */
  const canvas = document.createElement('canvas');
  canvas.className = 'hero-field';
  canvas.setAttribute('aria-hidden', 'true');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false
    });
  } catch (err) {
    return false;
  }
  renderer.setClearColor(0x000000, 0);
  hero.insertBefore(canvas, hero.firstChild);

  /* ---------- 粒子：表層と内核はフィボナッチ格子、軌道と走査は等間隔 ---------- */
  const counts = [quality.shell, quality.core, quality.orbit, quality.orbit, quality.scan];
  const total = counts.reduce((sum, n) => sum + n, 0);
  const position = new Float32Array(total * 3);
  const layer = new Float32Array(total);
  const rand = new Float32Array(total);
  const random = createRandom(20261206);
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  let cursor = 0;
  counts.forEach((count, index) => {
    for (let i = 0; i < count; i++, cursor++) {
      const surface = index < 2;
      position[cursor * 3] = surface ? (i + 0.5) / count : 0;
      position[cursor * 3 + 1] = surface ? i * GOLDEN_ANGLE : (i / count) * Math.PI * 2;
      layer[cursor] = index;
      rand[cursor] = random();
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aLayer', new THREE.BufferAttribute(layer, 1));
  geometry.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));

  const F = CONFIG.field, M = CONFIG.motion, P = CONFIG.points, L = CONFIG.layout, X = CONFIG.interact;
  const trail = Array.from({ length: TRAIL }, () => new THREE.Vector3());
  const sources = [new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)];
  const uniforms = {
    uColor: { value: new THREE.Vector3(...hexToRgb(CONFIG.color)) },
    uTime: { value: 0 }, uCurl: { value: 0 }, uSpin: { value: 0 }, uCoreSpin: { value: M.coreSpin },
    uTwist: { value: 0 }, uAux: { value: 0 }, uAlpha: { value: 0 }, uPixelRatio: { value: 1 },
    uRadius: { value: 1 }, uCenterZ: { value: -1 }, uScanZ: { value: 0 },
    uRelief: { value: F.relief }, uLobe: { value: F.lobe }, uDamping: { value: F.damping },
    uCoreRadius: { value: M.coreRadius },
    uBackAlpha: { value: P.backAlpha }, uTroughAlpha: { value: P.troughAlpha },
    uCoreAlpha: { value: P.coreAlpha }, uScanAlpha: { value: P.scanAlpha },
    uOrbitSpeed: { value: M.orbitSpeed }, uSweepSpeed: { value: M.sweepSpeed },
    uMask: { value: 0 }, uTextEdge: { value: -2 }, uTextSoft: { value: 0.1 },
    uTextDim: { value: L.textDim }, uEdgeFade: { value: 0.1 },
    uSize: { value: new THREE.Vector2(P.size[0], P.size[1]) },
    uOrbitRadius: { value: new THREE.Vector2(M.orbitRadius[0], M.orbitRadius[1]) },
    uOrbitAlpha: { value: new THREE.Vector2(P.orbitAlpha[0], P.orbitAlpha[1]) },
    uOrbitTilt: { value: new THREE.Vector4(M.orbitTilt[0][0], M.orbitTilt[0][1], M.orbitTilt[1][0], M.orbitTilt[1][1]) },
    uSrc: { value: sources },
    uSrcAmp: { value: new THREE.Vector3() },
    uSrcK: { value: new THREE.Vector3(F.sources[0].k, F.sources[1].k, F.sources[2].k) },
    uSrcSpeed: { value: new THREE.Vector3(F.sources[0].speed, F.sources[1].speed, F.sources[2].speed) },
    uTrail: { value: trail }, uHalf: { value: new THREE.Vector2(1, 1) },
    uPushRadius: { value: 1 }, uPush: { value: 0 },
    uBackPush: { value: X.backPush }, uPushGlow: { value: X.glow }
  };

  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; // 位置はシェーダで決まるので、CPU 側の判定は使えない
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  group.add(points);
  const scene = new THREE.Scene();
  scene.add(group);
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 10000);

  /* ---------- 状態 ---------- */
  const view = { w: 0, h: 0, cx: 0, cy: 0, radius: 1, opacity: 1, textEdge: -1, distance: 1 };
  const pointer = { tx: 0, ty: 0, x: 0, y: 0 };
  // マウスへの反応：inside 画面内にあるか / presence 効きの強さ / x, y 遅れて追う現在位置（canvas 中心から）
  const mouse = { clientX: 0, clientY: 0, inside: false, presence: 0, x: 0, y: 0, placed: false, clock: 0 };
  const history = [];         // 軌跡：{ x, y, born, weight } を新しい順に
  let waiting = false;        // オープニングの REVEAL を待っている（何も描かない）
  let fromOpening = false;    // 画面中央から始めるか
  let introT = 0;             // 出現のタイムライン上の時刻
  let life = 0;               // 波の時刻
  let engaged = 0;            // 自転が立ち上がってからの時間（波源の移動に使う）
  let spin = 0;
  let visible = true, destroyed = false;
  let rafId = 0, lastNow = null;
  let frames = 0, frameTimeSum = 0, qualityChecked = false;

  function measure() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const narrow = narrowQuery.matches;
    const layout = narrow ? L.mobile : L.desktop;
    const anchor = hero.querySelector(layout.anchor);
    const box = anchor ? offsetBox(anchor, hero) : { x: w * 0.7, y: h * 0.4, w: 0, h: 0 };
    box.x -= canvas.offsetLeft;
    box.y -= canvas.offsetTop;

    let radius, cx;
    if (narrow) {
      radius = w * layout.radius;
      cx = w * layout.x;
    } else {
      radius = Math.min(layout.radius[1], Math.max(layout.radius[0], Math.hypot(box.w, box.h) / 2 * layout.radiusScale));
      cx = box.x + box.w / 2;
    }
    view.w = w;
    view.h = h;
    view.radius = radius;
    view.cx = cx + layout.offset[0] * radius;
    view.cy = box.y + box.h / 2 + layout.offset[1] * radius;
    view.opacity = layout.opacity;

    const text = hero.querySelector(L.textColumn);
    const textBox = text && !narrow ? offsetBox(text, hero) : null;
    view.textEdge = textBox ? textBox.x - canvas.offsetLeft + textBox.w : -w;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);

    // 1 ワールド単位 = 1 CSS px（原点は canvas の中心）になるようにカメラを置く
    view.distance = radius * L.perspective;
    camera.aspect = w / h;
    camera.fov = 2 * Math.atan(h / 2 / view.distance) * 180 / Math.PI;
    camera.position.set(0, 0, view.distance);
    camera.near = Math.max(1, view.distance - radius * 4);
    camera.far = view.distance + radius * 4;
    camera.updateProjectionMatrix();

    uniforms.uPixelRatio.value = pixelRatio;
    uniforms.uCenterZ.value = -view.distance;
    uniforms.uTextEdge.value = view.textEdge / w * 2 - 1;
    uniforms.uTextSoft.value = L.textSoft / w * 2;
    uniforms.uEdgeFade.value = L.edgeFade / h * 2;
    uniforms.uHalf.value.set(w / 2, h / 2);
    uniforms.uPushRadius.value = Math.max(1, X.radius * radius);
    uniforms.uPush.value = X.push * radius;
  }

  // マウスの軌跡を進める。strength: 出現が済むまでは反応させない
  function updateTrail(dt, strength) {
    mouse.presence += ((mouse.inside ? 1 : 0) - mouse.presence) * (1 - Math.exp(-dt * X.fade));
    if (!mouse.inside && mouse.presence < 0.002) {
      mouse.presence = 0;
      mouse.placed = false;
      history.length = 0;
    }
    if (mouse.inside) {
      // canvas はページと一緒に動くので、止まっているマウスもスクロールで相対位置が変わる
      const rect = canvas.getBoundingClientRect();
      const tx = mouse.clientX - rect.left - view.w / 2;
      const ty = view.h / 2 - (mouse.clientY - rect.top);
      if (!mouse.placed) { mouse.x = tx; mouse.y = ty; mouse.placed = true; }
      const follow = 1 - Math.exp(-dt * X.follow);
      mouse.x += (tx - mouse.x) * follow;
      mouse.y += (ty - mouse.y) * follow;
    }

    // 一定間隔で現在位置を記録する。最も古い点は、押し出される時点でちょうど強さが 0 になる
    const interval = X.recover / (TRAIL - 1);
    mouse.clock += dt;
    if (mouse.clock >= interval) {
      mouse.clock %= interval;
      if (mouse.placed) history.unshift({ x: mouse.x, y: mouse.y, born: life, weight: mouse.presence });
      if (history.length > TRAIL - 1) history.pop();
    }

    trail[0].set(mouse.x, mouse.y, mouse.presence * strength);
    for (let i = 1; i < TRAIL; i++) {
      const point = history[i - 1];
      if (point) {
        const rest = Math.max(0, 1 - (life - point.born) / X.recover);
        trail[i].set(point.x, point.y, point.weight * rest * rest * strength);
      } else {
        trail[i].copy(trail[i - 1]); // まだ記録がない分は直前の点に重ねる
      }
    }
  }

  function draw() {
    if (destroyed) return;
    if (waiting) { renderer.clear(); return; }
    const I = CONFIG.intro;
    const appear = smooth(span(introT, I.appear));
    const expand = easeOut(span(introT, I.expand));
    const curl = easeInOut(span(introT, I.curl));
    const travel = fromOpening ? easeInOut(span(introT, I.travel)) : 1;
    const engage = smooth(span(introT, I.engage));
    const aux = smooth(span(introT, I.aux));

    // 中心：オープニングから続くときは、画面中央（＝点群の収束点）から定位置へ
    const rect = canvas.getBoundingClientRect();
    const startX = root.clientWidth / 2 - rect.left;
    const startY = window.innerHeight / 2 - rect.top;
    const scrollLag = isStatic ? 0 : (window.scrollY || 0) * CONFIG.parallax.scroll;
    const cx = lerp(startX, view.cx, travel) + pointer.x * CONFIG.parallax.shift[0] * engage;
    const cy = lerp(startY, view.cy + scrollLag, travel) + pointer.y * CONFIG.parallax.shift[1] * engage;
    const scale = view.radius * lerp(I.flatRadius / 2, 1, curl) * lerp(0.03, 1, expand);

    group.position.set(cx - view.w / 2, view.h / 2 - cy, 0);
    group.scale.setScalar(scale);
    group.rotation.set(
      M.tilt[0] * engage + pointer.y * CONFIG.parallax.rotate[1] * engage,
      pointer.x * CONFIG.parallax.rotate[0] * engage,
      M.tilt[1] * engage
    );

    // 波源：1 番目は極（円盤の中心）から出発し、ゆっくり球面上を移動する
    const d = engaged * F.drift;
    sources[0].set(Math.sin(d * 1.3) * 0.9, Math.sin(d * 0.9) * 0.6, Math.cos(d * 1.3)).normalize();
    sources[1].set(Math.cos(d * 0.8 + 2.1), Math.sin(d * 0.6 + 0.7) * 0.7, Math.sin(d * 0.8 + 2.1)).normalize();
    sources[2].set(Math.sin(d * 0.5 + 4.0) * 0.6, Math.cos(d * 0.7 + 1.0), Math.sin(d * 0.7 + 1.0)).normalize();
    uniforms.uSrcAmp.value.set(F.sources[0].amp, F.sources[1].amp * curl, F.sources[2].amp * curl);

    uniforms.uTime.value = life;
    uniforms.uCurl.value = curl;
    uniforms.uSpin.value = spin;
    uniforms.uTwist.value = F.twist * engage;
    uniforms.uAux.value = aux;
    uniforms.uAlpha.value = appear * view.opacity;
    uniforms.uRadius.value = scale;
    uniforms.uScanZ.value = Math.sin(engaged * M.scanSpeed) * M.scanRange;
    uniforms.uMask.value = travel;
    renderer.render(scene, camera);
  }

  function shouldRun() {
    return !destroyed && !isStatic && !waiting && visible && !document.hidden;
  }

  function frame(now) {
    rafId = 0;
    if (!shouldRun()) return;
    // 経過時間は「実際に描画できた時間」で積算する（復帰時に飛ばない）
    const dt = lastNow === null ? 0 : Math.min((now - lastNow) / 1000, 0.066);
    lastNow = now;

    const I = CONFIG.intro;
    introT += dt * (fromOpening ? 1 : I.directSpeed);
    const engage = smooth(span(introT, I.engage));
    life += dt;
    engaged += dt * engage;
    spin += M.spin * engage * dt;
    const follow = 1 - Math.exp(-dt * CONFIG.parallax.damping);
    pointer.x += (pointer.tx - pointer.x) * follow;
    pointer.y += (pointer.ty - pointer.y) * follow;
    updateTrail(dt, engage);

    // 重い端末では解像度を等倍に落とす
    if (!qualityChecked && dt > 0) {
      frames++;
      if (frames > 10) frameTimeSum += dt;
      if (frames === 40) {
        qualityChecked = true;
        if (frameTimeSum / 30 * 1000 > CONFIG.quality.slowFrameMs && maxPixelRatio > 1) {
          maxPixelRatio = 1;
          measure();
        }
      }
    }

    draw();
    rafId = window.requestAnimationFrame(frame);
  }

  function wake() {
    if (rafId || !shouldRun()) return;
    lastNow = null;
    rafId = window.requestAnimationFrame(frame);
  }

  // 静止画：出現を終えた状態を 1 枚だけ描く
  function drawStatic() {
    introT = 1e3;
    life = engaged = CONFIG.staticTime;
    spin = M.spin * CONFIG.staticTime;
    fromOpening = false;
    waiting = false;
    draw();
  }

  function start(viaOpening) {
    if (destroyed) return;
    waiting = false;
    if (isStatic) { drawStatic(); return; }
    fromOpening = viaOpening;
    introT = 0;
    life = engaged = spin = 0;
    history.length = 0;
    wake();
  }

  function hold() {
    waiting = true;
    window.cancelAnimationFrame(rafId);
    rafId = 0;
    draw();
  }

  /* ---------- イベント ---------- */
  function onResize() {
    measure();
    draw(); // サイズ変更で canvas が消去されるので、同じフレームのうちに描き直す
  }
  function onPointer(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    pointer.tx = clamp01(e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = clamp01(e.clientY / window.innerHeight) * 2 - 1;
    mouse.clientX = e.clientX;
    mouse.clientY = e.clientY;
    if (!mouse.inside) { // 画面に入ってきた：前回の位置から引きずらず、その場で立ち上げる
      mouse.inside = true;
      mouse.placed = false;
      mouse.presence = 0;
      history.length = 0;
    }
  }
  function onPointerGone() { mouse.inside = false; } // マウスが画面の外へ出た：粒子を元の形に戻す
  function onVisibility() { wake(); }
  function onOpeningStart() { hold(); }
  function onOpeningReveal() { start(true); }
  function onOpeningEnd() { if (waiting) start(false); }
  function onContextLost(e) { e.preventDefault(); window.cancelAnimationFrame(rafId); rafId = 0; }
  function onContextRestored() { measure(); if (isStatic) draw(); else wake(); }

  const resizeObserver = window.ResizeObserver ? new ResizeObserver(onResize) : null;
  if (resizeObserver) resizeObserver.observe(hero); else window.addEventListener('resize', onResize);
  // 画面外に出たら描画を止め、戻ったら再開する
  const viewObserver = window.IntersectionObserver ? new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    wake();
  }) : null;
  if (viewObserver) viewObserver.observe(canvas);
  if (!isStatic) {
    window.addEventListener('pointermove', onPointer, { passive: true });
    root.addEventListener('pointerleave', onPointerGone);
    window.addEventListener('blur', onPointerGone);
  }
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('opening:start', onOpeningStart);
  window.addEventListener('opening:reveal', onOpeningReveal);
  window.addEventListener('opening:end', onOpeningEnd);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  api.replay = () => start(false);
  api.destroy = () => {
    if (destroyed) return;
    destroyed = true;
    window.cancelAnimationFrame(rafId);
    if (resizeObserver) resizeObserver.disconnect(); else window.removeEventListener('resize', onResize);
    if (viewObserver) viewObserver.disconnect();
    window.removeEventListener('pointermove', onPointer);
    root.removeEventListener('pointerleave', onPointerGone);
    window.removeEventListener('blur', onPointerGone);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('opening:start', onOpeningStart);
    window.removeEventListener('opening:reveal', onOpeningReveal);
    window.removeEventListener('opening:end', onOpeningEnd);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  };

  /* ---------- 開始 ---------- */
  measure();
  const opening = window.OpeningAnimation;
  if (opening && opening.active && !opening.revealed) hold(); // REVEAL の合図を待つ
  else start(false);
  return true;
}

const api = { config: CONFIG, ready: null, replay() {}, destroy() {} };
window.HeroField = api;
api.ready = init().catch((err) => {
  if (isDevHost()) console.warn('[hero] 開始できませんでした:', err);
  return false;
});
