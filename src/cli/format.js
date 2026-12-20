// HookForge CLI formatters — pure functions, no core/media/llm imports,
// so they can be unit-tested against any report matching the contract.

export const CSV_COLUMNS = [
  'file',
  'overallScore',
  'grade',
  'tier',
  'mechanism',
  'hookStrength',
  'pacing',
  'clarity',
  'payoff',
  'specificity',
  'safeZone',
  'wordCount',
  'wordsPerSecond',
  'flagCount',
];

const SUB_SCORE_LABELS = [
  ['hookStrength', 'Hook strength'],
  ['pacing', 'Pacing'],
  ['clarity', 'Clarity'],
  ['payoff', 'Payoff'],
  ['specificity', 'Specificity'],
  ['safeZone', 'Safe zone'],
];

/** Unicode score bar, e.g. scoreBar(80) === '████████░░' (10 cells). */
export function scoreBar(score, width = 10) {
  const n = Number(score);
  const clamped = Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
  const filled = Math.round((clamped / 100) * width);
  return '█'.repeat(filled) + '░'.repeat(Math.max(0, width - filled));
}

function fmtNum(value, digits = 2) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(digits)));
}

function fmtScore(value) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n) ? String(Math.round(n)) : String(value);
}

function fmtConfidence(value) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  // Contract confidence is 0..1; tolerate an already-percent value.
  return `${Math.round(n <= 1 ? n * 100 : n)}%`;
}

function escapeMdCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function textOf(item) {
  if (item === null || item === undefined) return '';
  if (typeof item === 'string') return item;
  return item.message || item.text || item.label || item.code || JSON.stringify(item);
}

function severityIcon(severity) {
  switch (String(severity || '').toLowerCase()) {
    case 'error':
    case 'critical':
    case 'high':
      return '🔴';
    case 'warning':
    case 'warn':
    case 'medium':
      return '⚠️';
    case 'info':
    case 'low':
      return '🔵';
    case 'success':
    case 'ok':
      return '✅';
    default:
      return '•';
  }
}

function describeBox(box) {
  if (!box) return '—';
  if (typeof box === 'string') return box;
  if (typeof box === 'object') {
    const label = box.label || box.placement || box.name;
    const coords = ['x', 'y', 'width', 'height']
      .filter((k) => box[k] !== undefined)
      .map((k) => `${k}=${fmtNum(box[k])}`)
      .join(', ');
    if (label && coords) return `${label} (${coords})`;
    if (label) return String(label);
    if (coords) return coords;
    return JSON.stringify(box);
  }
  return String(box);
}

function formatMediaSection(media) {
  const lines = ['', '## Media', ''];
  if (!media || media.available === false) {
    lines.push('⚠️ Media analysis unavailable (ffmpeg not found or video could not be probed).');
    for (const w of media?.warnings || []) lines.push(`- ${textOf(w)}`);
    return lines;
  }
  const probe = media.probe || {};
  lines.push('| Property | Value |', '| --- | --- |');
  lines.push(`| Duration | ${probe.durationSeconds !== undefined ? `${fmtNum(probe.durationSeconds)}s` : '—'} |`);
  lines.push(
    `| Resolution | ${probe.width && probe.height ? `${probe.width}×${probe.height}` : '—'} |`,
  );
  lines.push(`| FPS | ${fmtNum(probe.fps)} |`);
  lines.push(`| Audio | ${probe.hasAudio ? 'yes' : 'no'} |`);
  lines.push('');

  const cuts = Array.isArray(media.sceneCuts) ? media.sceneCuts : [];
  const earlyCuts = cuts.filter((c) => Number(c?.time ?? c) <= 5);
  lines.push(
    `- **Scene cuts:** ${cuts.length} total, ${earlyCuts.length} in the first 0–5s` +
      (earlyCuts.length
        ? ` (at ${earlyCuts.map((c) => `${fmtNum(c?.time ?? c)}s`).join(', ')})`
        : ' — no visual change in the hook window'),
  );

  const silence = media.silence || {};
  const opening = Number(silence.openingSilenceSeconds);
  if (silence.hasAudio === false || probe.hasAudio === false) {
    lines.push('- ⚠️ **No audio track** — viewers get no spoken hook.');
  } else if (Number.isFinite(opening) && opening > 0.5) {
    lines.push(
      `- ⚠️ **Opening silence / dead air:** ${fmtNum(opening)}s before the first sound` +
        (silence.firstSoundAt !== undefined && silence.firstSoundAt !== null
          ? ` (first sound at ${fmtNum(silence.firstSoundAt)}s)`
          : '') +
        ' — trim it, viewers swipe away during dead air.',
    );
  } else if (Number.isFinite(opening)) {
    lines.push(`- ✅ Opening silence: ${fmtNum(opening)}s (first sound starts promptly).`);
  }

  const frames = Array.isArray(media.frames) ? media.frames : [];
  if (frames.length) {
    lines.push('', '**Frames:**', '');
    for (const f of frames) {
      lines.push(`- ${fmtNum(f?.time)}s — \`${f?.path ?? f}\``);
    }
  }
  if (media.contactSheet?.path) {
    lines.push('', `**Contact sheet:** \`${media.contactSheet.path}\``);
  }
  for (const w of media.warnings || []) lines.push(`- ⚠️ ${textOf(w)}`);
  return lines;
}

/**
 * Render a hook report as Markdown.
 * @param {object} report Contract report from analyzeHook().
 * @param {object} [extras] Optional { media, llm, llmRewrites,
 *   visualCutSuggestion, sourceFile, file } additions.
 */
export function formatMarkdown(report, extras = {}) {
  const r = report || {};
  const media = extras.media || r.media || null;
  const llm = extras.llm || r.llm || null;
  const llmRewrites = extras.llmRewrites || llm?.rewrites || r.llmRewrites || null;
  const visualCut =
    extras.visualCutSuggestion || llm?.visualCutSuggestion || r.visualCutSuggestion || null;
  const sourceFile = extras.sourceFile || extras.file || r.sourceFile || null;

  const lines = ['# HookForge Report', ''];
  if (sourceFile) lines.push(`**Source:** \`${sourceFile}\``, '');

  const overall = r.overallScore;
  lines.push(
    `## Overall: ${fmtScore(overall)}/100${r.grade ? ` (${r.grade})` : ''}${r.tier ? ` — ${r.tier}` : ''}`,
    '',
    `\`${scoreBar(overall)}\` ${fmtScore(overall)}/100`,
    '',
  );

  const input = r.input || {};
  if (input.text) lines.push(`> ${String(input.text).replace(/\r?\n/g, ' ')}`, '');
  const metaBits = [];
  if (input.preset || r.meta?.preset) metaBits.push(`Preset: \`${input.preset || r.meta.preset}\``);
  if (input.platform) metaBits.push(`Platform: \`${input.platform}\``);
  if (metaBits.length) lines.push(metaBits.join(' · '), '');

  // Sub-scores
  const sub = r.subScores || {};
  lines.push('## Sub-scores', '', '| Metric | Score | Bar |', '| --- | ---: | --- |');
  for (const [key, label] of SUB_SCORE_LABELS) {
    lines.push(`| ${label} | ${fmtScore(sub[key])} | \`${scoreBar(sub[key])}\` |`);
  }
  lines.push('');

  // Mechanism
  const mech = r.mechanism || {};
  lines.push('## Mechanism', '');
  lines.push(
    `- **Primary:** ${mech.primary || '—'} (confidence ${fmtConfidence(mech.confidence)})`,
  );
  const signals = Array.isArray(mech.signals) ? mech.signals : [];
  if (signals.length) {
    lines.push(`- **Signals:** ${signals.map((s) => escapeMdCell(textOf(s))).join(', ')}`);
  }
  lines.push('');

  // Pacing
  const pacing = r.pacing || {};
  lines.push(
    '## Pacing',
    '',
    '| Metric | Value |',
    '| --- | --- |',
    `| Words | ${fmtNum(pacing.wordCount, 0)} |`,
    `| Duration | ${pacing.durationSeconds !== undefined && pacing.durationSeconds !== null ? `${fmtNum(pacing.durationSeconds)}s` : '—'} |`,
    `| Words/sec (overall) | ${fmtNum(pacing.wordsPerSecond)} |`,
    `| Words/sec (0–3s) | ${fmtNum(pacing.wps0to3)} |`,
    `| Words/sec (0–5s) | ${fmtNum(pacing.wps0to5)} |`,
    `| Status | ${pacing.status || '—'} |`,
    '',
  );

  // Flags
  const flags = Array.isArray(r.flags) ? r.flags : [];
  lines.push('## Flags', '');
  if (!flags.length) {
    lines.push('✅ No flags — nothing obviously working against this hook.');
  } else {
    for (const flag of flags) {
      const sev = flag?.severity ? ` _(${flag.severity})_` : '';
      const code = flag?.code ? ` \`${flag.code}\`` : '';
      lines.push(`- ${severityIcon(flag?.severity)}${code}${sev} ${textOf(flag)}`);
    }
  }
  lines.push('');

  // Recommendations
  const recs = Array.isArray(r.recommendations) ? r.recommendations : [];
  lines.push('## Recommendations', '');
  if (!recs.length) lines.push('None — keep the structure and test a variant.');
  else recs.forEach((rec, i) => lines.push(`${i + 1}. ${textOf(rec)}`));
  lines.push('');

  // Rewrites
  const rewrites = Array.isArray(r.rewrites) ? r.rewrites : [];
  lines.push('## Rewrites', '');
  if (!rewrites.length) {
    lines.push('No rewrites generated.');
  } else {
    for (const rw of rewrites) {
      const mechLabel = rw?.mechanism ? `**[${rw.mechanism}]** ` : '';
      lines.push(`- ${mechLabel}${rw?.text ?? textOf(rw)}`);
      if (rw?.rationale) lines.push(`  - _${rw.rationale}_`);
    }
  }
  lines.push('');

  // Safe zone
  const sz = r.safeZone || {};
  lines.push('## Safe zone', '');
  if (sz.platform) lines.push(`- **Platform:** ${sz.platform}`);
  if (sz.box) lines.push(`- **Caption box:** ${describeBox(sz.box)}`);
  if (sz.score !== undefined) {
    lines.push(`- **Score:** ${fmtScore(sz.score)}/100 \`${scoreBar(sz.score)}\``);
  }
  const violations = Array.isArray(sz.violations) ? sz.violations : [];
  if (violations.length) {
    for (const v of violations) lines.push(`- ⚠️ ${textOf(v)}`);
  } else if (sz.safe !== false) {
    lines.push('- ✅ Captions sit inside the safe zone — no violations.');
  } else {
    lines.push('- ⚠️ Captions may be covered by platform UI.');
  }

  if (media) lines.push(...formatMediaSection(media));

  if (llmRewrites?.length || visualCut) {
    lines.push('', '## LLM rewrites (BYOK)', '');
    for (const rw of llmRewrites || []) {
      const mechLabel = rw?.mechanism ? `**[${rw.mechanism}]** ` : '';
      lines.push(`- ${mechLabel}${rw?.text ?? textOf(rw)}`);
      if (rw?.rationale) lines.push(`  - _${rw.rationale}_`);
    }
    if (visualCut) lines.push('', `**Visual cut suggestion:** ${textOf(visualCut)}`);
  }

  lines.push('');
  return lines.join('\n');
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Normalize a batch row: accepts a flat row or { file, report }. */
export function toCsvRow(row) {
  if (!row || typeof row !== 'object') return {};
  if (!row.report) return row;
  const r = row.report;
  const sub = r.subScores || {};
  return {
    file: row.file ?? '',
    overallScore: r.overallScore,
    grade: r.grade,
    tier: r.tier,
    mechanism: r.mechanism?.primary,
    hookStrength: sub.hookStrength,
    pacing: sub.pacing,
    clarity: sub.clarity,
    payoff: sub.payoff,
    specificity: sub.specificity,
    safeZone: sub.safeZone,
    wordCount: r.pacing?.wordCount,
    wordsPerSecond: r.pacing?.wordsPerSecond,
    flagCount: Array.isArray(r.flags) ? r.flags.length : 0,
  };
}

/** CSV for batch rows, with the contract column order and proper escaping. */
export function formatCsv(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const lines = [CSV_COLUMNS.join(',')];
  for (const raw of list) {
    const row = toCsvRow(raw);
    lines.push(CSV_COLUMNS.map((col) => csvEscape(row[col])).join(','));
  }
  return lines.join('\n') + '\n';
}

export default { formatMarkdown, formatCsv, scoreBar, toCsvRow, CSV_COLUMNS };
