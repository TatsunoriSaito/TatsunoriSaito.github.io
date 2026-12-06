/* Tatsunori Saito — Scroll progress indicator “Range Scale”
 * (vanilla JS + SVG, no dependencies)
 *
 * 画面右端に置く、レーダの距離目盛りを模したスクロール位置の表示。
 *
 *   目盛り   極細の垂直線と等間隔の目盛り（上端 0.00 〜 下端 1.00）
 *   現在位置 小さな白い点と、正規化した数値（等幅フォント）
 *   波形     スクロールしている間だけ、点の近くで線が受信信号のように揺れる。
 *            振幅はスクロールの速さに比例し、止まると滑らかに減衰する
 *
 *   描画の停止  波形が収まったら requestAnimationFrame を止める（静止中は何も描かない）
 *   動きの抑制  prefers-reduced-motion が有効なら波形は出さず、点と数値だけを動かす
 *               （localhost では確認のため動かす。index.html の dev-motion を参照）
 *   表示条件    画面幅が狭いときは CSS で非表示にし、処理も行わない（CONFIG.mediaQuery）
 *
 * 見た目の寸法は style.css の「Scroll scale」、動きは下の CONFIG で調整する。
 * 無効にするには index.html の <script> を 1 行消すだけでよい。
 */
(function () {
  'use strict';

  /* ======================================================================
     設定値（長さは px、時間は秒）
     ====================================================================== */
  var CONFIG = {
    mediaQuery: '(min-width: 1200px)', // これより狭い画面では表示しない（style.css と合わせる）
    axisX: 30,                 // 垂直線の x 座標（SVG の左端から）
    padding: 8,                // 線の上下の余白
    ticks: 20,                 // 目盛りの分割数（0.05 刻み）
    majorEvery: 5,             // 何本ごとに長い目盛りにするか（0.25 刻み）
    tickLength: [4, 8, 12],    // 目盛りの長さ：通常, 長い目盛り, 両端
    wave: {
      amplitude: 5,            // 最大の振れ幅
      fullSpeed: 2600,         // この速さ（px/秒）で振幅が最大になる
      reach: 34,               // 波形が広がる範囲（点からの距離の目安）
      wavelength: 26,          // 波長
      speed: 16,               // 波が線に沿って流れる速さ（rad/秒）
      attack: 14,              // 立ち上がりの速さ（大きいほど速い）
      decay: 3.2,              // 減衰の速さ（大きいほど速い）
      step: 2                  // 波形を描く点の間隔
    }
  };

  var root = document.documentElement;
  var media = window.matchMedia(CONFIG.mediaQuery);
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !root.classList.contains('dev-motion');
  var SVG_NS = 'http://www.w3.org/2000/svg';

  /* ---------- 要素 ---------- */
  function svgEl(name, cls) {
    var el = document.createElementNS(SVG_NS, name);
    el.setAttribute('class', cls);
    return el;
  }
  var wrap = document.createElement('div');
  wrap.className = 'scroll-scale';
  wrap.setAttribute('aria-hidden', 'true');
  var svg = svgEl('svg', 'scroll-scale-svg');
  var ticks = svgEl('path', 'scroll-scale-ticks');
  var axis = svgEl('path', 'scroll-scale-axis');
  var dot = svgEl('circle', 'scroll-scale-dot');
  dot.setAttribute('r', '2.5');
  dot.setAttribute('cx', CONFIG.axisX);
  svg.appendChild(ticks);
  svg.appendChild(axis);
  svg.appendChild(dot);
  var readout = document.createElement('span');
  readout.className = 'scroll-scale-value';
  wrap.appendChild(svg);
  wrap.appendChild(readout);

  /* ---------- 状態 ---------- */
  var height = 0;          // 表示の高さ
  var progress = 0;        // 0..1
  var lastY = 0, lastNow = 0, lastScrollAt = 0;
  var amp = 0;             // 現在の振幅 0..1
  var target = 0;          // スクロール速度から決まる振幅の目標
  var phase = 0;
  var rafId = 0;
  var shownValue = '';

  function yOf(p) { return CONFIG.padding + p * (height - CONFIG.padding * 2); }

  function readProgress() {
    var max = root.scrollHeight - window.innerHeight;
    progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  }

  function layout() {
    height = wrap.clientHeight;
    if (!height) return;
    svg.setAttribute('viewBox', '0 0 40 ' + height);
    var d = '', x = CONFIG.axisX, L = CONFIG.tickLength;
    for (var i = 0; i <= CONFIG.ticks; i++) {
      var len = i === 0 || i === CONFIG.ticks ? L[2] : i % CONFIG.majorEvery === 0 ? L[1] : L[0];
      var y = Math.round(yOf(i / CONFIG.ticks)) + 0.5; // 0.5 ずらして 1px の線をにじませない
      d += 'M' + (x - len) + ' ' + y + 'H' + x;
    }
    ticks.setAttribute('d', d);
    render();
  }

  // 点・数値・線（振幅があれば点の近くだけ波形にする）を描く
  function render() {
    var x = CONFIG.axisX, y = yOf(progress), W = CONFIG.wave;
    var top = CONFIG.padding, bottom = height - CONFIG.padding;
    var d = 'M' + x + ' ' + top;
    if (amp > 0.004) {
      var span = W.reach * 2.4, k = Math.PI * 2 / W.wavelength;
      var from = Math.max(top, y - span), to = Math.min(bottom, y + span);
      d += 'V' + from.toFixed(1);
      for (var py = from; py <= to; py += W.step) {
        var dy = py - y;
        var envelope = Math.exp(-(dy * dy) / (W.reach * W.reach));
        // 主成分に弱い高調波を重ねて、単純な正弦波ではなく受信信号らしい形にする
        var s = Math.sin(k * dy - phase) + 0.35 * Math.sin(k * 2.3 * dy + phase * 1.6);
        d += 'L' + (x + W.amplitude * amp * envelope * s).toFixed(2) + ' ' + py.toFixed(1);
      }
      d += 'L' + x + ' ' + to.toFixed(1);
    }
    d += 'V' + bottom;
    axis.setAttribute('d', d);
    dot.setAttribute('cy', y.toFixed(1));
    readout.style.transform = 'translateY(' + y.toFixed(1) + 'px) translateY(-50%)';
    var value = progress.toFixed(2);
    if (value !== shownValue) { readout.textContent = shownValue = value; }
  }

  function frame(now) {
    rafId = 0;
    var dt = Math.min((now - lastNow) / 1000, 0.066);
    lastNow = now;
    var y = window.scrollY;
    readProgress();
    if (dt > 0) {
      var speed = (y - lastY) / dt;
      target = Math.min(1, Math.abs(speed) / CONFIG.wave.fullSpeed);
      // 立ち上がりは速く、減衰はゆっくり
      var rate = target > amp ? CONFIG.wave.attack : CONFIG.wave.decay;
      amp += (target - amp) * (1 - Math.exp(-dt * rate));
      phase += dt * CONFIG.wave.speed * (speed < 0 ? -1 : 1);
    }
    lastY = y;
    if (amp < 0.004 && now - lastScrollAt > 160) amp = 0; // 収まった：直線に戻して止める
    render();
    if (amp > 0) rafId = window.requestAnimationFrame(frame);
  }

  function onScroll() {
    if (!media.matches) return;
    lastScrollAt = window.performance.now();
    if (reduced) { // 波形なし：点と数値だけを 1 フレームに 1 回更新する
      if (!rafId) rafId = window.requestAnimationFrame(function () { rafId = 0; readProgress(); render(); });
      return;
    }
    if (!rafId) {
      if (amp === 0) { lastNow = lastScrollAt; amp = 0.005; } // 再開：最初のフレームは経過時間 0 として扱う
      rafId = window.requestAnimationFrame(frame);
    }
  }

  function refresh() {
    if (!media.matches) return;
    lastY = window.scrollY;
    readProgress();
    layout();
  }

  function init() {
    document.body.appendChild(wrap);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', refresh);
    window.addEventListener('load', refresh); // 画像の読み込みでページの高さが変わる
    if (media.addEventListener) media.addEventListener('change', refresh);
    refresh();
  }

  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init);
})();
