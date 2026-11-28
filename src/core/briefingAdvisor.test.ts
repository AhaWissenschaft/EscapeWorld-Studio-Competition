import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  authorizeBriefCloudFallback, buildBriefingRequest, parseBriefingAdvice, requestBriefingAdvice, type BriefCloudConsent
} from './briefingAdvisor';
import { EXPERIENCE_MODULES, validateExperienceRequirements } from './experienceModules';

const brief = 'Build a laboratory challenge with an optical relay.';
const candidate = {
  requirements: {
    title: 'Optical relay', theme: 'lab', w: 8, d: 6, h: 3,
    moduleIds: [EXPERIENCE_MODULES[0].id], maxPowerW: 150
  },
  questions: ['Would you prefer another warning indicator?'],
  summary: 'Laboratory theme with a bounded equipment list.'
};

test('validated AI advice uses the same requirements as the manual solver input', () => {
  const advice = parseBriefingAdvice(JSON.stringify(candidate));
  assert.deepEqual(advice.requirements, validateExperienceRequirements(candidate.requirements));
  assert.deepEqual(advice.questions, candidate.questions);
  assert.equal(advice.summary, candidate.summary);
});

test('unknown IDs, extra fields, and invalid manual constraints are rejected before review', () => {
  for (const requirements of [
    { ...candidate.requirements, moduleIds: ['invented-module'] },
    { ...candidate.requirements, moduleIds: [EXPERIENCE_MODULES[0].id, EXPERIENCE_MODULES[0].id] },
    { ...candidate.requirements, h: -1 },
    { ...candidate.requirements, hiddenOverride: true }
  ]) {
    assert.throws(() => parseBriefingAdvice(JSON.stringify({ ...candidate, requirements })), /briefing contract/);
  }
  assert.throws(() => parseBriefingAdvice(JSON.stringify({ ...candidate, command: 'apply' })), /briefing contract/);
});

test('an incomplete briefing can return questions without inventing a requirement set', () => {
  const open = { requirements: null, questions: ['What are the room dimensions?'], summary: 'Room dimensions are missing.' };
  assert.deepEqual(parseBriefingAdvice(JSON.stringify(open)), open);
  assert.throws(() => parseBriefingAdvice(JSON.stringify({ ...open, questions: [] })), /briefing contract/);
});

test('model response failures omit the raw response and oversized outputs are rejected', () => {
  assert.throws(() => parseBriefingAdvice('PRIVATE model text'), error => error instanceof Error && !error.message.includes('PRIVATE'));
  assert.throws(() => parseBriefingAdvice(' '.repeat(20_001)), /briefing contract/);
});

test('the request contains only the supplied briefing and allowlisted catalog metadata', () => {
  const enteredBrief = '  Use an optical relay.\nAn ambient light is optional.  ';
  const request = buildBriefingRequest(enteredBrief);
  assert.ok(request.endsWith(JSON.stringify(enteredBrief)));
  assert.match(request, new RegExp(EXPERIENCE_MODULES[0].id));
  assert.throws(() => buildBriefingRequest('too short'), /10–2,000/);
});

test('local default refuses on unsupported hardware without fetching web configuration', async (t) => {
  const requests = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  await assert.rejects(requestBriefingAdvice(brief), /Device model unavailable/);
  assert.equal(requests.mock.callCount(), 0);
});

test('briefing cloud authorization is bound to the exact text and consumed before any retry', async (t) => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: { href: 'http://localhost:43178/studio/' } }
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'window'));
  const requests = t.mock.method(globalThis, 'fetch', async (_input: URL | string) => new Response(null, { status: 404 }));
  const staleConsent = authorizeBriefCloudFallback(brief);

  await assert.rejects(requestBriefingAdvice(brief, { cloudConsent: {} as BriefCloudConsent }), /Authorize cloud fallback/);
  await assert.rejects(requestBriefingAdvice(`${brief} `, { cloudConsent: staleConsent }), /Authorize cloud fallback/);
  await assert.rejects(requestBriefingAdvice(brief, { cloudConsent: staleConsent }), /Authorize cloud fallback/);
  assert.equal(requests.mock.callCount(), 0);

  const cloudConsent = authorizeBriefCloudFallback(brief);
  await assert.rejects(requestBriefingAdvice(brief, { cloudConsent }), /Firebase web configuration is missing/);
  await assert.rejects(requestBriefingAdvice(brief, { cloudConsent }), /Authorize cloud fallback/);
  assert.equal(requests.mock.callCount(), 1);
  assert.equal(String(requests.mock.calls[0].arguments[0]), 'http://localhost:43178/studio/firebase-config.json');
});

test('Gemini requests use the selected guidance language without changing the schema', () => {
  const brief = 'Ein Optikraum mit Spiegel und zwei Sensoren.';
  assert.match(buildBriefingRequest(brief, 'de'), /proposed title in German/);
  assert.match(buildBriefingRequest(brief, 'en'), /proposed title in English/);
  assert.match(buildBriefingRequest(brief, 'de'), /exactly requirements, questions, and summary/);
});

test('consent alone cannot send a brief from the ordinary local release', async (t) => {
  const requests = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  await assert.rejects(requestBriefingAdvice(brief, {
    cloudConsent: authorizeBriefCloudFallback(brief), runtime: { device: 'unavailable', firebase: true, cloud: false }
  }), /Device model unavailable/);
  assert.equal(requests.mock.callCount(), 0);
});
