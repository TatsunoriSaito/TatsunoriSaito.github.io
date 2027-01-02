# TatsunoriSaito.github.io

Personal academic website of **Tatsunori Saito** (Ph.D. Student, Keio University), served by GitHub Pages at <https://tatsunorisaito.github.io/>.

Plain static HTML/CSS/JS — no build step. The only dependency is a vendored copy of Three.js
for the hero background.

## Structure

```
index.html                  Top page: Home, News, About, Research (with figures), selected Publications, Software, CV, Contact
publications.html           Full publication list by category (journal, international, domestic)
404.html                    Not-found page
assets/css/style.css        Styles (design tokens at the top: colors, fonts, spacing)
assets/js/main.js           Mobile nav, scroll spy, smooth scrolling for in-page links, reveal and heading animation, “First-authored only” toggle, BibTeX copy, demo videos, research animation
assets/js/opening.js        Opening film (WebGL, self-contained; settings in CONFIG at the top)
assets/js/hero.js           Hero background: 3D particle sphere (Three.js + GLSL; settings in CONFIG at the top)
assets/js/scroll-scale.js   Scroll progress indicator at the right edge (SVG; settings in CONFIG at the top)
assets/vendor/three/        Three.js r185, unmodified official build (MIT) — used only by hero.js
assets/img/                 favicon.svg, profile-placeholder.svg, og-image.png (social preview), software/ (demos),
                            research/ (Research figures and the still of the animation)
assets/video/                Research animation (WebM and MP4, silent)
assets/cv/                  Tatsunori_Saito_CV.pdf (placeholder)
robots.txt, sitemap.xml     SEO
.nojekyll                   Serve files as-is (skip Jekyll)
```

## Filling in placeholders

Search `index.html` for `TODO` and `[` / `20XX` / `YOUR_`. In particular:

| What | Where |
| --- | --- |
| Google Scholar / ORCID / LinkedIn URLs | Hero social links, Contact → Profiles, and the JSON-LD `sameAs` block in `<head>` |
| Profile photo | Add `assets/img/profile.jpg` (square, ≥ 600 px) and update the `<img>` in the hero |
| Email | `data-user` / `data-domain` on `.email-link` in Contact (assembled by JS to deter scrapers) |
| Lab, advisor, degree years | About and CV sections |
| News | `#news` list, newest first |
| Publications | `publications.html`, and the selected papers in `#publications` of `index.html` — see below |
| CV PDF | Replace `assets/cv/Tatsunori_Saito_CV.pdf` (keep the filename or update both links) |

### Adding a publication

The full list is in `publications.html`, one `<section class="pub-category">` per category
(`#journal`, `#international`, `#domestic`), newest first. Copy an entry to the top of its category
and give it the next number: the newest journal paper after J3 is J4, and so on. Numbers are never
reused, so existing ones do not change.

```html
<li class="pub" data-type="international" data-first="true">   <!-- journal | international | domestic -->
  <p class="pub-id"><span class="pub-key">C16</span><span class="pub-year">2027</span></p>
  <div class="pub-main">
    <p class="pub-title">Paper title</p>
    <p class="pub-authors"><span class="me">Tatsunori Saito</span>, Coauthor, and Tomoaki Ohtsuki</p>
    <p class="pub-venue"><em>Conference name</em>, City, Country, Month 2027.</p>
    <p class="pub-links">
      <a href="https://doi.org/..." class="pub-link" target="_blank" rel="noopener">DOI</a>
    </p>
  </div>
</li>
```

- `data-first="true"` marks first-authored papers (used by the “First-authored only” toggle).
- Update the counts by hand: the number after the category in `.pub-index` and in `.pub-category-count`
  (both carry `data-count="…"`; the toggle recomputes them, but the page shows the written numbers first).
- Japanese entries: add `lang="ja"` to the `<li>`.
- Optional extras: `<span class="pub-status">Under review</span>` after the title, `<p class="pub-award">…</p>` for an
  award, and a `BibTeX` button with `<pre class="bibtex" hidden><code>…</code></pre>` (see J2).
- **Top page.** `#publications` in `index.html` shows two or three selected papers in the same format; the label is the
  type (“Journal”, “Conference”) instead of the number. Copy an entry from `publications.html` to change them.

### Research figures

The two figures in `#research` are drawn from real data; nothing in them is invented. The scripts and data that
make them are kept outside this repository.

- **Figure 1** (`assets/img/research/vital-signs.svg`; `vital-signs-narrow.svg` for screens up to 720 px): an
  excerpt of a radar recording from Schellenberger et al., *Scientific Data* 2020
  ([dataset](https://doi.org/10.6084/m9.figshare.12186516), CC BY 4.0).
- **Figure 2** (`assets/video/pose-lunge.webm` and `.mp4`, still `assets/img/research/pose-lunge-poster.webp`):
  adapted from mmRadPose (Engel et al., 2025, [dataset](https://doi.org/10.5281/zenodo.14738837), CC BY-SA 4.0).
  Because of the ShareAlike term, these three files are shared under CC BY-SA 4.0 as well.
- Both licenses require the credit in the caption: keep it when a caption is changed.
- Labels, color bar, legend and the Play/Pause button of Figure 2 are HTML (`.motion-*` in `style.css`).
  `main.js` plays the video only while it is on screen and the tab is visible; visitors who ask for reduced
  motion see the still picture until they press Play. Without JS, the browser's own controls are shown instead.

### Adding software

Copy the `<article class="software">` in `#software`, newest first, and give its `<h3>` an `id` of its own (used by
`aria-labelledby`). Keep the summary to two or three sentences, and state only what the released version does.

- The `<figure class="software-figure">` is optional; without it the text takes the full width. It holds an `<img>` or a
  `<video>` (16:9) inside `<div class="software-media">`.
- Videos never start by themselves: `main.js` shows the `poster` with a “Play demo” button and turns on the browser's
  controls when it is pressed. Use a short, silent H.264 file with `preload="none"`, so that it is loaded only on demand.
- The demo of Manim Studio is `docs/images/demo.gif` of its repository, converted to MP4.

### Colors

The palette is monochrome (near-white background, same `#fafafa` as the opening). One accent color
is reserved for things that must be found at a glance: links, keyboard focus, the current
navigation item, publication links, the “First-authored only” toggle, awards, and the measured
signals in the research figures. Everything else is told apart by brightness.

There are no boxes or cards: content is set in columns and separated by hairline rules, and each
section heading sits under a rule across the page.

To change the accent, edit `--accent`, `--accent-hover`, `--accent-soft`, and `--accent-line`
at the top of `assets/css/style.css`. Printing uses a plain white palette.

## Opening animation

**Currently turned off:** its `<script>` tag in the `<head>` of `index.html` is commented
out. Restore the tag to turn it back on; everything below applies once it is loaded.

`assets/js/opening.js` plays a ~3 s opening film, “From signal to intelligence”, on the first
visit of a browser session: a scan line acquires a noisy waveform (**Acquire**), the waveform
unfolds into a 3D point cloud — it is the cross-section of a radial wave (**Reconstruct**),
the cloud converges into the “TS.” logo (**Identify**), and the logo travels to the header
while the hero elements rise in sequence (**Reveal**).

It is one self-contained file (vanilla JS + WebGL/GLSL, no libraries), loaded by a single
`<script>` tag in the `<head>` of `index.html`; remove that tag to disable it entirely.

- **Tuning:** edit `CONFIG` at the top of the file — colors, particle counts, timing of every
  phase, camera angle, wave shape, typography, and the order in which hero elements appear
  (`reveal.sequence`).
- **Coupling with the page:** `colors.background` must equal `--bg` in `style.css`, and the
  logo lands on `.site-header .brand-mark`, which is typeset identically (Inter 600,
  `letter-spacing: -0.045em`). Change them together.
- **When it plays:** once per session (`sessionStorage`), never when the visitor has
  `prefers-reduced-motion` enabled. Any click, key press, or scroll skips it.
- **Performance:** particles are animated entirely in the vertex shader. Narrow screens get
  fewer particles and a lower pixel ratio, slow devices are downgraded automatically, and
  without WebGL only the typography and the page transition play. All GPU resources and
  listeners are released when it ends.
- **Development:** on `localhost` / `file://` it plays on every load, even with reduced
  motion enabled. On any host, `?opening=play` forces it and `?opening=off` disables it.
  From the console, `OpeningAnimation.play()` replays it without reloading.

## Hero background

`assets/js/hero.js` draws a slowly rotating particle sphere behind the hero, centered on the
portrait (on phones: half off the right edge, dimmed). It is an ES module that imports the
vendored Three.js on demand, so it never blocks the page; without WebGL2 nothing is loaded
or drawn.

- **What it shows:** particles on a Fibonacci lattice. Waves travelling from moving sources
  on the sphere interfere; the result drives both the radial relief and the brightness. A
  latitude ring scans pole to pole, a smaller core counter-rotates, and two orbits circle it.
- **Link with the opening:** `opening.js` dispatches `opening:reveal` on `window`. The sphere
  then opens as a flat disc at the point where the opening's point cloud converged, curls up
  into a sphere (an area-preserving map), and moves to its place. Without the opening it
  opens in place.
- **Mouse:** particles move away from the pointer and close back in about 0.6 s after it
  has passed (the pointer's recent path is sent to the shader as a polyline). Mouse only;
  touch does nothing.
- **Tuning:** edit `CONFIG` at the top of the file — particle counts, placement and size,
  brightness, wave sources, rotation, parallax, the mouse reaction (`interact`), and the
  timing of the entrance.
- **Behavior:** drawing stops while the hero is off screen or the tab is hidden. With
  `prefers-reduced-motion` it draws a single still frame (on `localhost` it animates anyway).
  `?hero=off` disables it, `?hero=static` forces the still frame, `?hero=play` forces motion.
- **Updating Three.js:** replace the two files in `assets/vendor/three/` with
  `build/three.module.min.js` and `build/three.core.min.js` from the npm package `three`.

## Scroll animations

Blocks with the class `reveal` fade in when they scroll into view. Section headers
(`.section-head`) get a typographic sequence instead: the rule above the heading draws from the
left, the title rises word by word from behind a mask, then the intro text follows. `main.js` wraps the words;
the motion and its timing are CSS (“Typography reveal” in `style.css`).

Visitors whose OS asks for reduced motion get no scroll animation, no smooth scrolling, a
still hero background, and no opening. On `localhost` the inline script in `index.html` adds
`dev-motion` to `<html>`, which keeps all of it on so it can be checked on any machine.

## Scroll progress indicator

`assets/js/scroll-scale.js` adds a radar range scale 26 px from the right edge: a hairline
with ticks every 0.05, a dot at the current position, and the progress as a number
from 0.00 to 1.00. While the page scrolls, the line near the dot ripples like a received
signal; the amplitude follows the scroll speed and decays when scrolling stops, after which
nothing is drawn until the next scroll.

It is shown on screens at least 1200 px wide (the query is in both `CONFIG.mediaQuery` and
“Scroll scale” in `style.css`), never receives clicks, and leaves the native scrollbar alone.
With reduced motion only the dot and the number move. Remove its `<script>` tag in
`index.html` to disable it.

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Open the site through this server, not as a `file://` URL: browsers do not load ES modules
(the hero background) from local files.

Browsers keep CSS and JS in their cache, and a normal reload does not always fetch them
again. If a change does not show up, reload with Ctrl+Shift+R (Cmd+Shift+R on macOS). The
`?v=…` on the stylesheet and script URLs in `index.html` and `404.html` does the same for
visitors: bump it when you change `style.css` or a script.

## Private analytics

Pageview collection uses GoatCounter through `assets/js/analytics.js` on the home
and 404 pages. Collection is disabled until `endpoint` is configured, and only
runs on `tatsunorisaito.github.io`, so local previews do not send visits.

1. Register a site at https://www.goatcounter.com/.
2. In GoatCounter settings, restrict **Dashboard viewable by** to logged-in users
   and leave **Allow adding visitor counts on your website** disabled. Dashboard
   privacy is enforced by GoatCounter, not by this repository.
3. Set `endpoint` in `assets/js/analytics.js` to the registered site's
   `https://YOURCODE.goatcounter.com/count` URL, then commit and push.
4. Visit the published website and check for the visit in the signed-in
   dashboard. In a signed-out browser, verify that the dashboard does not expose
   statistics.

The collection URL is public; never commit passwords, API keys, or dashboard
secret tokens. No visitor counter is displayed on the website. Page paths are
recorded without query strings or fragments. Ad blockers may prevent counting;
visits before setup cannot be recovered by this integration.
