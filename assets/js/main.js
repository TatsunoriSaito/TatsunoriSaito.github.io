/* Tatsunori Saito — site behavior (vanilla JS, no dependencies) */
(function () {
  'use strict';

  var header = document.querySelector('.site-header');
  var nav = document.getElementById('site-nav');
  var toggle = document.querySelector('.nav-toggle');
  var root = document.documentElement;
  // Local preview sets .dev-motion on <html> (inline script in index.html): motion stays on
  // there, so it can be checked on a machine that asks for reduced motion.
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !root.classList.contains('dev-motion');

  /* ---------- Header border on scroll ---------- */
  function onScroll() {
    header.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile navigation ---------- */
  function setNav(open) {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', function () {
    setNav(toggle.getAttribute('aria-expanded') !== 'true');
  });
  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) setNav(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) {
      setNav(false);
      toggle.focus();
    }
  });
  document.addEventListener('click', function (e) {
    if (nav.classList.contains('is-open') && !header.contains(e.target)) setNav(false);
  });

  /* ---------- Scroll spy (active nav link) ---------- */
  // In-page links (#about …) follow their section. A link to another page can follow a
  // section of this one with data-section: “Publications” goes to publications.html but
  // lights up over the selected papers on the top page.
  function sectionOf(a) {
    var id = a.getAttribute('data-section') ||
      (a.getAttribute('href').charAt(0) === '#' ? a.getAttribute('href').slice(1) : '');
    return id ? document.getElementById(id) : null;
  }
  var links = Array.prototype.slice.call(nav.querySelectorAll('a')).filter(sectionOf);
  var sections = links.map(sectionOf);

  function updateActive() {
    if (!sections.length) return;   // a page without its own sections (publications.html)
    var offset = header.offsetHeight + window.innerHeight * 0.25;
    var current = sections[0];
    sections.forEach(function (s) {
      if (s.getBoundingClientRect().top - offset <= 0) current = s;
    });
    // At the very bottom of the page, highlight the last section.
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      current = sections[sections.length - 1];
    }
    links.forEach(function (a) {
      var active = sectionOf(a) === current;
      a.classList.toggle('is-active', active);
      if (active) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (!ticking) {
      window.requestAnimationFrame(function () { updateActive(); ticking = false; });
      ticking = true;
    }
  }, { passive: true });
  window.addEventListener('resize', updateActive);
  updateActive();

  /* ---------- Smooth scrolling for in-page links ---------- */
  // Header navigation, the brand, “View Publications”, “Back to top”: scroll to the target
  // instead of jumping. Done here rather than with CSS `scroll-behavior` alone, because
  // browsers ignore that property when the OS has animations turned off.
  var SCROLL = {
    duration: [500, 1200],       // ms: shortest and longest scroll
    perPixel: 0.2,               // ms added per pixel of distance
    respectReducedMotion: true   // false: animate even for visitors who asked for reduced motion
  };
  var animateScroll = !(SCROLL.respectReducedMotion && reduceMotion);
  var scrollRaf = 0;
  var cancelEvents = ['wheel', 'touchstart', 'mousedown', 'keydown'];

  // Where the browser itself would stop for this target (see scroll-padding-top in style.css).
  function destinationOf(target) {
    var pad = parseFloat(window.getComputedStyle(root).scrollPaddingTop);
    if (isNaN(pad)) pad = header.offsetHeight + 16;
    var y = target.getBoundingClientRect().top + window.scrollY - pad;
    return Math.max(0, Math.min(y, root.scrollHeight - window.innerHeight));
  }

  function stopScroll() {
    if (!scrollRaf) return;
    window.cancelAnimationFrame(scrollRaf);
    scrollRaf = 0;
    root.style.scrollBehavior = '';
    cancelEvents.forEach(function (type) { window.removeEventListener(type, onUserScroll, true); });
  }
  // The visitor takes over (wheel, touch, scrollbar, keys): let go at once.
  function onUserScroll(e) {
    if (e.type === 'keydown' && e.key === 'Tab') return;
    stopScroll();
  }

  function scrollToTarget(target, hash) {
    stopScroll();
    var from = window.scrollY;
    var distance = Math.abs(destinationOf(target) - from);
    var duration = Math.max(SCROLL.duration[0],
      Math.min(SCROLL.duration[0] + distance * SCROLL.perPixel, SCROLL.duration[1]));
    var startTime = 0;

    // Each step sets the position directly; CSS smooth scrolling must not animate it again.
    root.style.scrollBehavior = 'auto';
    cancelEvents.forEach(function (type) {
      window.addEventListener(type, onUserScroll, { capture: true, passive: true });
    });

    function step(now) {
      if (!startTime) startTime = now;
      var t = Math.min((now - startTime) / duration, 1);
      var eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      // Measured every frame, so a layout shift on the way does not spoil the landing.
      window.scrollTo(0, from + (destinationOf(target) - from) * eased);
      if (t < 1) {
        scrollRaf = window.requestAnimationFrame(step);
        return;
      }
      // Arrived: let the browser record the navigation (URL, history, focus starting point).
      // The page is already at the target, so this does not move it.
      if (window.location.hash !== hash) window.location.hash = hash;
      stopScroll();
    }
    scrollRaf = window.requestAnimationFrame(step);
  }

  document.addEventListener('click', function (e) {
    if (!animateScroll || e.defaultPrevented || e.button !== 0 ||
        e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = e.target.closest('a[href^="#"]');
    if (!link || link.classList.contains('skip-link')) return;
    var hash = link.getAttribute('href');
    if (hash.length < 2) return;
    var target = null;
    try { target = document.getElementById(decodeURIComponent(hash.slice(1))); } catch (err) { /* malformed hash */ }
    if (!target) return;
    e.preventDefault();
    scrollToTarget(target, hash);
  });

  /* ---------- Section headings: split into words for the typography reveal ---------- */
  // Each word gets a mask and rises from behind it when the heading scrolls into view.
  // The motion is CSS (“Typography reveal” in style.css), started by the .is-visible class
  // that the reveal observer below puts on .section-head. Words stay whole, so kerning
  // and line breaks are unchanged.
  if (!reduceMotion && 'IntersectionObserver' in window) {
    document.querySelectorAll('.section-head h2').forEach(function (heading) {
      if (heading.children.length) return; // plain text only
      var words = heading.textContent.trim().split(/\s+/);
      heading.textContent = '';
      words.forEach(function (word, i) {
        if (i) heading.appendChild(document.createTextNode(' '));
        var mask = document.createElement('span');
        var inner = document.createElement('span');
        mask.className = 'word';
        inner.className = 'word-inner';
        inner.style.setProperty('--i', i);
        inner.textContent = word;
        mask.appendChild(inner);
        heading.appendChild(mask);
      });
    });
  }

  /* ---------- Reveal on scroll ---------- */
  var reveals = document.querySelectorAll('.reveal');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Publications page: “First-authored only” ---------- */
  // Hides the other entries and updates every count of a category ([data-count="journal"] …).
  var firstBtn = document.querySelector('[data-filter-first]');
  if (firstBtn) {
    var categories = document.querySelectorAll('.pub-category');
    var firstOnly = false;

    var applyFirst = function () {
      categories.forEach(function (cat) {
        var n = 0;
        cat.querySelectorAll('.pub').forEach(function (pub) {
          var show = !firstOnly || pub.getAttribute('data-first') === 'true';
          pub.hidden = !show;
          pub.classList.toggle('is-first', show && n === 0);   // no rule above the first entry shown
          if (show) n++;
        });
        cat.hidden = n === 0;
        document.querySelectorAll('[data-count="' + cat.id + '"]').forEach(function (el) {
          el.textContent = n;
        });
      });
    };

    firstBtn.addEventListener('click', function () {
      firstOnly = !firstOnly;
      firstBtn.setAttribute('aria-pressed', String(firstOnly));
      applyFirst();
    });
  }

  /* ---------- BibTeX toggle + copy ---------- */
  document.querySelectorAll('.bib-toggle').forEach(function (btn) {
    var pre = btn.closest('.pub-main').querySelector('.bibtex');
    if (!pre) return;

    if (navigator.clipboard) {
      var copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'copy-btn';
      copy.textContent = 'Copy';
      copy.addEventListener('click', function () {
        navigator.clipboard.writeText(pre.querySelector('code').textContent).then(function () {
          copy.textContent = 'Copied';
          setTimeout(function () { copy.textContent = 'Copy'; }, 1500);
        });
      });
      pre.appendChild(copy);
    }

    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      pre.hidden = open;
    });
  });

  /* ---------- Demo videos: a still picture until the visitor starts them ---------- */
  document.querySelectorAll('.software-media video').forEach(function (video) {
    var play = document.createElement('button');
    play.type = 'button';
    play.className = 'software-play';
    play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>Play demo';
    video.controls = false;
    video.parentNode.appendChild(play);

    play.addEventListener('click', function () {
      play.hidden = true;
      video.controls = true;
      video.focus();
      video.play().catch(function () { /* the controls are there to try again */ });
    });
    // At the end: back to the still picture, except in full screen, where the button cannot be seen.
    video.addEventListener('ended', function () {
      if (document.fullscreenElement) return;
      var hadFocus = document.activeElement === video;
      video.controls = false;
      video.load();
      play.hidden = false;
      if (hadFocus) play.focus({ preventScroll: true });
    });
  });

  /* ---------- Research animation: plays while on screen, with a Play/Pause button ----------
     Without JS the browser's own controls stay. Visitors who ask for reduced motion see the still
     picture (poster) until they press Play; the local dev-motion switch plays it anyway. */
  document.querySelectorAll('[data-motion]').forEach(function (fig) {
    var video = fig.querySelector('video');
    var toggle = fig.querySelector('.motion-toggle');
    if (!video || !toggle) return;
    var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    var autoplayAllowed = function () {
      return !reduce.matches || document.documentElement.classList.contains('dev-motion');
    };
    var held = !autoplayAllowed();   // paused by the visitor (or by the reduced-motion setting)
    var onScreen = !('IntersectionObserver' in window);

    video.controls = false;
    toggle.hidden = false;

    var render = function () {
      var paused = video.paused;
      toggle.setAttribute('aria-pressed', String(paused));
      toggle.textContent = paused ? 'Play' : 'Pause';
      toggle.setAttribute('aria-label', (paused ? 'Play' : 'Pause') + ' the animation of Figure 2');
    };
    var update = function () {
      if (onScreen && !held && !document.hidden) {
        if (video.paused) {
          var p = video.play();
          if (p && p.catch) p.catch(function () { held = true; render(); });   // autoplay refused: wait for a press
        }
      } else if (!video.paused) {
        video.pause();
      }
    };
    var press = function () {
      held = !video.paused;
      if (!held) onScreen = true;   // it is being pressed, so it is on screen
      update();
    };

    toggle.addEventListener('click', press);
    video.addEventListener('click', press);
    video.addEventListener('play', render);
    video.addEventListener('pause', render);
    document.addEventListener('visibilitychange', update);
    if (reduce.addEventListener) {
      reduce.addEventListener('change', function () { if (!autoplayAllowed()) held = true; update(); });
    }
    if (!onScreen) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
        update();
      }, { threshold: 0.25 }).observe(video);
    }
    render();
    update();
  });

  /* ---------- Email (assembled at runtime to deter scrapers) ---------- */
  document.querySelectorAll('.email-link').forEach(function (a) {
    var addr = a.getAttribute('data-user') + '@' + a.getAttribute('data-domain');
    a.href = 'mailto:' + addr;
    a.textContent = addr;
  });

  /* ---------- Footer year ---------- */
  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
