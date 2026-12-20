import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLlmRewrites, buildRewritePrompt } from '../src/llm/byok.js';

const PAYLOAD = {
  rewrites: [
    { mechanism: 'curiosity-gap', text: 'Why does this 3-second trick fix everything?', rationale: 'Opens a loop' },
    { mechanism: 'direct-warning', text: 'Stop making this mistake today', rationale: 'Stakes' },
    { mechanism: 'stakes-outcome', text: 'Save 10 hours this week with one change', rationale: 'Concrete outcome' },
  ],
  visualCutSuggestion: 'Hard cut to the result on frame one.',
};

function mockFetch(capture, body) {
  return async (url, opts) => {
    capture.url = url; capture.opts = opts;
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) };
  };
}

test('no key -> NO_API_KEY error, deterministic path unaffected', async () => {
  const saved = process.env.HOOKFORGE_LLM_API_KEY;
  delete process.env.HOOKFORGE_LLM_API_KEY;
  try {
    await assert.rejects(
      () => generateLlmRewrites({ text: 'hello hook', fetchImpl: async () => { throw new Error('must not fetch'); } }),
      (err) => err.code === 'NO_API_KEY' && /HOOKFORGE_LLM_API_KEY/.test(err.message),
    );
  } finally {
    if (saved !== undefined) process.env.HOOKFORGE_LLM_API_KEY = saved;
  }
});

test('openai-compatible adapter with mock fetch', async () => {
  const capture = {};
  const body = { choices: [{ message: { content: JSON.stringify(PAYLOAD) } }] };
  const out = await generateLlmRewrites({
    text: 'my weak hook', apiKey: 'sk-test-secret', provider: 'openai', fetchImpl: mockFetch(capture, body),
  });
  assert.equal(out.rewrites.length, 3);
  assert.equal(out.visualCutSuggestion, PAYLOAD.visualCutSuggestion);
  assert.match(capture.url, /\/chat\/completions$/);
  assert.equal(capture.opts.headers.Authorization, 'Bearer sk-test-secret');
  assert.ok(!JSON.stringify(out).includes('sk-test-secret'), 'key must not leak into result');
});

test('gemini adapter uses header key, not URL', async () => {
  const capture = {};
  const body = { candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(PAYLOAD) + '\n```' }] } }] };
  const out = await generateLlmRewrites({
    text: 'my weak hook', apiKey: 'gem-secret', provider: 'gemini', fetchImpl: mockFetch(capture, body),
  });
  assert.equal(out.rewrites.length, 3);
  assert.ok(!capture.url.includes('gem-secret'), 'key must not be in URL');
  const headerValues = Object.values(capture.opts.headers).join(' ');
  assert.ok(headerValues.includes('gem-secret'));
});

test('non-OK response -> clean error without key', async () => {
  const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({}), text: async () => 'unauthorized' });
  await assert.rejects(
    () => generateLlmRewrites({ text: 'x', apiKey: 'sk-secret', fetchImpl }),
    (err) => /401/.test(err.message) && !err.message.includes('sk-secret'),
  );
});

test('buildRewritePrompt is pure and includes the hook', () => {
  const p = buildRewritePrompt({ text: 'my original hook' });
  assert.match(JSON.stringify(p), /my original hook/);
});
