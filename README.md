<p align="center">
  <img src="assets/banner.svg" alt="HookForge — Shorts &amp; Reels pre-upload dashboard" width="100%">
</p>

<h1 align="center">Your first 5 seconds decide everything.</h1>

<p align="center">
  <strong>HookForge audits them — then prepares your whole upload.<br>
  Free. Offline. No signup. No API key. No upload of your unpublished video.</strong>
</p>

<p align="center">
  <a href="https://durveshgurav.github.io/HookForge/"><img alt="Try the live demo" src="https://img.shields.io/badge/▶_TRY_LIVE_DEMO-no_signup-7c3aed?style=for-the-badge"></a>
  <a href="https://github.com/DurveshGurav/HookForge/stargazers"><img alt="Star on GitHub" src="https://img.shields.io/badge/⭐_STAR-if_it_saves_you_one_flop-2563eb?style=for-the-badge"></a>
  <a href="#-the-readymade-library--375-templates"><img alt="Browse 375 templates" src="https://img.shields.io/badge/📚_375_TEMPLATES-ready_to_use-6d28d9?style=for-the-badge"></a>
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-7c3aed">
  <img alt="Tests" src="https://img.shields.io/badge/tests-120%20passing-7c3aed">
  <img alt="Zero dependencies" src="https://img.shields.io/badge/dependencies-0-1d4ed8">
  <img alt="Offline-first" src="https://img.shields.io/badge/offline--first-yes-6d28d9">
  <img alt="Node 18+" src="https://img.shields.io/badge/node-18%2B-2563eb">
  <img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-059669">
</p>

<p align="center">
  <strong>No account · No API key · No ads · No daily limits · Works on phone, tablet, laptop &amp; PC</strong>
</p>

> **The 10-second version:** paste your hook → get a score with exact fixes →
> pick a title, caption and hashtags from the generated Upload Pack → check your
> readiness % → post. Everything runs on your device. [Try it now →](https://durveshgurav.github.io/HookForge/)
> (or open [`web/index.html`](web/index.html) locally — it's one self-contained file).


## 📱 Use it like an app — no .exe / .apk needed

HookForge is a **PWA (installable web app)**. There is no exe or apk to download —
you install it straight from the browser, and it then opens like a normal app,
full-screen, and works **offline after the first load**.

👉 **Live demo / install link: https://durveshgurav.github.io/HookForge/**

| Device | How to install |
|---|---|
| 🤖 **Android (Chrome)** | Open the link → tap **⋮** menu → **Install app** (or **Add to Home screen**) |
| 🍎 **iPhone (Safari)** | Open the link → tap **Share** → **Add to Home Screen** |
| 💻 **Laptop / PC (Chrome or Edge)** | Open the link → click the **install icon** in the address bar (or ⋮ → **Install HookForge**) |

That's it — no Play Store, no installer, no account. Your drafts and history stay
on your device. The **web app needs nothing installed**; Node 18+ is only for the
optional developer CLI below.

---

## 😖 The problem nobody warns you about

Viewers decide in the **first few seconds** whether to stay or swipe. Most Shorts
and Reels don't die because the video is bad — they die in the opening:

- *"Hey guys, welcome back to my channel, in today's video…"* — 4 seconds gone, zero reason to stay.
- A title that gets cut off on mobile, or says nothing specific.
- Captions hiding **behind the like button** and bottom UI.
- Dead air, too-quiet audio, a dark thumbnail, spammy `#fyp #viral` hashtags.
- Guessing all of it across six different tabs and "free" tools that want your email first.

HookForge is the pre-post check that catches these **before** you publish — while
fixing them still costs nothing.

## 🔬 Proof, not promises: the 31 → 87 teardown

Same topic. Same creator. Two openings, scored by HookForge's engine:

| | Hook | Score | What's happening |
| --- | --- | ---: | --- |
| ❌ Before | "Hey guys welcome back to my channel, in today's video we are going to talk about some stuff" | **31/100 (F)** | Filler opener, passive ramp-up, no payoff clue, vague words ("some stuff"), specificity 10/100 |
| ✅ After | "Stop doing this Roblox mistake — it's costing you 10,000 Robux every week" | **87/100 (A)** | Direct command in word 1, concrete cost (10,000 Robux), weekly timeframe, hook strength 92, specificity 92, zero flags |

That's the whole idea: HookForge doesn't just give you a number — it tells you
**exactly which retention killers are in your opening** and hands you rewrites.
Even its title checker is blunt: `"my amazing video about stuff"` scores
**6/100 (F)**; the generated `"3 Roblox mistakes you can fix today"` scores **78/100 (B)**.

```text
$ hookforge analyze "Stop doing this Roblox mistake — it's costing you 10,000 Robux every week"

# HookForge Report
## Overall: 87/100 (A) — strong
`█████████░` 87/100

| Metric      | Score |
| Hook strength | 92  |
| Pacing        | 87  |
| Clarity       | 88  |
| Payoff        | 72  |
| Specificity   | 92  |
| Safe zone     | 100 |

✅ No flags — nothing obviously working against this hook.
```

## 🤔 "But free hook tools already exist…"

They do. Here's the catch — and why HookForge exists:

| | Typical free hook tools | HookForge |
| --- | --- | --- |
| Getting started | Usually signup / email wall | **Open one link. Done.** |
| Cost | "Free" tier, then limits or ads | **Free forever, MIT open source** |
| Your unpublished video | Often uploaded to their server | **Never leaves your device** |
| API key | AI tools usually need yours | **None. Works 100% offline** |
| Scope | One hook score, then you're on your own | **Hook + title + caption + hashtags + safe zones + thumbnail + subtitles + readiness** |
| Templates | A few examples, if any | **375 readymade templates** with search &amp; favorites |
| Score | AI black box, changes every run | **Deterministic: same input, same score, exact flags shown** |
| Batch work | One hook at a time | **Rank a folder of drafts, A/B compare, CLI + JSON** |
| If it shuts down | Your workflow dies with it | **Fork it. It's yours.** |

HookForge won't out-AI the AI tools, and it doesn't pretend to (see
[who it's not for](#-who-its-for--and-who-its-not-for)). It wins on the thing
small creators actually need before every upload: **the whole checklist, instantly,
privately, for free.**

## ⚡ What you get in 60 seconds

1. **📚 Pick a starting point** — browse 375 templates (hooks, titles, captions,
   CTAs, pinned comments, hashtag sets, script outlines, thumbnail text), type your
   topic once, and they fill in live. Or paste your own hook.
2. **🎣 Audit the hook** — score, mechanism, pacing, flags, and 3 rewrites.
   Fix the killers it names.
3. **📦 Generate the Upload Pack** — 5 scored titles, YouTube description,
   Instagram caption, hashtags, tags, pinned comment, alt text, SEO filename.
   Copy-paste ready, character counters included.
4. **✅ Check readiness** — one % across hook, title, caption, hashtags, safe
   zones, thumbnail, subtitles, video specs and loudness, with the fix list
   ordered by impact.
5. **🚀 Post** — with a suggested posting window for your niche and timezone.

<p align="center">
  <img src="assets/dashboard.svg" alt="HookForge dashboard: sidebar, readiness donut, score cards, checklist" width="100%">
</p>

<p align="center">
  <img src="assets/features.svg" alt="HookForge features: hook and pacing engine, ffmpeg media pipeline, safe-zone checks" width="100%">
</p>

## ✨ Feature tour

### 🎣 Hook engine — know *why* viewers swipe
- Scores the first 0–5 seconds: hook strength, pacing (rushed &gt; 4.2 / sluggish
  &lt; 1.8 words-per-second), clarity, payoff, specificity, safe zone.
- Classifies your hook mechanism (curiosity-gap, contrarian, stakes,
  pattern-interrupt, direct-warning, throat-clearing) with the signals that matched.
- Flags filler openers, passive ramp-ups, vague words and missing payoff clues —
  then gives **3 deterministic rewrites**. Optional BYOK LLM rewrites if you bring a key.
- 4 creator presets: talking-head, faceless-explainer, whiteboard-stickman, product-demo.
- Calibrated on 15 annotated fixtures: strong hooks average **77**, weak ones **30** —
  enforced by tests on every run.

### 📚 The readymade Library — 375 templates
Never stare at a blank hook again. Search, filter by niche/style, star favorites,
shuffle for inspiration, tap **Use** to send any template straight into the tools.

| Hooks | Titles | Captions | CTAs | Pinned | Hashtag sets | Script outlines | Thumbnail text |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 126 | 66 | 36 | 42 | 24 | 27 | 18 | 36 |

Gaming/Roblox, coding, finance, fitness, cooking, study, comedy, product —
including Hinglish/India hashtag sets. Every hook example is score-tested by
HookForge itself (median **62/100**, none weak junk).

### 📦 Upload Studio — ship the whole upload
- **Title Lab:** score + mobile truncation preview + 5 ranked title variants.
- **Upload Pack:** description, caption, hashtags, tags (500-char budget), pinned
  comment, alt text, SEO filename, posting checklist — plus YouTube ⇄ Instagram
  cross-post conversion (links, subscribe ↔ follow, hashtag counts).
- **Caption &amp; hashtag checkers:** CTA detection, Instagram link-in-bio rule,
  spam-chain flags (`#fyp #viral #trending`…).

### 📐 Safe zones + 🖼️ thumbnail — stop hiding your own captions
- 9:16 phone preview with Shorts/Reels UI overlays; drag caption placement and
  watch violations appear live.
- Thumbnail/cover checker: brightness, contrast, saturation, feed-size preview,
  safe-zone crop.

### 🎬 Video checks (ffmpeg) — the stuff text tools can't see
- Opening frames at 0–3s, contact sheet, scene-cut detection, **dead-air warning**
  (silence before your first word), loudness (too quiet / clipping), and a spec
  validator (9:16, resolution, fps, duration, audio). No ffmpeg? Everything else
  still works, with install hints.

### 💬 Subtitles, 🆚 A/B compare, 🗓️ planner, 🕘 history
- Script → downloadable **SRT/VTT** with reading-speed check.
- Two hooks side by side, winner highlighted.
- Posting windows by niche + timezone (honestly labeled starting points — test
  against your own analytics).
- Saved analyses and favorites, stored only in your browser.

### 📱 A real dashboard, on every device
Dark-glass app shell with 10 views and **four distinct layouts** — Mobile
(bottom tabs), Tablet (icon rail), Laptop (full sidebar), PC (wide 6-card
dashboard) — plus a **Device Preview switcher** to check every layout from any
screen. One shared state: edit anywhere, the readiness donut updates everywhere.

### 🛠️ For developers: CLI, batch, JSON
```bash
hookforge analyze hook.txt --preset whiteboard-stickman --format json
hookforge pack "Stop doing this mistake" --topic "Roblox mistakes" --niche gaming
hookforge batch ./drafts --csv comparison.csv     # rank every draft
hookforge library --type hooks --niche gaming --mechanism stakes
hookforge upload-check clip.mp4 --script hook.txt --title "3 Roblox mistakes"
```
Zero dependencies, Node ≥ 18, versioned JSON schema + TypeScript types, 120 tests,
CI on Node 20/22. Fork it, embed it, automate your whole draft folder.

## 🚀 30-second quickstart

**Fastest — no install:**
👉 **[Open the live demo](https://durveshgurav.github.io/HookForge/)** — paste a
hook, see your score. (Or open [`web/index.html`](web/index.html) from this repo;
it's a single self-contained file that works offline and from `file://`.)

**CLI — nothing to install either** (zero dependencies; `ffmpeg` optional, only
for video analysis):

```bash
git clone https://github.com/DurveshGurav/HookForge.git
cd HookForge
node src/cli/index.js analyze "Stop doing this Roblox mistake — it's costing you 10,000 Robux every week"
node src/cli/index.js pack "Stop doing this Roblox mistake" --topic "Roblox mistakes" --niche gaming
node src/cli/index.js library --search roblox --limit 5
```

## 🎯 Who it's for — and who it's not for

**You'll love HookForge if you are:**
- 📱 A small or growing Shorts/Reels creator posting from your phone
- 🎮 Gaming/Roblox, coding, study, finance, fitness, cooking or faceless-explainer creator
- 🇮🇳 An Indian/Hinglish creator tired of tools built for someone else
- 🧑‍💻 A developer who wants hook scoring in a script, CI job or batch pipeline
- 🔒 Anyone who doesn't want unpublished videos on a stranger's server

**Skip it if you want:**
- 🤖 AI to write your whole script for you (HookForge gives templates + optional BYOK rewrites)
- 🕵️ Competitor research or speech transcription (heavier tools do that; see roadmap)
- 📈 A guaranteed-viral button. **It doesn't exist — here or anywhere.** HookForge
  removes the known retention killers; your idea and execution do the rest.

## ❓ FAQ

**Is it really free?** Yes — MIT open source, no tiers, no ads, no limits.
Star it, fork it, use it commercially.

**Do I need an API key or account?** No. Scoring, library, upload pack, subtitles
and readiness are 100% offline. An optional BYOK mode exists if *you* want LLM
rewrites with *your* key; it's never stored or logged.

**Is my video uploaded anywhere?** No. The web app is one local file; the CLI runs
on your machine. HookForge prepares your upload — it never uploads for you and
never asks for platform credentials.

**Will it make me viral?** No tool can promise that, and you should distrust any
that does. HookForge catches the fixable mistakes — filler openings, hidden
captions, dead air, vague titles — that quietly kill otherwise good videos.

**Does it work on my phone?** Yes — mobile layout with bottom tabs, and a Device
Preview switcher to check tablet/laptop/PC layouts from the same screen.

**Can I contribute templates?** Please do — adding a hook/title/CTA template is a
perfect first PR. See [Contributing](#-contributing).

---

## 🔍 Under the hood

Everything below is the full technical reference: how scoring works, the
dashboard and device layouts, the upload toolkit internals, calibration, the
library data model, CLI reference, architecture, verification, honest limits
and roadmap.

## 🧠 What it analyzes

### 1. Deterministic hook & pacing engine (`src/core/`)

- **Pacing:** word count and words-per-second for the 0–3s and 0–5s windows.
  Rushed (`> 4.2 WPS`) and sluggish (`< 1.8 WPS`) openings are flagged.
  The script is assumed to cover the first 5 seconds unless you pass `--duration`.
- **Hook mechanism classification:** `curiosity-gap`, `contrarian-claim`,
  `stakes-outcome`, `pattern-interrupt`, `direct-warning`, or `throat-clearing`,
  with a confidence score and the exact signals that matched.
- **Clutter & clarity:** filler openers ("Hey guys", "Welcome back", "In today's video"),
  passive ramp-ups ("we are going to talk about…"), vague pronouns and filler words,
  over-long clause chains.
- **Payoff & specificity:** does the opening promise a result worth waiting for?
  Numbers, timeframes, named things, and concrete outcomes score higher than
  "some amazing stuff".
- **Sub-scores** (0–100): hook strength, pacing, clarity, payoff, specificity, safe zone —
  combined into a weighted overall score, grade (A–F), and tier (strong / mediocre / weak),
  plus flags, concrete recommendations, and **3 deterministic rewrites** tagged by mechanism.
- **Versioned report schema:** [`schemas/hook-report.schema.json`](schemas/hook-report.schema.json)
  (JSON Schema draft 2020-12) with matching TypeScript types in `src/core/types.d.ts`.

### 2. Media & frame extraction pipeline (`src/media/`)

With `ffmpeg`/`ffprobe` on your PATH, `hookforge analyze video.mp4 --frames --out ./report`:

- probes duration, resolution, fps, codecs, and audio presence;
- extracts opening frames at **0.0s, 0.8s, 1.6s, 2.4s, 3.0s**;
- builds a **contact sheet** (`report/contact-sheet.png`) for fast visual inspection;
- detects **scene cuts** in the 0–5s window (no visual change in 5 seconds = swipe risk);
- detects **opening silence / dead air** before the first spoken word and warns if it's
  over 0.5s — viewers swipe away during dead air.

No ffmpeg? Everything degrades gracefully with clear install hints
(`brew install ffmpeg`, `sudo apt install ffmpeg`, `winget install ffmpeg`) and the
script analysis still runs.

### 3. Safe-zone checks

Captions hidden behind the like button don't exist. HookForge models the Shorts and Reels
UI overlays — top status/title bar, right-side engagement rail, bottom title/caption/music
area — in normalized 0–1000 coordinates and reports exactly which zones your caption box
overlaps, and by how much.

<p align="center">
  <img src="assets/safezone.svg" alt="Shorts and Reels safe-zone diagram" width="340">
</p>

```bash
node src/cli/index.js analyze hook.txt --platform instagram-reels --caption bottom
# → safe-zone score 0 with a critical violation: captions sit under the bottom UI
```

Caption placements: `safe-center`, `center`, `lower-third`, `upper-third`, `bottom`.
The web inspector shows this live on a 9:16 phone preview with draggable placement sliders.
Zone rectangles are documented approximations of the platform UIs (they shift between app
versions), so treat near-boundary results as "risky", not exact.

### 4. Creator presets

| Preset | Built for | What changes |
| --- | --- | --- |
| `talking-head` | Creator on camera | Balanced weights; spoken hook + payoff carry the score. Rushed > 4.2 WPS |
| `faceless-explainer` | Voiceover + B-roll | Clarity weighted higher (no face to hold attention); slightly slower narration expected |
| `whiteboard-stickman` | Hand-drawn explainers | Higher pacing tolerance (fast drawing narration is normal, rushed > 5.0 WPS); safe zone matters more |
| `product-demo` | App/product in action | Specificity + payoff weighted higher — viewers need a concrete result fast |

### 5. Optional BYOK LLM rewrites (`src/llm/`)

Deterministic scoring and rewrites work 100% offline with **zero API keys**. If you want
LLM-generated rewrites, bring your own key:

```bash
export HOOKFORGE_LLM_API_KEY="sk-..."   # your key, your machine
node src/cli/index.js analyze hook.txt --llm
```

Supports OpenAI-compatible chat-completions APIs and Gemini. **Privacy:** the key is read
from the environment (or an explicit argument) only — it is never hardcoded, written to
disk, logged, or included in reports or error messages. Without a key, `--llm` prints a
friendly warning and still returns the full deterministic report.

### 6. The dashboard (`web/`)

A single self-contained HTML file — no CDN, no build step, GitHub-Pages-ready.
Dark-glass violet/blue app shell with **four distinct device layouts** (Mobile /
Tablet / Laptop / PC — see *Responsive layouts + Device Preview* below), a global
Shorts / Reels / Both toggle, a readiness chip, and a **Device Preview switcher**
in the top bar. Hash routing (`#/dashboard`, `#/hook`, …)
means the back button and deep links work; `Alt+1`–`Alt+9` jumps between views and `Alt+0` opens the Library.
First visit loads a demo example (strong Roblox hook, readiness **83% / B**) so the
dashboard is alive immediately — edit anything and it becomes yours, or clear the demo.

<p align="center">
  <img src="assets/dashboard.svg" alt="HookForge dashboard: sidebar, readiness donut, score cards, checklist" width="100%">
</p>

| View | Route | What's there |
| --- | --- | --- |
| **Dashboard** | `#/dashboard` | Readiness donut + grade, 6 clickable score cards (hook / title / caption / hashtags / safe zone / thumbnail), readiness checklist + top fixes, quick-start hook box, tool grid, recent analyses, today's posting window |
| **Hook Analyzer** | `#/hook` | Live scoring dial, sub-scores, pacing, flags, recommendations, rewrites, 9 example fixtures, presets — plus *Save to history* and *Send to Upload Studio* |
| **Upload Studio** | `#/upload` | Your-video inputs, readiness card, then sub-tabs: **Titles** (5 variants + checker/truncation), **Description + Caption**, **Hashtags**, **Extras** (pinned comment, alt text, filename, checklist, pack download) — copy buttons + character counters throughout |
| **Safe Zones** | `#/safezone` | 9:16 phone preview, Shorts/Reels overlay, caption placement presets + sliders, violations |
| **Thumbnail** | `#/thumbnail` | Cover upload → canvas brightness/contrast/saturation/detail, feed-size preview, 9:16 crop with safe zones |
| **Subtitles** | `#/subtitles` | Script → SRT/VTT download + checker summary (cues, duration, reading speed) |
| **A/B Compare** | `#/compare` | Two hooks side by side, winner highlighted |
| **Planner** | `#/planner` | Niche + timezone posting windows and weekly table (generic starting points) |
| **Library** | `#/library` | 375 readymade templates with search, type/niche/mechanism filters, live `{topic}` fill-in, favorites, shuffle, Copy / Use |
| **History & Reports** | `#/history` | Saved analyses (localStorage only — load/delete/export/clear), demo loader, CLI JSON report import/export |

One shared state drives everything: edit the hook, title, caption or cover in any
view and the dashboard donut, stat cards, checklist and sidebar readiness update
live. Drafts and history persist in `localStorage` (versioned keys, migration-safe);
nothing leaves the device.

#### Responsive layouts + Device Preview

The dashboard genuinely **re-layouts per device class** — not just shrinking.
In **Auto** mode the layout follows your real viewport width; the **Device
Preview** switcher in the top bar (device icon + current mode/width readout)
forces any layout inside a scaled device frame so you can check Mobile, Tablet,
Laptop and PC from whatever screen you're on. Forced previews show a bezel with
a notch (Mobile/Tablet) or browser chrome (Laptop/PC), a label bar outside the
frame with dimensions + scale %, and an **Exit preview (Auto)** button; `Esc`
also exits. The frame keeps the true layout width and scales down to fit
smaller screens. Preview is **never saved** — reload always starts in Auto, so
nobody gets stuck in a fake frame on their real phone.

| Device | Width | Preview frame | Navigation | Dashboard grid |
| --- | --- | --- | --- | --- |
| **Mobile** | ≤ 640px | 390 × 844 | Bottom tab bar (Home / Hook / Upload / Tools / History), compact top bar + readiness chip | Single column; donut stacked, stat cards 2-col, tool grid 2-col; 16px inputs, safe-area insets |
| **Tablet** | 641–1024px | 820 × 1180 | Slim 84px icon-rail sidebar (icons + tiny labels) | Donut card + checklist side-by-side zones, stat cards 3-col, tool grid 3-col |
| **Laptop** | 1025–1440px | 1280 × 800 | Full 240px sidebar with labels + readiness widget | Donut + stats 2-zone, stat cards 3-col, tool grid 4-col |
| **PC** | > 1440px | 1600 × 900 | Full 264px sidebar, content centered to 1440px max | Wide 3-zone (donut \| stats \| checklist + post-today/recent), stat cards 6-col in one row, tool grid 4-col, larger type |

Every view (Hook, Upload sub-tabs, Safe Zones phone preview, Thumbnail,
Subtitles, A/B Compare, Planner, History) reflows in all four modes: grids
collapse, tables scroll inside their cards, the 9:16 phone preview scales, and
there is no horizontal page scroll. Layout is driven by a
`layout-mobile|tablet|laptop|pc` class on the app root, which is what makes
forced previews reflow honestly even when the real viewport doesn't match.

### 7. Upload toolkit — Title Lab, Upload Pack, subtitles, readiness, planner

Everything after the hook, still deterministic and offline. Platform limits/specs live in
one file (`src/core/platforms.js`) with a note that platforms change them — verify in the
app. No viral/algorithm promises anywhere: these are preparation heuristics.

- **Title Lab** (`src/core/title.js`): scores a title (length vs limit, ~40-char mobile
  truncation preview, keyword front-loading, curiosity/stakes signals, ALL-CAPS and
  clickbait-risk, emoji/vague-word penalties) and generates **5 scored variants**
  (curiosity, stakes, contrarian, list-number, direct-warning) from hook + topic.
  Real output: `"my amazing video about stuff"` → **6/100 (F)**; the generated
  `"3 Roblox mistakes you can fix today"` → **78/100 (B)**.
- **Caption/description** (`src/core/caption.js`): first-line hook check, character count
  vs platform limit (YT 5000 / Insta 2200), CTA detection, link rules per platform
  (Instagram caption links aren't clickable → link-in-bio fix), hashtag/mention counts,
  readability; plus a builder that assembles hook + value bullets + CTA + hashtags in
  platform-correct order.
- **Hashtag engine** (`src/core/hashtags.js`): tiered broad/niche/specific sets from
  built-in niche banks (gaming, coding, finance, fitness, cooking, study, comedy,
  product, general) + keyword-derived tags, deduped, with per-platform count guidance
  and spam-chain flags (`#fyp #viral #trending`…).
- **Upload Pack** (`src/core/pack.js`): one command from `{hook, topic, niche}` to the
  whole upload — 5 scored titles + chosen, YouTube description, Instagram caption,
  hashtag sets, YT tags within the 500-char budget, pinned comment, first-comment
  hashtags, Instagram alt-text template, SEO filename, and a posting checklist.
  Cross-post converter transforms a pack YT ↔ Insta (links, hashtag counts,
  subscribe ↔ follow wording). Exports Markdown, JSON, and plain-text copy blocks.
  Generated examples: [`examples/upload-pack.md`](examples/upload-pack.md) /
  [`examples/upload-pack.json`](examples/upload-pack.json).
- **Subtitles** (`src/core/subtitles.js`): SRT + WebVTT generation from your script
  (estimated timing from speaking pace, ≤38 chars/line, ≤2 lines/cue) and a checker for
  existing files (reading speed >20 CPS, long lines, overlaps, gaps).
  Example: [`examples/subtitles.srt`](examples/subtitles.srt) checks at 100/100,
  max 16.1 chars/sec.
- **Upload readiness** (`src/core/checklist.js` + `src/media/specs.js`): one weighted
  % across hook, title, caption, hashtags, safe zone, video specs (9:16, resolution,
  fps, duration, audio), loudness (ffmpeg `volumedetect` — too-quiet/clipping flags),
  thumbnail stats (brightness/contrast/saturation, no OCR claims), and subtitles —
  with per-item pass/warn/fail and a fix list ordered by impact. Partial inputs are
  fine; unchecked items warn instead of crashing. Real demo on a synthetic 540×960
  clip with near-silent audio: **78% (B)** — hook 88, title 78, caption 100,
  loudness flagged (mean −55.1 dB) as the top fix.
- **Posting planner** (`src/core/planner.js`): generic starting windows + a weekly
  mini-calendar per niche/timezone (e.g. gaming, Asia/Kolkata: weekday evenings
  19:00–22:00, weekend late mornings). Labeled honestly as starting points to test
  against your own analytics — not platform data, no algorithm guarantee.

## 📊 Calibration fixtures

[`fixtures/hooks.json`](fixtures/hooks.json) ships 15 annotated hooks (5 strong / 5 mediocre /
5 weak across gaming, coding, finance, fitness, cooking, study, and product niches).
The test suite enforces score stability on every run — currently:

| Tier | Average | Range |
| --- | ---: | --- |
| Strong | **77.0** | 74–79 |
| Mediocre | **52.6** | 45–59 |
| Weak | **30.2** | 20–37 |

Every strong fixture outscores every weak fixture, with clean separation between tiers.

### 8. Readymade Library — 375 templates (`src/core/library.js`)

Stuck on what to say or write? Browse ready-to-use templates, fill in
`{topic}` / `{number}` / `{mistake}` / `{result}` / `{timeframe}`, and copy —
or tap **Use** in the web app to send one straight into the Hook Analyzer,
Upload Studio, Subtitles or Safe Zones. Star favorites (saved locally),
shuffle with **Surprise me**, filter by type, niche and mechanism, or search.

| Type | Count | Notes |
| --- | ---: | --- |
| Hook templates | 126 | 6 mechanisms (curiosity-gap, contrarian, stakes, pattern-interrupt, direct-warning, list/number) × 9 niches, each with a filled example — median example scores **62/100** in HookForge's own analyzer, lowest 51 |
| Title templates | 66 | Curiosity, stakes, contrarian, list, warning, result styles |
| Caption / description | 36 | 18 YouTube + 18 Instagram, with CTA + hashtag slots |
| CTAs | 42 | Follow / subscribe / comment / save / share / loop / watch-till-end |
| Pinned comments | 24 | Question, debate, part-2 tease, resource |
| Hashtag sets | 27 | 9 niches × growth / niche-deep / Hinglish-India sets |
| Script outlines | 18 | 15s–60s beat sheets: faceless, talking-head, whiteboard, product |
| Thumbnail text | 36 | 2–4 word cover text: shock, curiosity, result, warning |
| **Total** | **375** | Original templates, offline, zero dependencies |

```bash
hookforge library --type hooks --niche gaming --mechanism stakes
hookforge library --search roblox --limit 5
hookforge library --type cta --random
hookforge library --type hashtags --niche study --format json
```

As a library: `listLibrary({ type, niche, mechanism, platform, query })`,
`searchLibrary(query)`, `fillTemplate(text, vars)`, `libraryStats()`,
`randomItem(type, rng?)`. Sample CLI output:
[`examples/library-sample.md`](examples/library-sample.md).

## 🛠️ CLI reference

```text
hookforge analyze <file|text...>   Analyze a hook script (.txt/.md), video
                                   (.mp4/.mov/.webm), saved JSON report, or raw text
  --preset <id>                    talking-head | faceless-explainer |
                                   whiteboard-stickman | product-demo
  --format md|json                 Report format (default md)
  --duration <seconds>             Spoken duration of the opening (default 5)
  --platform <id>                  youtube-shorts | instagram-reels
  --caption <placement>            safe-center | center | lower-third |
                                   upper-third | bottom
  --frames --out <dir>             Video: extract frames + contact sheet
  --script <file>                  Transcript sidecar for a video
  --llm                            Optional BYOK LLM rewrites
  --out-file <file>                Write the report to a file

hookforge pack "<hook>"            Full Upload Pack (titles, description,
  --topic <text> --niche <id>      caption, hashtags, tags, pinned comment,
  --platform both|youtube|insta    alt text, filename, checklist)
  --cta <goal> --format md|json|txt --out <file>

hookforge title "<title>"          Score a title (Title Lab)
hookforge title --from-hook "<h>"  Generate 5 scored title variants
  --topic <text> --niche <id> --platform youtube|instagram --format md|json

hookforge subtitles <script.txt>   Generate SRT/WebVTT (estimated timing)
  --format srt|vtt --wps <n> --out <file>
hookforge subtitles check <file>   Check reading speed / lines / overlaps

hookforge upload-check <video>     Upload Readiness report (specs, loudness,
  --script <f> --title <text>      hook, title, caption, hashtags,
  --caption-file <f>               thumbnail, subtitles)
  --subtitles <f> --thumbnail <img> --platform both --format md|json

hookforge plan                     Posting windows + weekly calendar
  --niche <id> --timezone <tz> --format md|json

hookforge batch <dir>              Rank every .txt/.md draft in a folder
  --csv <file>                     Write comparison CSV (sorted by score)
  --format md|json                 Table or JSON output

hookforge library                  Browse 375 readymade templates
  --type <type>                    hook|title|caption|cta|pinned|hashtags|
                                   script|thumbnail
  --niche <id> --mechanism <id>    Filter (mechanism aliases like
                                   stakes/curiosity/warning work too)
  --search <text> --random         Search, or one random match
  --limit <n> --format md|json

hookforge presets                  List creator presets
hookforge fixtures                 List annotated example hooks
hookforge --help | --version
```

As a library:

```js
import { analyzeHook, generateUploadPack, uploadReadiness } from 'hookforge';

const report = analyzeHook("Stop doing this mistake — it's costing you 500 views a day", {
  preset: 'talking-head',
  platform: 'youtube-shorts',
});
console.log(report.overallScore, report.mechanism.primary, report.rewrites);

const pack = generateUploadPack({
  hook: "Stop doing this Roblox mistake — it's costing you 10,000 Robux every week",
  topic: 'Roblox mistakes', niche: 'gaming', platform: 'both',
});
console.log(pack.chosenTitle, pack.youtube.hashtags, pack.instagram.caption);
```

## 🏗️ Architecture

```text
hookforge/
├── src/
│   ├── core/        # pure, deterministic, no network, no keys
│   │   ├── analyze.js     # sub-scores, flags, recommendations, rewrites
│   │   ├── classify.js    # hook mechanism classification
│   │   ├── pacing.js      # WPS windows, rushed/sluggish
│   │   ├── safezone.js    # Shorts/Reels overlay math (0–1000 coords)
│   │   ├── presets.js     # creator presets (weights + thresholds)
│   │   ├── platforms.js   # YT/Insta limits + specs (single source of truth)
│   │   ├── title.js       # Title Lab: scoring + 5 variants
│   │   ├── caption.js     # caption/description checker + builder
│   │   ├── hashtags.js    # tiered hashtag engine + spam flags
│   │   ├── pack.js        # Upload Pack + cross-post converter
│   │   ├── subtitles.js   # SRT/VTT generate + check
│   │   ├── checklist.js   # upload-readiness score
│   │   ├── planner.js     # posting windows (generic guidance)
│   │   ├── library.js     # 375 readymade templates + search/fill API
│   │   └── types.d.ts     # TypeScript types mirroring the schema
│   ├── media/       # ffmpeg pipeline (execFile arg arrays, no shell)
│   │   ├── ffmpeg.js      # probe, frames, scene cuts, contact sheet, silence
│   │   └── specs.js       # spec validator, loudness, thumbnail stats
│   ├── llm/         # optional BYOK adapter (OpenAI-compatible + Gemini)
│   │   └── byok.js
│   └── cli/         # analyze / pack / title / subtitles / upload-check /
│                   #  plan / library / batch / presets / fixtures
│       ├── index.js
│       └── format.js      # markdown + CSV report formatters
├── schemas/hook-report.schema.json
├── fixtures/        # 15 annotated hooks + batch demo drafts
├── examples/        # CLI-generated sample report, upload pack, subtitles, CSV
├── index.html       # Pages root redirect → web/
├── web/index.html   # self-contained dashboard SPA (offline / Pages)
├── tests/           # node:test suites (core, upload modules, pack, subtitles,
│                    #  safe-zone, schema, fixtures, BYOK, CLI, ffmpeg media)
└── assets/          # banner / features / safe-zone / dashboard SVGs
```

## ✅ Development & verification

```bash
npm test        # 120 tests via built-in node:test — no install needed
npm run build   # validates schema/fixtures/web self-containment, copies dist-web/
```

CI runs the full suite plus a CLI smoke test on Node 20 and 22 with ffmpeg installed.

## ⚠️ Known limits (honest list)

- **Speech timing is estimated.** Without transcript timestamps, words-per-second assumes
  the script is spoken evenly across the opening window (default 5s; pass `--duration`
  for your real timing). The 0–3s / 0–5s windows use the same uniform-pace estimate.
- **Heuristics, not mind-reading.** Mechanism classification and specificity are
  signal-based; a great hook in an unusual style can score lower than it performs.
  Use the flags as a checklist, not a verdict.
- **Safe zones are approximations.** Platform UIs change between app versions and devices;
  zone rectangles are documented estimates in `src/core/safezone.js`.
- **Scene-cut threshold** defaults to ffmpeg scene score 0.3 — subtle transitions between
  visually similar shots may not register as cuts.
- **BYOK is mock-tested, not live-tested.** The adapter is verified against mocked
  OpenAI/Gemini responses; provider response formats can drift.
- **No transcription.** Video analysis uses your `--script` sidecar for the spoken hook;
  HookForge does not run speech-to-text (that would break the offline/zero-dep promise).
- **Subtitle timing is estimated** from speaking pace, not aligned to your audio —
  nudge cues against the actual voiceover before uploading.
- **Platform limits/specs are approximations** (`src/core/platforms.js`): title/caption/
  hashtag limits, duration guidance, and safe zones change between app versions.
- **Posting windows are generic** starting points based on typical routines, not
  platform data. Test them against your own analytics.
- **No Hindi/Hinglish signals yet** — hook/title heuristics are English-first.
- **Thumbnail check is stats-only** (brightness/contrast/saturation): no OCR, no
  subject/face detection, no readability guarantee for cover text.

## 🗺️ Roadmap

- [ ] Word-timestamp input (Whisper/SRT sidecar) for true 0–3s pacing
- [ ] Caption OCR placement check from extracted frames
- [ ] Hindi/Hinglish hook + title signals
- [ ] More presets (news/duet/stitch, live-shopping)
- [ ] `npx hookforge` publishing + GitHub Pages demo
- [ ] Retention-curve import: correlate hook score with real audience-retention graphs
- [ ] Optional local transcription (Whisper) as a separate, opt-in module

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). **Easiest first PR:** add a hook, title, CTA
or hashtag template to the Library (`src/core/library.js`) — one object, one test run,
done. The short version for everything else: keep it zero-dependency,
keep the core deterministic, add a fixture + test for scoring changes, and mirror core
logic changes in the web inspector.

## 📄 License

[MIT](LICENSE) © DurveshGurav

---

<p align="center">
  <a href="https://durveshgurav.github.io/HookForge/"><img alt="Try the live demo" src="https://img.shields.io/badge/▶_TRY_LIVE_DEMO-no_signup-7c3aed?style=for-the-badge"></a>
  <a href="https://github.com/DurveshGurav/HookForge/stargazers"><img alt="Star on GitHub" src="https://img.shields.io/badge/⭐_STAR-HookForge-2563eb?style=for-the-badge"></a>
</p>

<p align="center"><em>Forge the hook. Keep the viewer. Ship the Short.</em> 🔥</p>

<p align="center">Built by <a href="https://github.com/DurveshGurav">DurveshGurav</a> — if HookForge saves even one of your videos from a filler opening, a star helps other creators find it.</p>
