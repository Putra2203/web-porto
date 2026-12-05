<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/masthead-night.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/masthead-day.svg" />
    <img src="./docs/masthead-day.svg" alt="Erdin Putra — Every build live. None of it boilerplate." width="100%" />
  </picture>
</p>

<p align="center">
  <sub>
    <strong>PRINTED IN THE BROWSER</strong> &nbsp;·&nbsp;
    <code>Astro 5 SSG</code> &nbsp;·&nbsp;
    <code>TypeScript</code> &nbsp;·&nbsp;
    <code>Vanilla WebGL2 (14 GLSL ES 3.00 shaders)</code> &nbsp;·&nbsp;
    <code>Lenis</code> &nbsp;·&nbsp;
    <code>Zero Three.js</code> &nbsp;·&nbsp;
    <code>Zero GSAP</code>
  </sub>
</p>

<p align="center">
  <a href="https://www.linkedin.com/in/erdinpurwaputra">LinkedIn ↗</a> &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="mailto:erdin22xii@gmail.com">erdin22xii@gmail.com</a> &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#index--nine-routes-one-continuous-roll">Index ☞</a> &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#the-five-webgl2-engines">WebGL2 Press ☞</a> &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#setting-type-locally">Quick Start ☞</a>
</p>

---

> **JAKARTA, 2026.** — *This portfolio for **Erdin Purwa Putra** (Full Stack Engineer at Bigmove Intelligent) is typeset and printed like a physical broadsheet newspaper running on one continuous web press. Five custom WebGL2 engines rasterize the live DOM onto dynamic texture plates, wrap it over lit steel rollers with shutter motion blur and bokeh depth of field, fold it along the crease, ink halftone illustrations at 45°/75° with 26% newsprint dot gain, and let readers cut words out with 3D metallic scissors or set puzzles in cast metal type.*

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/preview-press-night.jpg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/preview-press-day.jpg" />
    <img src="./docs/preview-press-day.jpg" alt="Opening Press Run — 3D WebGL2 flying web press at 14,000 copies an hour" width="100%" />
  </picture>
  <br />
  <sub><em>Fig. 1 — Opening Press Run (<code>?at=0.35</code>). Automatically switches between <strong>Day</strong> and <strong>Night</strong> edition with your GitHub theme. Cruises at 16,200 copies an hour with 16-tap shutter smear, 20-tap Fibonacci bokeh DoF, and Catmull-Rom camera sweep before landing 1:1 on the live DOM.</em></sub>
</p>

<br />

<table>
  <tr>
    <td width="33.3%" align="center" valign="top">
      <img src="./docs/preview-folded.jpg" alt="Cut and fold 3D broadsheet intro variant" width="100%" />
      <br />
      <sub><strong>FIG. 2 · CUT &amp; FOLD</strong><br /><code>?intro=folded&amp;at=0.86</code> — 24-segment hinged broadsheet folding along the central crease.</sub>
    </td>
    <td width="33.3%" align="center" valign="top">
      <img src="./docs/preview-deck.jpg" alt="Scroll-driven 3D press deck descent between Craft and Career" width="100%" />
      <br />
      <sub><strong>FIG. 3 · DECK DESCENT</strong><br /><code>Craft → Career</code> — Scroll-locked descent over the lower press shelf carrying prior pages.</sub>
    </td>
    <td width="33.3%" align="center" valign="top">
      <img src="./docs/preview-pressline.jpg" alt="Scroll-driven 3D press line travel between Puzzles and Colophon" width="100%" />
      <br />
      <sub><strong>FIG. 4 · PRESS LINE TRAVEL</strong><br /><code>Puzzles → Colophon</code> — Oblique camera ride past every page already read on the roll.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/cutline-night.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/cutline-day.svg" />
    <img src="./docs/cutline-day.svg" alt="" width="100%" />
  </picture>
</p>

## Index — Nine Routes, One Continuous Roll

Seven broadsheet sections stitch seamlessly into **one continuous vertical web** via lazy prefetching and silent `history.replaceState` URL updates when crossing each cutline, alongside two standalone editions (`/404.html` and `/design/`).

| Plate | Page | Route | Headline | Signature Motion & Interaction |
| :---: | :--- | :--- | :--- | :--- |
| **K** | Front page | `/` | *Full-stack systems, built to run daily* | 3.6s Opening Press Run, 56% crease masthead, 3D over-the-fold press-room unfold (`ω=13/34` spring), 7s idle peek nudge, Droste hero halftone |
| **C** | Page 2 | `/works/` | *Six platforms shipped across five teams* | Top & bottom 10-strip 3D CSS rollers with SVG `#reel-smear` vertical motion blur; **Hybrid Halftone Loupe** revealing crisp full-color UI artwork + modal |
| **M** | Page 3 | `/craft/` | *Frontend craft meets resilient backend* | Five scroll-triggered *Obey-the-Marks* editorial transformations + interactive **Blue Pencil Desk** (`pencil-draw` SVG paths rewriting live semantic HTML) |
| **Y** | Page 4 | `/career/` | *Five teams, from Semarang to Jakarta* | Preceded by 3D **Deck Descent** (`pressrun="over"`), GPU-composited yellow metal **leading strips** sliding & wiping between roles, interactive leading desk |
| **C+M** | Page 5 | `/contact/` | *Cut a project brief out of this paper* | Preceded by scroll-driven **3D WebGL2 scissors cutline snip**; live 3D metallic scissors cursor, jagged cutout holes, tilted paper slips, clipboard + `mailto:` coupon stamped `SENT` |
| **C+Y** | Back page | `/puzzles/` | *Sudoku, crossword, and Spot the typo* | Verified 9×9 Sudoku, 3× 5×5 crosswords, Spot-the-Typo proofs, `Passed for press` rubber stamp, and **3D Metal Type Composing Stone** (*Set it in metal*) |
| **M+Y** | Last page | `/colophon/` | *How this portfolio is printed in a browser* | Preceded by 3D **Press Line Travel** (`pressrun="line"`), **Pied Type** gravity letters + sandpile avalanche automaton, and **Last Copy** cut/fold → `/404.html` texture handoff |
| **—** | Spiked | `/404.html` | *Story spiked* | Interactive 3D WebGL2 crumpled newspaper balls with faceted creases, steel spike, ambient shadows, and live throw handoff from Colophon |
| **—** | Proof | `/design/` | *Proof sheet & press controls* | Day/Night process ink swatches, 9 live interactive motion studies, grid lattice debug toggle, dot-pitch & page-turn Proofer controls |

### Selected Platforms Featured on Page 2

1. **All-in-One Multi-Storefront Marketplace** — *Bigmove Intelligent* (Next.js, Laravel, CRM, Affiliate Engine)
2. **Umrah Travel Booking Platform** — *Bigmove Intelligent* (Next.js, Laravel, end-to-end bookings & back-office)
3. **WIMAS — Warehouse Inventory Management** — *Balai Monitoring Kelas 1 Semarang, Komdigi*
4. **TikTok Analytics Reporting Tool** — *Techarea Indonesia* (Next.js, Laravel)
5. **Retail Store Performance Dashboard** — *Techarea Indonesia* (Next.js)
6. **RMO 2024 Event & Registration Platform** — *Fakultas Kesehatan UNIMUS*

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/cutline-night.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/cutline-day.svg" />
    <img src="./docs/cutline-day.svg" alt="" width="100%" />
  </picture>
</p>

## The Five WebGL2 Engines

Built from scratch in **TypeScript + GLSL ES 3.00** with **zero external 3D or animation libraries** (only 2 runtime dependencies: `astro` and `lenis`). Client bundle compiles to **`~231 kB` (`~79.6 kB` gzipped)** across all 9 pages.

```mermaid
flowchart LR
  DOM["Live Laid-Out DOM<br/>(Astro 5 SSG + Fonts)"] --> Plate["DOM-to-Canvas Plating Engine<br/>(src/engine/core/plating.ts)"]
  HT["Halftone 45°/75° Screen<br/>+ Hybrid Color Loupe"] --> DOM
  Plate --> Press["#1 Web Printing Press<br/>(press.ts · 4 shaders)"]
  Plate --> Fold["#3 Over-the-Fold Unfold<br/>(fold.ts · 2 shaders)"]
  Plate --> Spike["#4 Crumpled Paper & Spike<br/>(spike.ts · 4 shaders)"]
  Sciss["#2 3D Metallic Scissors<br/>(scissors.ts · 2 shaders)"] --> Cut["Cutline Snip &amp; Cursor"]
  Glyph["Glyph Atlas Canvas"] --> Stone["#5 Metal Type Composing Stone<br/>(stone.ts · 2 shaders)"]
  Press --> Post["20-Tap Fibonacci Bokeh DoF<br/>+ Film Grading + Grain"]
```

| # | Engine | Module | Shaders | Highlights |
| :-: | :--- | :--- | :-: | :--- |
| **1** | **Web Printing Press** | [`press.ts`](src/engine/webgl/press.ts) + [`press-choreo.ts`](src/engine/webgl/press-choreo.ts) + [`pressview.ts`](src/engine/webgl/pressview.ts) | 4 | 4-material scene (paper w/ 16-tap shutter smear, brushed steel rollers w/ dual overhead lamp pools & spinning seam, cast frame, lit floor) + 20-tap golden-angle bokeh DoF post-process. Powers Opening Press Run, interactive `PRESS view`, Page Turn, `over` Deck Descent, and `line` Press Line Travel (with progressive 1-page/frame pre-plating). |
| **2** | **3D Steel Scissors** | [`scissors.ts`](src/engine/webgl/scissors.ts) | 2 | Articulated metallic blades with beveled highlights, pivot screw tracking, drop shadow; drives both the `Career → Contact` scroll cutline snip and the live `/contact/` pointer cursor. |
| **3** | **Over-the-Fold Sheet** | [`fold.ts`](src/engine/webgl/fold.ts) | 2 | Default press-room unfold (critically damped spring, live `texSubImage2D` mipmap halftone patching, 3D ray-plane pointer projection so the loupe works straight through WebGL) + `?fold=plain` 24-segment hinged shader. |
| **4** | **404 Spiked Basket** | [`spike.ts`](src/engine/webgl/spike.ts) | 4 | Procedural crumpled paper balls with faceted crease normals, ambient shadows, metallic spike, drag/read inspection card, and seamless live texture throw handoff from Colophon. |
| **5** | **Composing Stone** | [`stone.ts`](src/engine/webgl/stone.ts) | 2 | Hardware MSAA 3D cast-metal type board for Sudoku & Crossword with dynamic glyph atlas, brayer roller inking pass, and proof-pull preview. |

Plus **19 CSS `@keyframes`** in [`animations.css`](src/styles/animations.css) covering CMYK registration crosshair drift, 3-pass headline registration, word-by-word ink block stamping (`.inking`), decorative slab/leadbar arrivals, scroll-velocity CMYK misregistration (`--slip`), and full `prefers-reduced-motion` / `Motion OFF` kill-switch support.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/cutline-night.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/cutline-day.svg" />
    <img src="./docs/cutline-day.svg" alt="" width="100%" />
  </picture>
</p>

## Proof Sheet — Halftone, Ink & Typography

### Dual-Edition CMYK Process Tokens

| Token | Day Edition (`multiply`) | Night Edition (`screen`) | Role |
| :--- | :--- | :--- | :--- |
| `--paper` | `#eeeae3` | `#252628` | Broadsheet newsprint stock |
| `--paper-shade` | `#e1dcd3` | `#303134` | Folded crease & panel ground |
| `--ink` | `#2d2926` | `#e0dcd3` | Key (`K`) black / warm press ink |
| `--ink-soft` | `#58544e` | `#a9a59d` | Secondary body & halftone `K` plate |
| `--rule` | `#92908b` | `#5c5b58` | Column hairlines & cutlines |
| `--cyan` | `#2295b7` | `#62bddb` | Cyan (`C`) process plate |
| `--magenta` | `#c45f86` | `#e791ad` | Magenta (`M`) process plate |
| `--yellow` | `#d4c14f` | `#e4d265` | Yellow (`Y`) process plate |

### Halftone Math & Hybrid Loupe

- **Screen angles:** `45°` key plate (`K`) + `75°` duotone process plate (`C` / `M` / `Y`).
- **Newsprint dot gain (26%):** `v' = v + 1.04 · v · (1 - v)` simulating ink spread into uncoated stock.
- **Hybrid Magnifying Loupe:** Resting project thumbnails render in crisp duotone halftone; hovering tracks a lerped printer's loupe (`0.3` smoothing) that reveals **sharp full-color UI artwork** inside the glass. Clicking opens a full-color case-brief modal. Editorial drawings swap to a `2×` finer dot screen inside the loupe.
- **16 procedural drawings** + 6 high-resolution full-color UI plates (with drop-in image override support).

### Open-Source Editorial Type Stack

| Voice | Typeface | Weight / Role |
| :--- | :--- | :--- |
| **Masthead** | `Playfair Display` | 700–800 · Split across `--mast-crease: 56%` with physical fold offset |
| **Headlines** | `Instrument Serif` | 400 · Auto-fitted across columns via `copyfit.ts` |
| **Body Copy** | `Newsreader` | 400–700 · Optical-sized editorial prose |
| **Agate / UI** | `Barlow Condensed` | 500–700 · Tabular numerals, labels, slug bar & ruler |

### Responsive Formats

- **Broadsheet** (`≥ 1200px`): 6 columns · `1.5rem` gutter · `3rem` margin
- **Berliner** (`768px – 1199px`): 4 columns · `1.25rem` gutter · `2rem` margin
- **Pocket** (`≤ 767px`): 2 columns · `1rem` gutter · `1rem` margin

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/cutline-night.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/cutline-day.svg" />
    <img src="./docs/cutline-day.svg" alt="" width="100%" />
  </picture>
</p>

## Query Flags & Press Controls

Append any of these parameters to inspect shaders, replay openings, or switch editions directly:

| URL Parameter | Behavior |
| :--- | :--- |
| `/?intro` | Force-replay the 3.6s WebGL2 Opening Press Run |
| `/?intro=folded` | Replay with the extended 4.93s **cut & 3D fold** ending |
| `/?at=0.35` | Freeze the Opening Press Run at any normalized point `0..1` for shader inspection |
| `/?intro=folded&at=0.86` | Freeze mid-fold on the cut broadsheet |
| `/?fold=plain` | Switch Page 1 unfold to the standalone 24-segment hinged paper shader |
| `/?edition=day` \| `night` | Override Day or Night process ink edition |
| `/?motion=on` \| `off` | Override reduced-motion kill-switch |

**Keyboard & Chrome Controls:** Press `Escape` to skip the Opening Press Run · Click **`PRESS view`** in the bottom slug bar to pull out into the interactive 3D press room · Open **`/design/`** to adjust live dot pitch, page-turn style (`facing` vs `line`), turn duration, and the CMYK column/baseline lattice overlay.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/cutline-night.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/cutline-day.svg" />
    <img src="./docs/cutline-day.svg" alt="" width="100%" />
  </picture>
</p>

## Setting Type Locally

Requires **Node.js ≥ 18** (or **Bun ≥ 1.1**).

```bash
# 1. Clone the press
git clone git@github.com:Putra2203/web-porto.git
cd web-porto

# 2. Install dependencies (bun or npm)
bun install
# or: npm install

# 3. Start local dev server
bun run dev
# or: npm run dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Astro development server with hot reload |
| `npm run check` | Run `astro check` + TypeScript diagnostics across all files |
| `npm run build` | Compile static site (`output: 'static'`) into `dist/` |
| `npm run preview` | Preview the production `dist/` build locally |

### Customizing Content & Screenshots

- **Profile, skills, career timeline & education:** edit [`src/data/profile.ts`](src/data/profile.ts)
- **Projects & real UI screenshots:** edit [`src/data/projects.ts`](src/data/projects.ts) — drop optional PNG/WebP screenshots into `public/projects/` and set each project's `image` field (e.g. `image: '/projects/marketplace.webp'`) to automatically halftone them at rest and reveal them in full color inside the magnifying loupe.
- **Puzzles bank (Sudoku, 5×5 Crossword, Spot the Typo):** edit [`src/data/puzzles.ts`](src/data/puzzles.ts)

### Composing Room Structure

```text
├── astro.config.mjs          # Astro 5 static SSG config (output: 'static')
├── public/
│   └── favicon.svg           # Registration mark favicon
└── src/
    ├── components/           # ColourBar, CropMarks, Cutline, FolioHeader, HalftoneCanvas, CouponForm, SlugLine
    ├── data/                 # pages.ts, profile.ts, projects.ts, puzzles.ts
    ├── layouts/
    │   └── Base.astro        # Google Fonts, anti-FOUC theme/hold script, global modal & focus mark
    ├── pages/                # 9 routes: index, works, craft, career, contact, puzzles, colophon, design, 404
    ├── styles/               # tokens, typography, grid, chrome, animations (19 @keyframes), pages
    └── engine/
        ├── boot.ts           # Master client entry wiring global chrome + 21 view modules
        ├── core/             # motion, lenis, plating, copyfit, focus-mark, slug, contents, proofer, roll
        ├── halftone/         # renderer (45°/75° + dot gain + loupe), drawings, project-art, loops
        ├── webgl/            # math, press, press-choreo, pressview, scissors, fold, spike, stone
        └── effects/          # arrival, reels, obey, markup-desk, leading-scroll, leading-desk,
                              # snip, cut-paste, puzzles, pie (sandpile automaton), endroll, proof-studies
```

### Deployment

Because `astro.config.mjs` outputs a pure static build (`dist/`), deploy directly to **Vercel**, **Netlify**, **Cloudflare Pages**, or **GitHub Pages** with build command `npm run build` and output directory `dist`. Contact submission works with zero backend (copies message to clipboard, stamps `SENT`, and prepares a pre-filled `mailto:`).

---

### Colophon

Written and engineered by **Erdin Purwa Putra** — DKI Jakarta, Indonesia.  
Editorial broadsheet architecture, WebGL2 press-room motion language, and typographic pacing inspired by [thefold.news](https://thefold.news/).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/slug-night.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/slug-day.svg" />
    <img src="./docs/slug-day.svg" alt="ERDIN PUTRA | Last page · Colophon | 100% read" width="100%" />
  </picture>
</p>
