import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateCues,
  generateSubtitles,
  formatTimestamp,
  toSrt,
  toVtt,
  parseSubtitles,
  checkSubtitles,
} from '../src/core/subtitles.js';

const SCRIPT =
  'Stop doing this Roblox mistake. It is costing you ten thousand Robux every single week. ' +
  'Here is the fix nobody talks about, and it takes less than thirty seconds to set up.';

test('generateCues: sequential, non-overlapping, wrapped lines', () => {
  const cues = generateCues(SCRIPT);
  assert.ok(cues.length >= 3, `cues=${cues.length}`);
  cues.forEach((cue, i) => {
    assert.equal(cue.index, i + 1);
    assert.ok(cue.end > cue.start);
    assert.ok(cue.lines.length >= 1 && cue.lines.length <= 2);
    for (const line of cue.lines) assert.ok(line.length <= 38, line);
    if (i > 0) assert.ok(cue.start >= cues[i - 1].end, 'non-overlapping');
  });
  assert.equal(generateCues('').length, 0);
  assert.equal(generateCues('   ').length, 0);
});

test('generateSubtitles: srt and vtt shapes', () => {
  const srt = generateSubtitles(SCRIPT);
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:\d{2},\d{3}\n/);
  const vtt = generateSubtitles(SCRIPT, { format: 'vtt' });
  assert.ok(vtt.startsWith('WEBVTT'));
  assert.match(vtt, /00:00:00\.000 --> 00:00:\d{2}\.\d{3}/);
});

test('formatTimestamp: srt comma, vtt dot, hours roll over', () => {
  assert.equal(formatTimestamp(0), '00:00:00,000');
  assert.equal(formatTimestamp(61.5), '00:01:01,500');
  assert.equal(formatTimestamp(61.5, 'vtt'), '00:01:01.500');
  assert.equal(formatTimestamp(3661.25, 'srt'), '01:01:01,250');
});

test('parse round-trip: cue count, text, and timing preserved', () => {
  for (const format of ['srt', 'vtt']) {
    const original = generateCues(SCRIPT);
    const text = format === 'vtt' ? toVtt(original) : toSrt(original);
    const parsed = parseSubtitles(text); // auto-detect
    assert.equal(parsed.length, original.length, format);
    parsed.forEach((cue, i) => {
      assert.equal(cue.text, original[i].text, format);
      assert.deepEqual(cue.lines, original[i].lines, format);
      assert.ok(Math.abs(cue.start - original[i].start) < 0.001, format);
      assert.ok(Math.abs(cue.end - original[i].end) < 0.001, format);
    });
  }
});

test('parseSubtitles: explicit format and vtt cue settings', () => {
  const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.500 align:center\nHello <b>world</b>\n\n00:00:04.000 --> 00:00:05.000\nSecond line\n';
  const cues = parseSubtitles(vtt, 'vtt');
  assert.equal(cues.length, 2);
  assert.equal(cues[0].start, 1);
  assert.equal(cues[0].end, 3.5);
  assert.equal(cues[0].text, 'Hello world');
});

test('checkSubtitles: clean generated cues score high', () => {
  const result = checkSubtitles(generateSubtitles(SCRIPT));
  assert.ok(result.cueCount >= 3);
  assert.ok(result.score >= 90, `score=${result.score} issues=${JSON.stringify(result.issues)}`);
  assert.ok(result.maxCps <= 20, `maxCps=${result.maxCps}`);
});

test('checkSubtitles: CPS flag on a too-fast cue', () => {
  const fast = [{
    index: 1, start: 0, end: 1,
    text: 'This sentence is way too long to read in one second flat',
    lines: ['This sentence is way too long to', 'read in one second flat'],
  }];
  const result = checkSubtitles(fast);
  assert.ok(result.maxCps > 20);
  assert.ok(result.issues.some((i) => i.code === 'cps-too-fast'));
  assert.ok(result.flags.some((f) => f.code === 'cps-too-fast'));
  assert.ok(result.score < 100);
});

test('checkSubtitles: overlap, long line, too many lines, gap, empty', () => {
  const cues = [
    { index: 1, start: 0, end: 3, text: 'x'.repeat(50), lines: ['x'.repeat(50)] },
    { index: 2, start: 2, end: 4, text: 'a\nb\nc', lines: ['a', 'b', 'c'] },
    { index: 3, start: 9, end: 10, text: '', lines: [''] },
  ];
  const result = checkSubtitles(cues);
  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes('overlapping-cues'), codes.join(','));
  assert.ok(codes.includes('line-too-long'), codes.join(','));
  assert.ok(codes.includes('too-many-lines'), codes.join(','));
  assert.ok(codes.includes('big-gap'), codes.join(','));
  assert.ok(codes.includes('empty-cue'), codes.join(','));
  for (const issue of result.issues) {
    assert.ok(['info', 'warn', 'fail'].includes(issue.severity));
    assert.ok(issue.message.length > 0);
  }
});

test('checkSubtitles: empty input fails gracefully', () => {
  const result = checkSubtitles('');
  assert.equal(result.cueCount, 0);
  assert.equal(result.score, 0);
  assert.ok(result.issues.length >= 1);
});
