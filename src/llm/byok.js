// HookForge bring-your-own-key (BYOK) LLM hook rewrites.
// Zero runtime dependencies. The API key comes only from the `apiKey`
// argument or HOOKFORGE_LLM_API_KEY; it is never hardcoded, written to
// disk, logged, returned, or included in error messages.

const OPENAI_DEFAULT_BASE = 'https://api.openai.com/v1';
const OPENAI_DEFAULT_MODEL = 'gpt-4o-mini';
const GEMINI_DEFAULT_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const GEMINI_DEFAULT_MODEL = 'gemini-1.5-flash';

function summarizeReport(report) {
  if (report == null) return '(no deterministic report provided)';
  if (typeof report === 'string') return report.slice(0, 4000);
  try {
    const seen = new WeakSet();
    const json = JSON.stringify(
      report,
      (key, value) => {
        if (value && typeof value === 'object') {
          if (seen.has(value)) return '[circular]';
          seen.add(value);
        }
        return value;
      },
      2,
    );
    return (json || String(report)).slice(0, 4000);
  } catch {
    return String(report).slice(0, 4000);
  }
}

/**
 * Build the rewrite prompt. Pure and testable: no I/O, no key handling.
 * @param {{text?:string, report?:unknown}} input
 * @returns {{system:string, user:string, prompt:string}}
 */
export function buildRewritePrompt({ text = '', report = null } = {}) {
  const system = [
    'You are HookForge, an expert short-form video hook editor for YouTube Shorts and Instagram Reels.',
    'You rewrite only the opening hook (the first 0-3 seconds, spoken or on-screen text) so viewers keep watching.',
    'Rules: each rewrite must be speakable in under 3 seconds, concrete, honest (no deceptive clickbait the video cannot pay off),',
    'and use a distinct retention mechanism (for example: curiosity gap, pattern interrupt, stakes, specific number/result,',
    'contrarian claim, open loop, direct audience callout, or visual proof).',
    'Respond with strict JSON only — no markdown, no code fences, no commentary — in exactly this shape:',
    '{"rewrites":[{"mechanism":"...","text":"...","rationale":"..."}],"visualCutSuggestion":"..."}',
    'Provide 3 to 5 rewrites. "visualCutSuggestion" is one concrete first-frame / first-cut visual change for the opening seconds.',
  ].join(' ');

  const user = [
    `Original hook text:\n${String(text ?? '').trim() || '(empty)'}`,
    '',
    'Deterministic HookForge analysis report (scores, findings, safe-zone and pacing checks):',
    summarizeReport(report),
    '',
    'Rewrite the hook now. Return strict JSON only: ' +
      '{"rewrites":[{"mechanism":"...","text":"...","rationale":"..."}],"visualCutSuggestion":"..."} ' +
      'with 3 to 5 rewrites, each using a different mechanism.',
  ].join('\n');

  return { system, user, prompt: `${system}\n\n${user}` };
}

function redact(message, key) {
  const s = String(message ?? '');
  return key ? s.split(key).join('[redacted]') : s;
}

function parseModelJson(content, key) {
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('LLM response contained no text content to parse.');
  }
  let cleaned = content.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    if (!parsed) {
      throw new Error(
        redact('LLM response was not valid JSON; expected {"rewrites":[...],"visualCutSuggestion":"..."}.', key),
      );
    }
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.rewrites)) {
    throw new Error('LLM response JSON did not contain a "rewrites" array.');
  }
  const rewrites = parsed.rewrites
    .filter((r) => r && typeof r === 'object' && typeof r.text === 'string' && r.text.trim())
    .slice(0, 5)
    .map((r) => ({
      mechanism: typeof r.mechanism === 'string' && r.mechanism.trim() ? r.mechanism.trim() : 'hook',
      text: r.text.trim(),
      rationale: typeof r.rationale === 'string' ? r.rationale.trim() : '',
    }));
  if (rewrites.length === 0) {
    throw new Error('LLM response contained no usable rewrites.');
  }
  return {
    rewrites,
    visualCutSuggestion:
      typeof parsed.visualCutSuggestion === 'string' ? parsed.visualCutSuggestion.trim() : '',
  };
}

async function readResponseBody(res) {
  if (res && typeof res.json === 'function') return res.json();
  if (res && typeof res.text === 'function') return JSON.parse(await res.text());
  throw new Error('LLM provider returned an unreadable response.');
}

async function throwForHttpError(res, key) {
  let detail = '';
  try {
    if (typeof res.text === 'function') detail = (await res.text()).slice(0, 300);
  } catch {
    /* ignore */
  }
  const status = res?.status ?? 'unknown';
  const err = new Error(
    redact(
      `LLM provider request failed (HTTP ${status}). Check your API key, model, and provider settings.` +
        (detail ? ` Provider said: ${detail}` : ''),
      key,
    ),
  );
  err.code = 'LLM_HTTP_ERROR';
  err.status = res?.status ?? null;
  throw err;
}

/**
 * Generate LLM hook rewrites with the user's own API key.
 * @param {{text?:string, report?:unknown, apiKey?:string,
 *   provider?:string, model?:string, baseUrl?:string, fetchImpl?:Function}} opts
 * @returns {Promise<{rewrites:Array<{mechanism:string,text:string,rationale:string}>,
 *   visualCutSuggestion:string, provider:string, model:string}>}
 */
export async function generateLlmRewrites({
  text,
  report,
  apiKey,
  provider = 'openai',
  model,
  baseUrl,
  fetchImpl,
} = {}) {
  const providerName = String(provider || 'openai').trim().toLowerCase();
  const isOpenAi = providerName === 'openai' || providerName === 'openai-compatible';
  const isGemini = providerName === 'gemini';
  if (!isOpenAi && !isGemini) {
    const err = new Error(
      `Unsupported LLM provider "${providerName}". Supported providers: "openai" ` +
        '(including "openai-compatible") and "gemini".',
    );
    err.code = 'UNSUPPORTED_PROVIDER';
    throw err;
  }
  if (!text || !String(text).trim()) {
    const err = new Error('generateLlmRewrites requires the original hook `text`.');
    err.code = 'INVALID_INPUT';
    throw err;
  }

  const key = String(apiKey || process.env.HOOKFORGE_LLM_API_KEY || '').trim();
  if (!key) {
    const err = new Error(
      'No LLM API key provided. HookForge deterministic analysis works fully offline without one. ' +
        'To enable LLM rewrites, set the HOOKFORGE_LLM_API_KEY environment variable ' +
        '(for example `export HOOKFORGE_LLM_API_KEY=your-key`) or pass `apiKey` to generateLlmRewrites().',
    );
    err.code = 'NO_API_KEY';
    throw err;
  }

  const doFetch = fetchImpl || globalThis.fetch;
  if (typeof doFetch !== 'function') {
    const err = new Error('No fetch implementation available (Node >= 18 provides global fetch, or pass fetchImpl).');
    err.code = 'NO_FETCH';
    throw err;
  }

  const { system, user, prompt } = buildRewritePrompt({ text, report });
  const resolvedModel = model || (isGemini ? GEMINI_DEFAULT_MODEL : OPENAI_DEFAULT_MODEL);
  const base = String(baseUrl || (isGemini ? GEMINI_DEFAULT_BASE : OPENAI_DEFAULT_BASE)).replace(/\/+$/, '');

  let res;
  try {
    if (isGemini) {
      res = await doFetch(`${base}/models/${encodeURIComponent(resolvedModel)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, responseMimeType: 'application/json' },
        }),
      });
    } else {
      res = await doFetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: resolvedModel,
          temperature: 0.7,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
    }
  } catch (err) {
    const e = new Error(redact(`LLM provider request failed: ${err?.message || err}`, key));
    e.code = 'LLM_REQUEST_FAILED';
    throw e;
  }

  if (!res || res.ok === false) await throwForHttpError(res, key);

  let data;
  try {
    data = await readResponseBody(res);
  } catch (err) {
    throw new Error(redact(`LLM provider returned invalid JSON: ${err?.message || err}`, key));
  }

  const content = isGemini
    ? data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join('')
    : data?.choices?.[0]?.message?.content;

  const { rewrites, visualCutSuggestion } = parseModelJson(
    typeof content === 'string' ? content : '',
    key,
  );
  return { rewrites, visualCutSuggestion, provider: providerName, model: resolvedModel };
}

export default { generateLlmRewrites, buildRewritePrompt };
