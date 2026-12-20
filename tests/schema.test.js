import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeHook } from '../src/core/index.js';

const schema = JSON.parse(readFileSync(new URL('../schemas/hook-report.schema.json', import.meta.url), 'utf8'));

// Tiny hand-rolled validator (no ajv dependency): type, required, properties,
// enum, minimum/maximum, items, local $ref, anyOf/oneOf.
function resolve(ref) {
  assert.ok(ref.startsWith('#/'), `unsupported ref ${ref}`);
  return ref.slice(2).split('/').reduce((o, k) => o[k.replace(/~1/g, '/').replace(/~0/g, '~')], schema);
}
function validate(value, sch, path = '$', errors = []) {
  if (sch.$ref) return validate(value, resolve(sch.$ref), path, errors);
  if (sch.anyOf) {
    if (!sch.anyOf.some((s) => validate(value, s, path, []).length === 0)) errors.push(`${path}: no anyOf match`);
    return errors;
  }
  if (sch.oneOf) {
    if (sch.oneOf.filter((s) => validate(value, s, path, []).length === 0).length !== 1) errors.push(`${path}: oneOf mismatch`);
    return errors;
  }
  if (sch.enum && !sch.enum.includes(value)) errors.push(`${path}: ${JSON.stringify(value)} not in enum ${sch.enum}`);
  if (sch.const !== undefined && value !== sch.const) errors.push(`${path}: expected const ${sch.const}`);
  const types = sch.type ? (Array.isArray(sch.type) ? sch.type : [sch.type]) : null;
  if (types) {
    const ok = types.some((t) =>
      t === 'integer' ? Number.isInteger(value)
      : t === 'number' ? typeof value === 'number' && Number.isFinite(value)
      : t === 'array' ? Array.isArray(value)
      : t === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value)
      : t === 'null' ? value === null
      : typeof value === t);
    if (!ok) { errors.push(`${path}: expected ${types.join('|')}, got ${Array.isArray(value) ? 'array' : typeof value}`); return errors; }
  }
  if (typeof value === 'number') {
    if (sch.minimum !== undefined && value < sch.minimum) errors.push(`${path}: ${value} < ${sch.minimum}`);
    if (sch.maximum !== undefined && value > sch.maximum) errors.push(`${path}: ${value} > ${sch.maximum}`);
  }
  if (typeof value === 'string' && sch.minLength !== undefined && value.length < sch.minLength) {
    errors.push(`${path}: shorter than minLength ${sch.minLength}`);
  }
  if (Array.isArray(value) && sch.items) value.forEach((v, i) => validate(v, sch.items, `${path}[${i}]`, errors));
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const req of sch.required || []) if (!(req in value)) errors.push(`${path}: missing required "${req}"`);
    for (const [k, sub] of Object.entries(sch.properties || {})) {
      if (k in value) validate(value[k], sub, `${path}.${k}`, errors);
    }
  }
  return errors;
}

test('schema is versioned draft 2020-12', () => {
  assert.match(schema.$schema, /2020-12/);
  assert.ok(schema.title);
});

test('real reports validate against the schema', () => {
  const samples = [
    "Stop doing this Roblox mistake — it's costing you 10,000 Robux every week",
    "Hey guys welcome back to my channel, in today's video we are going to talk about some stuff",
    '',
  ];
  for (const text of samples) {
    const report = analyzeHook(text);
    const errors = validate(report, schema);
    assert.deepEqual(errors, [], `text=${JSON.stringify(text)}`);
  }
  const withOptions = analyzeHook(samples[0], { preset: 'product-demo', platform: 'instagram-reels', durationSeconds: 4 });
  assert.deepEqual(validate(withOptions, schema), []);
});

test('validator actually catches violations (negative control)', () => {
  const bad = { ...analyzeHook('Stop this mistake now, it costs you 500 views daily'), overallScore: 900, tier: 'amazing' };
  const errors = validate(bad, schema);
  assert.ok(errors.length >= 2, JSON.stringify(errors));
});
