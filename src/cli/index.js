#!/usr/bin/env node
// HookForge CLI — analyze / batch / presets / fixtures.
// Core, media and LLM modules are loaded lazily (dynamic import) so that
// --help, --version and `fixtures` work even before/without those modules,
// and so a missing optional piece becomes a clear error, not a stack trace.
import { existsSync, statSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatCsv, formatMarkdown, scoreBar, toCsvRow } from './format.js';

const VERSION = '1.4.0';
const DEFAULT_PRESET = 'talking-head';
const PLATFORMS = ['youtube-shorts', 'instagram-reels'];
const CAPTION_PLACEMENTS = ['center', 'lower-third', 'upper-third', 'safe-center', 'bottom'];
// Normalized 0–1000 caption boxes for each placement (core captionBox shape).
const CAPTION_BOXES = {
  center: { x: 150, y: 430, width: 650, height: 140 },
  'lower-third': { x: 100, y: 620, width: 700, height: 120 },
  'upper-third': { x: 100, y: 180, width: 700, height: 120 },
  'safe-center': { x: 175, y: 380, width: 650, height: 180 },
  bottom: { x: 100, y: 860, width: 800, height: 100 },
};
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv']);
const TEXT_EXTS = new Set(['.txt', '.md']);
const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

class CliError extends Error {
  constructor(message, exitCode = 2) {
    super(message);
    this.exitCode = exitCode;
  }
}

const HELP = `hookforge ${VERSION} — audit the first 0–5 seconds, then ship the whole upload

Usage:
  hookforge analyze <file|text...> [options]
  hookforge pack <hook text...> [options]
  hookforge title <title...> | --from-hook <hook> [options]
  hookforge subtitles <script.txt|text...> | check <file.srt> [options]
  hookforge upload-check <video> [options]
  hookforge plan [options]
  hookforge library [options]
  hookforge batch <dir> [options]
  hookforge presets | fixtures
  hookforge --help | --version

Commands:
  analyze       Score one hook: script file, video, saved report .json, or raw text.
  pack          Generate a full Upload Pack: 5 scored titles, YouTube description,
                Instagram caption, hashtags, tags, pinned comment, alt text,
                SEO filename, and a posting checklist. (Preparation only —
                HookForge never uploads or asks for platform credentials.)
  title         Title Lab: score a title, or generate 5 scored variants from a hook.
  subtitles     Generate SRT/WebVTT from a script, or check an existing .srt/.vtt.
  upload-check  Upload Readiness report for a video: specs, loudness, hook,
                title, caption, hashtags, thumbnail, subtitles.
  plan          Generic posting windows + weekly mini-calendar for a niche.
  library       Browse 375 readymade templates: hooks, titles, captions,
                CTAs, pinned comments, hashtag sets, scripts, thumbnail text.
  batch         Analyze every .txt/.md draft in a directory, ranked by score.
  presets       List analysis presets.   fixtures   List calibration hooks.

Analyze options:
  --preset <id>       Preset (default: ${DEFAULT_PRESET}; see \`hookforge presets\`)
  --format md|json    Output format (default: md)
  --duration <secs>   Spoken hook duration in seconds (for pacing)
  --platform <id>     ${PLATFORMS.join(' | ')} (safe-zone check)
  --caption <place>   Caption placement: ${CAPTION_PLACEMENTS.join(' | ')}
  --frames            Extract frames + contact sheet for video input
  --out <dir>         Output directory for extracted frames/contact sheet
  --script <file>     Sidecar transcript (.txt/.md) for video input
  --llm               Optional BYOK LLM rewrites (needs your own API key)
  --out-file <file>   Write the report to a file instead of stdout

Pack options:
  --topic <text>      Video topic (improves titles/tags)
  --niche <id>        gaming|coding|finance|fitness|cooking|study|comedy|product|general
  --platform <id>     both | youtube | instagram (default: both)
  --cta <goal>        subscribe|follow|comment|save|share
  --format md|json|txt
  --out <file>        Write the pack to a file

Title options:
  --from-hook <hook>  Generate 5 scored title variants from this hook
  --topic <text>  --niche <id>  --platform youtube|instagram  --format md|json

Subtitles options:
  --format srt|vtt    Output format when generating (default: srt)
  --wps <number>      Speaking pace, words per second (default: 2.6)
  --out <file>        Write subtitles to a file
  check <file>        Check reading speed / line length / overlaps instead

Upload-check options:
  --script <file>     Hook script/transcript (.txt/.md)
  --title <text>      Planned title
  --caption-file <f>  Planned description/caption text file
  --subtitles <file>  Existing .srt/.vtt to check
  --thumbnail <img>   Cover/thumbnail image to check
  --platform <id>     both | youtube | instagram (default: both)
  --format md|json    --out-file <file>

Plan options:
  --niche <id>        --timezone <tz> (default: Asia/Kolkata)  --format md|json

Library options:
  --type <type>       hook|title|caption|cta|pinned|hashtags|script|thumbnail
  --niche <id>        gaming|coding|finance|fitness|cooking|study|comedy|product|general
  --mechanism <id>    curiosity-gap|contrarian-claim|stakes-outcome|
                      pattern-interrupt|direct-warning|list-number (aliases ok)
  --search <text>     Search text/example/tags (all words must match)
  --random            Show one random item (respecting filters)
  --limit <n>         Max items to show (default: 20)
  --format md|json

Batch options:
  --preset <id>  --csv <file>  --format md|json

Examples:
  hookforge analyze "Stop wasting Robux: 3 hidden settings pros use to win"
  hookforge pack "Stop doing this Roblox mistake" --topic "Roblox mistakes" --niche gaming
  hookforge title "my amazing video about stuff"
  hookforge title --from-hook "Stop doing this Roblox mistake" --topic "Roblox mistakes"
  hookforge subtitles script.txt --format vtt --out captions.vtt
  hookforge subtitles check captions.srt
  hookforge upload-check clip.mp4 --script hook.txt --title "3 Roblox mistakes"
  hookforge plan --niche gaming --timezone Asia/Kolkata
  hookforge batch fixtures/drafts --csv comparison.csv
  hookforge library --type hooks --niche gaming --mechanism stakes
  hookforge library --search roblox --limit 5
`;

// ---------------------------------------------------------------------------
// Small option parser: --flag value | --flag=value | boolean --flag | -- rest
// ---------------------------------------------------------------------------
function parseArgs(args, spec) {
  const options = {};
  const positional = [];
  let restArePositional = false;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (restArePositional || !arg.startsWith('-') || arg === '-') {
      positional.push(arg);
      continue;
    }
    if (arg === '--') {
      restArePositional = true;
      continue;
    }
    const eq = arg.indexOf('=');
    const name = eq === -1 ? arg : arg.slice(0, eq);
    const inlineValue = eq === -1 ? undefined : arg.slice(eq + 1);
    const def = spec[name];
    if (!def) throw new CliError(`Unknown option: ${name}\nRun \`hookforge --help\` for usage.`);
    if (def.type === 'boolean') {
      if (inlineValue !== undefined) {
        options[def.key] = !/^(false|0|no)$/i.test(inlineValue);
      } else {
        options[def.key] = true;
      }
    } else {
      const value = inlineValue !== undefined ? inlineValue : args[i + 1];
      if (value === undefined || (inlineValue === undefined && value.startsWith('--'))) {
        throw new CliError(`Option ${name} needs a value.`);
      }
      if (inlineValue === undefined) i += 1;
      options[def.key] = value;
    }
  }
  return { options, positional };
}

const ANALYZE_SPEC = {
  '--preset': { key: 'preset', type: 'value' },
  '--format': { key: 'format', type: 'value' },
  '--duration': { key: 'duration', type: 'value' },
  '--platform': { key: 'platform', type: 'value' },
  '--caption': { key: 'caption', type: 'value' },
  '--frames': { key: 'frames', type: 'boolean' },
  '--out': { key: 'out', type: 'value' },
  '--script': { key: 'script', type: 'value' },
  '--llm': { key: 'llm', type: 'boolean' },
  '--out-file': { key: 'outFile', type: 'value' },
  '--help': { key: 'help', type: 'boolean' },
  '-h': { key: 'help', type: 'boolean' },
};

const BATCH_SPEC = {
  '--preset': { key: 'preset', type: 'value' },
  '--csv': { key: 'csv', type: 'value' },
  '--format': { key: 'format', type: 'value' },
  '--platform': { key: 'platform', type: 'value' },
  '--caption': { key: 'caption', type: 'value' },
  '--duration': { key: 'duration', type: 'value' },
  '--help': { key: 'help', type: 'boolean' },
  '-h': { key: 'help', type: 'boolean' },
};

function normalizeFormat(raw) {
  if (raw === undefined) return 'md';
  const f = String(raw).toLowerCase();
  if (f === 'md' || f === 'markdown') return 'md';
  if (f === 'json') return 'json';
  throw new CliError(`Bad --format "${raw}": expected md or json.`);
}

function validateCommonOptions(options) {
  const out = { ...options, format: normalizeFormat(options.format) };
  out.presetExplicit = options.preset !== undefined;
  out.preset = options.preset || DEFAULT_PRESET;
  if (options.platform !== undefined && !PLATFORMS.includes(options.platform)) {
    throw new CliError(
      `Bad --platform "${options.platform}": expected ${PLATFORMS.join(' or ')}.`,
    );
  }
  if (options.caption !== undefined && !CAPTION_PLACEMENTS.includes(options.caption)) {
    throw new CliError(
      `Bad --caption "${options.caption}": expected one of ${CAPTION_PLACEMENTS.join(', ')}.`,
    );
  }
  if (options.duration !== undefined) {
    const d = Number(options.duration);
    if (!Number.isFinite(d) || d <= 0) {
      throw new CliError(`Bad --duration "${options.duration}": expected a positive number of seconds.`);
    }
    out.durationSeconds = d;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Lazy module loading (core / media / llm are built to the shared contract)
// ---------------------------------------------------------------------------
let coreCache = null;
async function loadCore() {
  if (coreCache) return coreCache;
  let mod;
  try {
    mod = await import('../core/index.js');
  } catch {
    throw new CliError(
      'HookForge core engine is unavailable (src/core/index.js could not be loaded).',
    );
  }
  if (typeof mod.analyzeHook !== 'function') {
    throw new CliError('HookForge core engine is unavailable (analyzeHook export missing).');
  }
  coreCache = mod;
  return mod;
}

/** Normalize PRESETS (array or id->preset map) to [{id,label,description}]. */
function normalizePresets(presets) {
  if (!presets) return [];
  if (Array.isArray(presets)) {
    return presets.map((p) =>
      typeof p === 'string'
        ? { id: p, label: p, description: '' }
        : {
            id: p.id || p.name || p.label,
            label: p.label || p.name || p.id,
            description: p.description || p.desc || '',
          },
    ).filter((p) => p.id);
  }
  if (typeof presets === 'object') {
    return Object.entries(presets).map(([id, p]) =>
      typeof p === 'string'
        ? { id, label: p, description: '' }
        : {
            id: p?.id || id,
            label: p?.label || p?.name || id,
            description: p?.description || p?.desc || '',
          },
    );
  }
  return [];
}

async function assertKnownPreset(core, presetId) {
  const known = normalizePresets(core.PRESETS);
  if (typeof core.getPreset === 'function') {
    try {
      const found = await core.getPreset(presetId);
      if (found) return;
    } catch {
      // fall through to the list check / error below
    }
  }
  if (known.some((p) => p.id === presetId)) return;
  if (known.length === 0 && typeof core.getPreset !== 'function') return; // cannot verify
  const list = known.length ? `\nAvailable presets: ${known.map((p) => p.id).join(', ')}` : '';
  throw new CliError(`Unknown preset "${presetId}".${list}\nRun \`hookforge presets\` to list them.`);
}

async function analyzeText(core, text, options) {
  await assertKnownPreset(core, options.preset);
  let report;
  try {
    report = await core.analyzeHook(text, {
      preset: options.preset,
      durationSeconds: options.durationSeconds,
      platform: options.platform,
      captionBox: options.caption ? { ...CAPTION_BOXES[options.caption] } : undefined,
      captionPlacement: options.caption,
    });
  } catch (err) {
    if (err instanceof CliError) throw err;
    if (/preset/i.test(err?.message || '')) {
      throw new CliError(`Unknown preset "${options.preset}". Run \`hookforge presets\` to list them.`);
    }
    throw new CliError(`Could not analyze hook: ${err?.message || err}`);
  }
  if (!report || typeof report !== 'object') {
    throw new CliError('Could not analyze hook: core engine returned no report.');
  }
  return report;
}

async function runMedia(videoPath, options, io) {
  let mod;
  try {
    mod = await import('../media/ffmpeg.js');
  } catch {
    io.stderr('Warning: media module unavailable; continuing without frame/silence analysis.\n');
    return {
      available: false,
      probe: {},
      frames: [],
      sceneCuts: [],
      contactSheet: null,
      silence: {},
      warnings: ['Media module (src/media/ffmpeg.js) could not be loaded.'],
    };
  }
  if (typeof mod.analyzeVideo !== 'function') {
    io.stderr('Warning: analyzeVideo unavailable; continuing without media analysis.\n');
    return {
      available: false,
      probe: {},
      frames: [],
      sceneCuts: [],
      contactSheet: null,
      silence: {},
      warnings: ['analyzeVideo export missing from media module.'],
    };
  }
  try {
    return await mod.analyzeVideo(videoPath, {
      // Without --out the media module uses a temp dir; frame/contact-sheet
      // paths in the report point at the real files either way.
      outDir: options.out ? path.resolve(options.out) : undefined,
      frames: true,
      contactSheet: true,
    });
  } catch (err) {
    io.stderr(`Warning: video analysis failed (${err?.message || err}); continuing with the hook report.\n`);
    return {
      available: false,
      probe: {},
      frames: [],
      sceneCuts: [],
      contactSheet: null,
      silence: {},
      warnings: [String(err?.message || err)],
    };
  }
}

async function maybeAddLlm(report, options, io) {
  if (!options.llm) return report;
  let mod;
  try {
    mod = await import('../llm/byok.js');
  } catch {
    io.stderr('Warning: --llm requested but the LLM module is unavailable; showing the deterministic report only.\n');
    return report;
  }
  if (typeof mod.generateLlmRewrites !== 'function') {
    io.stderr('Warning: --llm requested but generateLlmRewrites is unavailable; showing the deterministic report only.\n');
    return report;
  }
  try {
    const text = report.input?.text || '';
    const fn = mod.generateLlmRewrites;
    // BYOK signature is generateLlmRewrites({ text, report, ... }); a
    // destructured parameter reports fn.length === 0, so treat <= 1 as the
    // context-object form and only use positional args for longer arities.
    const result =
      fn.length <= 1
        ? await fn({ text, report, preset: options.preset, platform: options.platform })
        : await fn(text, report, { preset: options.preset, platform: options.platform });
    if (result && typeof result === 'object') {
      report.llm = result;
      if (Array.isArray(result.rewrites)) report.llmRewrites = result.rewrites;
      if (result.visualCutSuggestion) report.visualCutSuggestion = result.visualCutSuggestion;
    }
  } catch (err) {
    if (err?.code === 'NO_API_KEY') {
      io.stderr(
        'Warning: --llm needs your own API key (none found), so LLM rewrites were skipped. ' +
          'The deterministic report below is complete without it.\n',
      );
    } else {
      io.stderr(`Warning: LLM rewrites failed (${err?.message || err}); showing the deterministic report only.\n`);
    }
  }
  return report;
}

// ---------------------------------------------------------------------------
// Input helpers
// ---------------------------------------------------------------------------
function isExistingFile(p) {
  try {
    return existsSync(p) && statSync(p).isFile();
  } catch {
    return false;
  }
}

function looksLikeFilePath(s) {
  const ext = path.extname(s).toLowerCase();
  return (
    TEXT_EXTS.has(ext) ||
    VIDEO_EXTS.has(ext) ||
    ext === '.json' ||
    s.includes('/') ||
    s.includes('\\')
  );
}

async function readScriptFile(file, what = 'Script file') {
  if (!isExistingFile(file)) throw new CliError(`${what} not found: ${file}`);
  const text = (await readFile(file, 'utf8')).trim();
  if (!text) throw new CliError(`${what} is empty: ${file}`);
  return text;
}

function placeholderReport(options) {
  return {
    schemaVersion: '1.0.0',
    overallScore: 0,
    grade: 'F',
    tier: 'weak',
    input: { text: '', preset: options.preset, platform: options.platform || null },
    mechanism: { primary: 'unknown', confidence: 0, signals: [] },
    pacing: {
      wordCount: 0,
      durationSeconds: options.durationSeconds ?? null,
      wordsPerSecond: null,
      wps0to3: null,
      wps0to5: null,
      status: 'unknown',
    },
    subScores: { hookStrength: 0, pacing: 0, clarity: 0, payoff: 0, specificity: 0, safeZone: 0 },
    flags: [],
    recommendations: [],
    rewrites: [],
    safeZone: {
      platform: options.platform || null,
      box: options.caption ? { ...CAPTION_BOXES[options.caption] } : null,
      violations: [],
      score: 0,
      safe: false,
    },
    meta: { tool: 'hookforge', version: VERSION, deterministic: true, preset: options.preset },
  };
}

async function emit(content, outFile, io) {
  const text = content.endsWith('\n') ? content : `${content}\n`;
  if (outFile) {
    const dir = path.dirname(path.resolve(outFile));
    await mkdir(dir, { recursive: true });
    await writeFile(outFile, text, 'utf8');
    io.stderr(`Wrote report to ${outFile}\n`);
  } else {
    io.stdout(text);
  }
}

function renderReport(report, options, extras = {}) {
  return options.format === 'json'
    ? JSON.stringify(report, null, 2)
    : formatMarkdown(report, extras);
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------
async function cmdAnalyze(args, io) {
  const { options: raw, positional } = parseArgs(args, ANALYZE_SPEC);
  if (raw.help) {
    io.stdout(HELP);
    return 0;
  }
  const options = validateCommonOptions(raw);
  if (positional.length === 0 && !options.script) {
    throw new CliError(
      'Nothing to analyze. Pass a script file, a video file, or raw hook text.\n' +
        'Example: hookforge analyze "Stop wasting Robux: 3 hidden settings pros use"',
    );
  }

  const single = positional.length === 1 ? positional[0] : null;
  const singleIsFile = single !== null && isExistingFile(single);
  if (single !== null && !singleIsFile && looksLikeFilePath(single) && !options.script) {
    throw new CliError(`File not found: ${single}`);
  }

  let report;
  let extras = {};

  if (singleIsFile && VIDEO_EXTS.has(path.extname(single).toLowerCase())) {
    // ---- video pipeline ----
    const media = await runMedia(single, options, io);
    extras = { media, sourceFile: single };
    if (options.script) {
      const text = await readScriptFile(options.script, 'Script file');
      const core = await loadCore();
      report = await analyzeText(core, text, options);
    } else {
      io.stderr(
        'Note: no --script transcript given, so the spoken hook text was not analyzed; ' +
          'the report below covers the media/safe-zone side. Add --script <file> for a full hook score.\n',
      );
      try {
        const core = await loadCore();
        report = await analyzeText(core, '', options);
      } catch (err) {
        if (err instanceof CliError && /preset|core engine/i.test(err.message)) throw err;
        report = placeholderReport(options);
      }
      report.flags = [
        {
          code: 'NO_TRANSCRIPT',
          severity: 'warning',
          message:
            'No transcript/script provided — the spoken hook was not analyzed. ' +
            'Pass --script <file> with the first 0–5s of speech for a full hook score.',
        },
        ...(Array.isArray(report.flags) ? report.flags : []),
      ];
      report.recommendations = [
        'Add a sidecar transcript with --script <file> so the hook wording and pacing can be scored.',
        ...(Array.isArray(report.recommendations) ? report.recommendations : []),
      ];
    }
    report.media = media;
  } else if (singleIsFile && path.extname(single).toLowerCase() === '.json') {
    // ---- re-format a saved report ----
    let parsed;
    try {
      parsed = JSON.parse(await readFile(single, 'utf8'));
    } catch {
      throw new CliError(`Invalid JSON file: ${single}`);
    }
    const looksLikeReport =
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.overallScore === 'number' &&
      (parsed.subScores || parsed.mechanism || parsed.schemaVersion);
    if (!looksLikeReport) {
      throw new CliError(
        `${single} is not a hook report, so it cannot be re-formatted. ` +
          'Analyze hook text or a .txt/.md draft instead (see `hookforge fixtures` for calibration hooks).',
      );
    }
    if (options.presetExplicit) {
      const core = await loadCore();
      await assertKnownPreset(core, options.preset);
    }
    report = parsed;
    extras = { media: report.media || null, sourceFile: single };
  } else if (singleIsFile && TEXT_EXTS.has(path.extname(single).toLowerCase())) {
    const text = await readScriptFile(single, 'Script file');
    const core = await loadCore();
    report = await analyzeText(core, text, options);
    extras = { sourceFile: single };
  } else if (singleIsFile) {
    throw new CliError(
      `Unsupported file type: ${single}\nExpected a .txt/.md script, a video (.mp4/.mov/.webm/.mkv), or a hook-report .json.`,
    );
  } else if (positional.length === 0 && options.script) {
    const text = await readScriptFile(options.script, 'Script file');
    const core = await loadCore();
    report = await analyzeText(core, text, options);
    extras = { sourceFile: options.script };
  } else {
    // ---- raw hook text (joined args) ----
    const text = positional.join(' ').trim();
    if (!text) throw new CliError('Nothing to analyze: hook text is empty.');
    const core = await loadCore();
    report = await analyzeText(core, text, options);
  }

  report = await maybeAddLlm(report, options, io);
  await emit(renderReport(report, options, extras), options.outFile, io);
  return 0;
}

async function cmdBatch(args, io) {
  const { options: raw, positional } = parseArgs(args, BATCH_SPEC);
  if (raw.help) {
    io.stdout(HELP);
    return 0;
  }
  const options = validateCommonOptions(raw);
  const dir = positional[0];
  if (!dir) throw new CliError('Usage: hookforge batch <dir> [--preset id] [--csv comparison.csv] [--format md|json]');
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    throw new CliError(`Batch directory not found: ${dir}`);
  }

  const entries = (await readdir(dir, { withFileTypes: true }))
    .filter((e) => e.isFile() && TEXT_EXTS.has(path.extname(e.name).toLowerCase()))
    .map((e) => e.name)
    .sort();
  if (entries.length === 0) {
    throw new CliError(`No .txt/.md drafts found in ${dir} (batch is non-recursive).`);
  }

  const core = await loadCore();
  await assertKnownPreset(core, options.preset);

  const rows = [];
  for (const name of entries) {
    const text = (await readFile(path.join(dir, name), 'utf8')).trim();
    if (!text) {
      io.stderr(`Warning: skipping empty draft ${name}\n`);
      continue;
    }
    const report = await analyzeText(core, text, options);
    rows.push({ file: name, text, report, ...toCsvRow({ file: name, report }) });
  }
  if (rows.length === 0) throw new CliError(`No non-empty .txt/.md drafts found in ${dir}.`);

  rows.sort(
    (a, b) =>
      (b.overallScore ?? 0) - (a.overallScore ?? 0) || a.file.localeCompare(b.file),
  );

  if (options.csv) {
    const csvDir = path.dirname(path.resolve(options.csv));
    await mkdir(csvDir, { recursive: true });
    await writeFile(options.csv, formatCsv(rows), 'utf8');
    const top = rows[0];
    const topText = top.text.length > 100 ? `${top.text.slice(0, 97)}...` : top.text;
    io.stdout(
      `Analyzed ${rows.length} draft${rows.length === 1 ? '' : 's'} in ${dir}; wrote ${options.csv}\n` +
        `Top hook: ${top.file} (${top.overallScore}/100${top.grade ? `, ${top.grade}` : ''}${top.tier ? `, ${top.tier}` : ''}) — ${topText}\n`,
    );
    return 0;
  }

  if (options.format === 'json') {
    io.stdout(`${JSON.stringify(rows, null, 2)}\n`);
    return 0;
  }

  const lines = [
    `# HookForge Batch — ${dir}`,
    '',
    `Preset: \`${options.preset}\` · ${rows.length} draft${rows.length === 1 ? '' : 's'}, ranked by overall score`,
    '',
    '| Rank | File | Score | Bar | Grade | Tier | Mechanism | Flags |',
    '| ---: | --- | ---: | --- | --- | --- | --- | ---: |',
  ];
  rows.forEach((row, i) => {
    lines.push(
      `| ${i + 1} | ${row.file.replace(/\|/g, '\\|')} | ${row.overallScore ?? '—'} | \`${scoreBar(row.overallScore)}\` | ${row.grade ?? '—'} | ${row.tier ?? '—'} | ${String(row.mechanism ?? '—').replace(/\|/g, '\\|')} | ${row.flagCount ?? 0} |`,
    );
  });
  lines.push('', `Top hook: **${rows[0].file}** (${rows[0].overallScore}/100) — ${rows[0].text}`, '');
  io.stdout(lines.join('\n'));
  return 0;
}

async function cmdPresets(args, io) {
  const { options, positional } = parseArgs(args, {
    '--format': { key: 'format', type: 'value' },
    '--help': { key: 'help', type: 'boolean' },
    '-h': { key: 'help', type: 'boolean' },
  });
  if (options.help) {
    io.stdout(HELP);
    return 0;
  }
  if (positional.length) throw new CliError(`Unexpected argument: ${positional[0]}\nUsage: hookforge presets`);
  const format = normalizeFormat(options.format);
  const core = await loadCore();
  const presets = normalizePresets(core.PRESETS);
  if (presets.length === 0) {
    throw new CliError('No presets are available from the core engine.');
  }
  if (format === 'json') {
    io.stdout(`${JSON.stringify(presets, null, 2)}\n`);
    return 0;
  }
  const lines = ['HookForge presets:', ''];
  for (const p of presets) {
    const isDefault = p.id === DEFAULT_PRESET ? ' (default)' : '';
    lines.push(`- ${p.id}${isDefault} — ${p.label}${p.description ? `: ${p.description}` : ''}`);
  }
  io.stdout(`${lines.join('\n')}\n`);
  return 0;
}

async function cmdFixtures(args, io) {
  const { options, positional } = parseArgs(args, {
    '--format': { key: 'format', type: 'value' },
    '--help': { key: 'help', type: 'boolean' },
    '-h': { key: 'help', type: 'boolean' },
  });
  if (options.help) {
    io.stdout(HELP);
    return 0;
  }
  if (positional.length) throw new CliError(`Unexpected argument: ${positional[0]}\nUsage: hookforge fixtures`);
  const format = normalizeFormat(options.format);
  const fixturesPath = path.join(REPO_ROOT, 'fixtures', 'hooks.json');
  let data;
  try {
    data = JSON.parse(await readFile(fixturesPath, 'utf8'));
  } catch {
    throw new CliError(`Fixtures file not found or invalid: ${fixturesPath}`);
  }
  const hooks = Array.isArray(data?.hooks) ? data.hooks : [];
  if (format === 'json') {
    io.stdout(`${JSON.stringify(hooks, null, 2)}\n`);
    return 0;
  }
  const lines = [`HookForge fixtures (${hooks.length} calibration hooks):`, ''];
  for (const h of hooks) {
    const text = String(h.text || '');
    const truncated = text.length > 80 ? `${text.slice(0, 77)}...` : text;
    lines.push(`- ${h.id} [${h.expectedTier}] ${h.niche} — ${truncated}`);
  }
  io.stdout(`${lines.join('\n')}\n`);
  return 0;
}

// ---------------------------------------------------------------------------
// Upload toolkit commands (v1.1): pack / title / subtitles / upload-check / plan
// ---------------------------------------------------------------------------
const PLATFORM_ALIASES = {
  youtube: 'youtube-shorts', yt: 'youtube-shorts', shorts: 'youtube-shorts',
  'youtube-shorts': 'youtube-shorts',
  instagram: 'instagram-reels', insta: 'instagram-reels', ig: 'instagram-reels',
  reels: 'instagram-reels', 'instagram-reels': 'instagram-reels',
};

function normalizePlatformArg(raw, { allowBoth = true, fallback = 'both' } = {}) {
  if (raw === undefined) return fallback;
  const v = String(raw).toLowerCase().trim();
  if (allowBoth && v === 'both') return 'both';
  if (PLATFORM_ALIASES[v]) return PLATFORM_ALIASES[v];
  throw new CliError(
    `Bad --platform "${raw}": expected ${allowBoth ? 'both, ' : ''}youtube or instagram.`,
  );
}

function normalizeFormatIn(raw, allowed, fallback) {
  if (raw === undefined) return fallback;
  const f = String(raw).toLowerCase();
  const norm = f === 'markdown' ? 'md' : f;
  if (allowed.includes(norm)) return norm;
  throw new CliError(`Bad --format "${raw}": expected ${allowed.join(' or ')}.`);
}

function flagsMarkdown(flags) {
  if (!Array.isArray(flags) || flags.length === 0) return '✅ No flags.\n';
  return flags
    .map((f) => `- [${f.severity || 'info'}] ${f.message}${f.fix ? ` Fix: ${f.fix}` : ''}`)
    .join('\n') + '\n';
}

const PACK_SPEC = {
  '--topic': { key: 'topic', type: 'value' },
  '--niche': { key: 'niche', type: 'value' },
  '--platform': { key: 'platform', type: 'value' },
  '--cta': { key: 'cta', type: 'value' },
  '--format': { key: 'format', type: 'value' },
  '--out': { key: 'out', type: 'value' },
  '--out-file': { key: 'out', type: 'value' },
  '--help': { key: 'help', type: 'boolean' },
  '-h': { key: 'help', type: 'boolean' },
};

async function cmdPack(args, io) {
  const { options, positional } = parseArgs(args, PACK_SPEC);
  if (options.help) { io.stdout(HELP); return 0; }
  const hook = positional.join(' ').trim();
  if (!hook) {
    throw new CliError(
      'Usage: hookforge pack "<hook text>" [--topic "..."] [--niche gaming] [--platform both]\n' +
      'Example: hookforge pack "Stop doing this Roblox mistake" --topic "Roblox mistakes" --niche gaming',
    );
  }
  const format = normalizeFormatIn(options.format, ['md', 'json', 'txt'], 'md');
  const platform = normalizePlatformArg(options.platform);
  const core = await loadCore();
  let pack;
  try {
    pack = core.generateUploadPack({
      hook, topic: options.topic, niche: options.niche || 'general',
      platform, ctaGoal: options.cta,
    });
  } catch (err) {
    throw new CliError(`Could not generate upload pack: ${err?.message || err}`);
  }
  const content = format === 'json'
    ? JSON.stringify(pack, null, 2)
    : format === 'txt' ? core.formatPackText(pack) : core.formatPackMarkdown(pack);
  await emit(content, options.out, io);
  return 0;
}

const TITLE_SPEC = {
  '--from-hook': { key: 'fromHook', type: 'value' },
  '--topic': { key: 'topic', type: 'value' },
  '--niche': { key: 'niche', type: 'value' },
  '--platform': { key: 'platform', type: 'value' },
  '--format': { key: 'format', type: 'value' },
  '--help': { key: 'help', type: 'boolean' },
  '-h': { key: 'help', type: 'boolean' },
};

async function cmdTitle(args, io) {
  const { options, positional } = parseArgs(args, TITLE_SPEC);
  if (options.help) { io.stdout(HELP); return 0; }
  const format = normalizeFormatIn(options.format, ['md', 'json'], 'md');
  const platform = normalizePlatformArg(options.platform, { allowBoth: false, fallback: 'youtube-shorts' });
  const core = await loadCore();
  if (options.fromHook) {
    const variants = core.generateTitleVariants({
      hook: options.fromHook, topic: options.topic, niche: options.niche,
    });
    if (format === 'json') { io.stdout(`${JSON.stringify(variants, null, 2)}\n`); return 0; }
    const lines = ['# HookForge Title Lab — variants', '',
      `Hook: ${options.fromHook}`, '',
      '| Score | Style | Title |', '| ---: | --- | --- |'];
    for (const v of variants) {
      lines.push(`| ${v.score} (${v.grade}) | ${v.style} | ${String(v.title).replace(/\|/g, '\\|')} |`);
    }
    lines.push('', `Best: **${variants[0].title}** (${variants[0].score}/100)`, '');
    io.stdout(lines.join('\n'));
    return 0;
  }
  const title = positional.join(' ').trim();
  if (!title) {
    throw new CliError(
      'Usage: hookforge title "<title>"  OR  hookforge title --from-hook "<hook>" [--topic "..."]',
    );
  }
  const result = core.scoreTitle(title, { platform });
  if (format === 'json') { io.stdout(`${JSON.stringify(result, null, 2)}\n`); return 0; }
  const lines = [
    `# HookForge Title Lab`, '',
    `## ${result.score}/100 (${result.grade}) — ${title}`, '',
    `\`${scoreBar(result.score)}\` ${result.score}/100`, '',
    `- Length: ${result.length}${result.maxChars ? ` / ${result.maxChars}` : ''} chars`,
    `- Mobile preview: ${result.truncationPreview}${result.truncated ? ' (truncated on mobile)' : ''}`,
    `- Mechanism: ${typeof result.mechanism === 'object' ? (result.mechanism.primary || 'unknown') : result.mechanism}`,
    `- Clickbait risk: ${result.signals?.clickbaitRisk ?? 'unknown'}`,
    '', '## Flags', '', flagsMarkdown(result.flags),
  ];
  io.stdout(lines.join('\n'));
  return 0;
}

const SUBTITLES_SPEC = {
  '--format': { key: 'format', type: 'value' },
  '--wps': { key: 'wps', type: 'value' },
  '--out': { key: 'out', type: 'value' },
  '--out-file': { key: 'out', type: 'value' },
  '--help': { key: 'help', type: 'boolean' },
  '-h': { key: 'help', type: 'boolean' },
};

async function cmdSubtitles(args, io) {
  const { options, positional } = parseArgs(args, SUBTITLES_SPEC);
  if (options.help) { io.stdout(HELP); return 0; }
  const core = await loadCore();

  if (positional[0] === 'check') {
    const file = positional[1];
    if (!file) throw new CliError('Usage: hookforge subtitles check <file.srt|file.vtt>');
    if (!isExistingFile(file)) throw new CliError(`Subtitle file not found: ${file}`);
    const format = normalizeFormatIn(options.format, ['md', 'json'], 'md');
    const text = await readFile(file, 'utf8');
    const result = core.checkSubtitles(text);
    if (format === 'json') { io.stdout(`${JSON.stringify(result, null, 2)}\n`); return 0; }
    const lines = [
      '# HookForge Subtitle Check', '',
      `## ${result.score}/100 — ${result.cueCount} cues, max ${result.maxCps} chars/sec`, '',
      '## Issues', '',
      ...(result.issues?.length
        ? result.issues.map((i) => `- [${i.severity}] ${i.message}`)
        : ['✅ No issues — reading speed and line lengths look fine.']),
      '',
      '_Timing/readability heuristics only; captions still need a human proofread._', '',
    ];
    io.stdout(lines.join('\n'));
    return 0;
  }

  const format = normalizeFormatIn(options.format, ['srt', 'vtt'], 'srt');
  let wps;
  if (options.wps !== undefined) {
    wps = Number(options.wps);
    if (!Number.isFinite(wps) || wps <= 0) {
      throw new CliError(`Bad --wps "${options.wps}": expected a positive number.`);
    }
  }
  if (positional.length === 0) {
    throw new CliError(
      'Usage: hookforge subtitles <script.txt|text...> [--format srt|vtt] [--out file]\n' +
      '       hookforge subtitles check <file.srt>',
    );
  }
  const single = positional.length === 1 ? positional[0] : null;
  let script;
  if (single && isExistingFile(single)) {
    script = await readScriptFile(single, 'Script file');
  } else if (single && looksLikeFilePath(single)) {
    throw new CliError(`File not found: ${single}`);
  } else {
    script = positional.join(' ').trim();
  }
  if (!script) throw new CliError('Script text is empty.');
  const subs = core.generateSubtitles(script, { format, ...(wps ? { wps } : {}) });
  await emit(subs, options.out, io);
  if (!options.out) {
    io.stderr('Note: cue timing is estimated from speaking pace — nudge it against your audio before uploading.\n');
  }
  return 0;
}

const UPLOAD_CHECK_SPEC = {
  '--script': { key: 'script', type: 'value' },
  '--title': { key: 'title', type: 'value' },
  '--caption-file': { key: 'captionFile', type: 'value' },
  '--subtitles': { key: 'subtitles', type: 'value' },
  '--thumbnail': { key: 'thumbnail', type: 'value' },
  '--preset': { key: 'preset', type: 'value' },
  '--platform': { key: 'platform', type: 'value' },
  '--format': { key: 'format', type: 'value' },
  '--out-file': { key: 'outFile', type: 'value' },
  '--help': { key: 'help', type: 'boolean' },
  '-h': { key: 'help', type: 'boolean' },
};

async function cmdUploadCheck(args, io) {
  const { options, positional } = parseArgs(args, UPLOAD_CHECK_SPEC);
  if (options.help) { io.stdout(HELP); return 0; }
  const video = positional[0];
  if (!video) {
    throw new CliError(
      'Usage: hookforge upload-check <video.mp4> [--script hook.txt] [--title "..."] ' +
      '[--caption-file cap.txt] [--platform both]',
    );
  }
  if (!isExistingFile(video)) throw new CliError(`Video file not found: ${video}`);
  const format = normalizeFormatIn(options.format, ['md', 'json'], 'md');
  const platform = normalizePlatformArg(options.platform);
  const core = await loadCore();

  const readinessInput = { platform };
  const detail = { video, platform };

  // Media: specs + loudness (graceful if ffmpeg missing)
  try {
    const specsMod = await import('../media/specs.js');
    const media = await specsMod.analyzeUploadMedia(video, { platform });
    detail.probe = media.probe;
    detail.specs = media.specs;
    detail.loudness = media.loudness;
    detail.fileSizeBytes = media.fileSizeBytes;
    detail.mediaWarnings = media.warnings;
    readinessInput.videoSpecs = media.specs;
    readinessInput.loudness = media.loudness;
    if (options.thumbnail) {
      if (!isExistingFile(options.thumbnail)) {
        throw new CliError(`Thumbnail file not found: ${options.thumbnail}`);
      }
      detail.thumbnail = await specsMod.thumbnailStats(options.thumbnail);
      readinessInput.thumbnail = detail.thumbnail;
    }
  } catch (err) {
    if (err instanceof CliError) throw err;
    io.stderr(`Warning: media checks unavailable (${err?.message || err}); continuing without specs/loudness.\n`);
    detail.mediaWarnings = [String(err?.message || err)];
  }

  if (options.script) {
    const text = await readScriptFile(options.script, 'Script file');
    const preset = options.preset || DEFAULT_PRESET;
    await assertKnownPreset(core, preset);
    const report = await analyzeText(core, text, { preset, format: 'md' });
    detail.hookReport = report;
    readinessInput.hookReport = report;
    readinessInput.safeZoneScore = report.subScores?.safeZone;
  }
  if (options.title) {
    detail.title = core.scoreTitle(options.title, {
      platform: platform === 'instagram-reels' ? 'instagram-reels' : 'youtube-shorts',
    });
    readinessInput.title = options.title;
  }
  if (options.captionFile) {
    const captionText = await readScriptFile(options.captionFile, 'Caption file');
    const platformsToCheck = platform === 'both'
      ? ['youtube-shorts', 'instagram-reels'] : [platform];
    detail.captionChecks = Object.fromEntries(
      platformsToCheck.map((p) => [p, core.checkCaption(captionText, { platform: p })]),
    );
    readinessInput.captionScore = Math.min(
      ...Object.values(detail.captionChecks).map((c) => c.score),
    );
    readinessInput.hashtags = captionText;
  }
  if (options.subtitles) {
    if (!isExistingFile(options.subtitles)) {
      throw new CliError(`Subtitle file not found: ${options.subtitles}`);
    }
    detail.subtitles = core.checkSubtitles(await readFile(options.subtitles, 'utf8'));
    readinessInput.subtitles = detail.subtitles;
  }

  const readiness = core.uploadReadiness(readinessInput);
  detail.readiness = readiness;

  if (format === 'json') {
    await emit(JSON.stringify(detail, null, 2), options.outFile, io);
    return 0;
  }
  const lines = [
    '# HookForge Upload Check', '',
    `Video: \`${video}\` · Platform: ${platform}`, '',
    `## Upload Readiness: ${readiness.readinessPercent}% (${readiness.grade})`, '',
    `\`${scoreBar(readiness.readinessPercent)}\` ${readiness.readinessPercent}/100`, '',
    '| Item | Status | Score | Fix |', '| --- | --- | ---: | --- |',
    ...readiness.items.map((i) =>
      `| ${i.label} | ${i.status} | ${i.score} | ${String(i.fix || '—').replace(/\|/g, '\\|')} |`),
    '',
  ];
  if (detail.specs) {
    lines.push('## Video specs', '',
      ...detail.specs.checks.map((c) => `- [${c.status}] ${c.label}: ${c.detail}${c.fix ? ` Fix: ${c.fix}` : ''}`), '');
  }
  if (detail.loudness) {
    const l = detail.loudness;
    lines.push('## Loudness', '',
      l.available === false
        ? `- Not measured (${l.flags?.[0]?.message || 'unavailable'})`
        : `- Mean ${l.meanVolumeDb} dB, peak ${l.maxVolumeDb} dB — ${l.status}. ${l.guidance || ''}`,
      '');
  }
  if (detail.hookReport) {
    lines.push(`## Hook: ${detail.hookReport.overallScore}/100 (${detail.hookReport.grade})`, '');
  }
  if (detail.title) {
    lines.push(`## Title: ${detail.title.score}/100 (${detail.title.grade}) — ${options.title}`, '',
      flagsMarkdown(detail.title.flags));
  }
  lines.push('## Fix these first (by impact)', '',
    ...(readiness.fixes.length ? readiness.fixes.map((f, i) => `${i + 1}. ${f}`) : ['✅ Nothing blocking. Ship it.']),
    '',
    '_Readiness is a preparation heuristic, not a performance prediction. Platform specs/limits can change — verify in the app._',
    '');
  await emit(lines.join('\n'), options.outFile, io);
  return 0;
}

const PLAN_SPEC = {
  '--niche': { key: 'niche', type: 'value' },
  '--timezone': { key: 'timezone', type: 'value' },
  '--format': { key: 'format', type: 'value' },
  '--help': { key: 'help', type: 'boolean' },
  '-h': { key: 'help', type: 'boolean' },
};

async function cmdPlan(args, io) {
  const { options, positional } = parseArgs(args, PLAN_SPEC);
  if (options.help) { io.stdout(HELP); return 0; }
  if (positional.length) throw new CliError(`Unexpected argument: ${positional[0]}\nUsage: hookforge plan [--niche gaming] [--timezone Asia/Kolkata]`);
  const format = normalizeFormatIn(options.format, ['md', 'json'], 'md');
  const core = await loadCore();
  const plan = core.postingPlan({
    niche: options.niche || 'general',
    timezone: options.timezone || 'Asia/Kolkata',
  });
  io.stdout(format === 'json' ? `${JSON.stringify(plan, null, 2)}\n` : `${core.formatPlanMarkdown(plan)}\n`);
  return 0;
}


const LIBRARY_SPEC = {
  '--type': { key: 'type', type: 'value' },
  '--niche': { key: 'niche', type: 'value' },
  '--mechanism': { key: 'mechanism', type: 'value' },
  '--search': { key: 'search', type: 'value' },
  '--random': { key: 'random', type: 'boolean' },
  '--limit': { key: 'limit', type: 'value' },
  '--format': { key: 'format', type: 'value' },
  '--help': { key: 'help', type: 'boolean' },
  '-h': { key: 'help', type: 'boolean' },
};

async function cmdLibrary(args, io) {
  const { options, positional } = parseArgs(args, LIBRARY_SPEC);
  if (options.help) { io.stdout(HELP); return 0; }
  if (positional.length) throw new CliError(`Unexpected argument: ${positional[0]}\nUsage: hookforge library [--type hooks] [--niche gaming] [--search roblox]`);
  const format = normalizeFormatIn(options.format, ['md', 'json'], 'md');
  let limit = 20;
  if (options.limit !== undefined) {
    limit = Number(options.limit);
    if (!Number.isInteger(limit) || limit <= 0) throw new CliError(`Bad --limit "${options.limit}": expected a positive integer.`);
  }
  const core = await loadCore();
  let items = core.listLibrary({
    type: options.type, niche: options.niche,
    mechanism: options.mechanism, query: options.search,
  });
  const total = items.length;
  if (options.random) {
    const one = items.length ? items[Math.floor(Math.random() * items.length)] : null;
    items = one ? [one] : [];
  } else {
    items = items.slice(0, limit);
  }
  if (format === 'json') {
    io.stdout(`${JSON.stringify({ total, shown: items.length, items }, null, 2)}\n`);
    return 0;
  }
  const stats = core.libraryStats();
  const lines = [`# HookForge Library — ${total} matching of ${stats.total} readymade templates`, ''];
  if (!items.length) lines.push('No templates match. Try a wider search or fewer filters.');
  for (const item of items) {
    lines.push(`## ${item.type} · ${item.style} · ${item.niches.join(', ')}`);
    lines.push('');
    lines.push(item.text);
    if (item.example && item.example !== item.text) lines.push(`\nExample: ${item.example}`);
    lines.push(`\n\`${item.id}\` · ${item.platform} · tags: ${item.tags.join(', ')}`);
    lines.push('');
  }
  if (total > items.length) lines.push(`Showing ${items.length} of ${total}. Use --limit to see more.`);
  io.stdout(`${lines.join('\n')}\n`);
  return 0;
}

// ---------------------------------------------------------------------------
export async function main(argv = process.argv.slice(2), io = null) {
  const out = io || {
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
  };
  try {
    const [command, ...rest] = argv;
    if (command === undefined || command === '--help' || command === '-h' || command === 'help') {
      out.stdout(HELP);
      return 0;
    }
    if (command === '--version' || command === '-v' || command === 'version') {
      out.stdout(`hookforge ${VERSION}\n`);
      return 0;
    }
    switch (command) {
      case 'analyze':
        return await cmdAnalyze(rest, out);
      case 'batch':
        return await cmdBatch(rest, out);
      case 'pack':
        return await cmdPack(rest, out);
      case 'title':
        return await cmdTitle(rest, out);
      case 'subtitles':
        return await cmdSubtitles(rest, out);
      case 'upload-check':
        return await cmdUploadCheck(rest, out);
      case 'plan':
        return await cmdPlan(rest, out);
      case 'library':
        return await cmdLibrary(rest, out);
      case 'presets':
        return await cmdPresets(rest, out);
      case 'fixtures':
        return await cmdFixtures(rest, out);
      default:
        throw new CliError(`Unknown command: ${command}\nRun \`hookforge --help\` for usage.`);
    }
  } catch (err) {
    if (err instanceof CliError) {
      out.stderr(`Error: ${err.message}\n`);
      return err.exitCode;
    }
    // Unexpected failure: still no stack trace for CLI users.
    out.stderr(`Error: ${err?.message || String(err)}\n`);
    return 2;
  }
}

const invokedAsScript =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedAsScript) {
  process.exitCode = await main();
}
