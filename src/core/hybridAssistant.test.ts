import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspectDeviceModel, requestHybridJson } from './hybridAssistant';

const configUrl = 'http://localhost:43178/studio/firebase-config.json';
const syntheticConfig = {
  firebase: { projectId: 'synthetic', appId: 'synthetic', apiKey: 'synthetic' }
};

test('readiness checks the text-only model configuration used by the Firebase integration', async (t) => {
  let options: unknown;
  Object.defineProperty(globalThis, 'LanguageModel', {
    configurable: true,
    value: { availability: async (requested: unknown) => { options = requested; return 'available'; } }
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'LanguageModel'));

  assert.equal(await inspectDeviceModel(), 'available');
  assert.deepEqual(options, {
    expectedInputs: [{ type: 'text', languages: ['en'] }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }]
  });
});

test('device-only inference stops if the Chrome API disappears while loading configuration', async (t) => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: { href: 'http://localhost:43178/studio/' } }
  });
  Object.defineProperty(globalThis, 'LanguageModel', {
    configurable: true, value: { availability: async () => 'available', create: async () => {} }
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'LanguageModel');
  });

  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    const url = String(input);
    requests.push(url);
    if (url !== configUrl) throw new Error('Unexpected network request');
    Reflect.deleteProperty(globalThis, 'LanguageModel');
    return Response.json(syntheticConfig);
  });

  await assert.rejects(requestHybridJson('Synthetic, device-only prompt.', false), /Device model unavailable/);
  assert.deepEqual(requests, [configUrl]);
});

test('device-only inference cannot reach a remote origin if the SDK has no Chrome adapter', async (t) => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: { href: 'http://localhost:43178/studio/' } }
  });
  Object.defineProperty(globalThis, 'LanguageModel', {
    configurable: true, value: { availability: async () => 'available', create: async () => {} }
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'LanguageModel');
  });

  // Node uses the real SDK entry point without the Chrome adapter. Intercept all fetches.
  const urls: URL[] = [];
  t.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    const url = new URL(String(input));
    if (url.href === configUrl) return Response.json(syntheticConfig);
    urls.push(url);
    throw new Error('No inference transport available in this test');
  });

  await assert.rejects(requestHybridJson('Synthetic, device-only prompt.', false), /No inference transport available/);
  assert.equal(urls.length, 1);
  assert.equal(urls[0].origin, 'null');
});

test('a local-only web configuration cannot send a consented request without App Check and a cloud model', async (t) => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: { href: 'http://localhost:43178/studio/' } }
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'window'));

  const requests: URL[] = [];
  t.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.href === configUrl) return Response.json(syntheticConfig);
    throw new Error('Unexpected network request');
  });

  await assert.rejects(requestHybridJson('Synthetic prompt.', true), /Firebase cloud configuration is incomplete/);
  assert.ok(requests.every(url => url.href === configUrl));
});
