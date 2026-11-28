import { getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type LanguageModelCreateCoreOptions } from 'firebase/ai';
import { ACTIONS, parseAdvice, type AdviceDomain } from './advice';
import { deviceModel, verifyInferenceSource } from './planningAi';
import type { Language } from '../types';
import { safeDiagnosticFailure } from './diagnosticPrivacy';
import { probeDeviceAvailability, shouldWaitForDeviceDownload } from './deviceAvailability';
import { awaitAttestation } from './attestationDeadline';
import { boundedDeviceProgress } from './deviceProgress';
import { isJsonConfigResponse, hasAttestationToken } from './hybridPrerequisites';

type Config = {
  firebase: FirebaseOptions;
  recaptchaEnterpriseSiteKey?: string;
  cloudModel?: string;
};

function configured(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

async function loadConfig(): Promise<Config> {
  let response: Response;
  try {
    response = await fetch(new URL('./firebase-config.json', window.location.href), {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000)
    });
  } catch {
    // Network errors can expose private URLs; use the existing localized prerequisite message.
    throw new Error('Firebase web configuration is missing.');
  }
  if (!response.ok || !isJsonConfigResponse(response.headers.get('content-type'))) {
    throw new Error('Firebase web configuration is missing.');
  }
  let config: Config | null;
  try {
    config = await response.json() as Config | null;
  } catch {
    // JSON parser errors may contain private configuration fragments.
    throw new Error('Firebase web configuration is incomplete.');
  }
  if (!configured(config?.firebase?.projectId) || !configured(config.firebase.appId) ||
      !configured(config.firebase.apiKey)) {
    throw new Error('Firebase web configuration is incomplete.');
  }
  return config;
}

let configuration: Promise<Config> | undefined;
let appCheck: ReturnType<typeof initializeAppCheck> | undefined;
const deviceTextOptions: LanguageModelCreateCoreOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }]
};
const deviceUnavailable = 'Device model unavailable. Cloud routing is disabled.';

function readConfiguration() {
  configuration ??= loadConfig().catch(error => { configuration = undefined; throw error; });
  return configuration;
}

export async function inspectBriefingRuntime() {
  const [device, config] = await Promise.all([
    inspectDeviceModel(),
    readConfiguration().catch(() => undefined)
  ]);
  const { protocol, hostname } = window.location;
  const projectHost = config?.firebase.projectId;
  const appHosts = [`${projectHost}.web.app`, `${projectHost}.firebaseapp.com`];
  const cloud = Boolean(config && configured(config.cloudModel) && configured(config.recaptchaEnterpriseSiteKey)
    && protocol === 'https:' && appHosts.includes(hostname));
  return { device, firebase: Boolean(config), cloud };
}

export type BriefingRuntime = Awaited<ReturnType<typeof inspectBriefingRuntime>>;

export async function requestDeviceJson(
  prompt: string, responseConstraint: object, ready: () => void, onProgress?: (fraction: number) => void, signal?: AbortSignal
) {
  const model = deviceModel();
  if (!model) throw new Error(deviceUnavailable);
  const stalled = new AbortController();
  const startDeadline = () => setTimeout(() => stalled.abort(), 10 * 60_000);
  let timer = startDeadline();
  let preparing = true;
  const report = boundedDeviceProgress(fraction => {
    if (!preparing) return;
    clearTimeout(timer);
    timer = startDeadline();
    onProgress?.(fraction);
  });
  // Open the real Chrome session directly from the click so first-time downloads retain user activation.
  let session: Awaited<ReturnType<typeof model.create>>;
  try {
    session = await model.create({
      ...deviceTextOptions,
      signal: signal ? AbortSignal.any([signal, stalled.signal]) : stalled.signal,
      monitor: target => target.addEventListener('downloadprogress', ({ loaded }) => report(loaded))
    });
  } catch (error) {
    if (stalled.signal.aborted) throw new Error('The Chrome model download stalled.');
    throw error;
  } finally {
    preparing = false;
    clearTimeout(timer);
  }
  try {
    ready();
    const started = performance.now();
    const text = await session.prompt(prompt, { responseConstraint, signal: AbortSignal.timeout(120_000) });
    return { text, evidence: { source: 'on_device' as const, inferenceMs: Math.round(performance.now() - started), sdk: 'chrome-prompt-api' } };
  } finally {
    session.destroy();
  }
}

export async function inspectDeviceModel() {
  try {
    const model = deviceModel();
    return model ? await probeDeviceAvailability(() => model.availability(deviceTextOptions)) : 'not-exposed';
  }
  catch { return 'check-failed'; }
}

export async function requestHybridJson(
  prompt: string,
  allowCloud: boolean,
  onProgress?: (fraction: number) => void,
  responseConstraint?: object
) {
  const started = performance.now();
  const availability = await inspectDeviceModel();
  if (!allowCloud && !['available', 'downloadable', 'downloading'].includes(availability)) {
    throw new Error(deviceUnavailable);
  }

  const config = await readConfiguration();
  const { cloudModel, recaptchaEnterpriseSiteKey } = config;
  const cloudConfigured = configured(cloudModel) && configured(recaptchaEnterpriseSiteKey);
  if (allowCloud && !cloudConfigured) throw new Error('Firebase cloud configuration is incomplete.');
  const name = allowCloud ? 'engineering-consented-hybrid' : 'engineering-device-only';
  const app = getApps().find(existing => existing.name === name) ?? initializeApp(config.firebase, name);

  // Separate app instances keep App Check initialization and token traffic out of device-only requests.
  let appCheckTokenObtained = false;
  if (allowCloud && cloudConfigured) {
    appCheck ??= initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaEnterpriseSiteKey),
      isTokenAutoRefreshEnabled: false
    });
    const attestation = appCheck;
    const result = await awaitAttestation(() => getToken(attestation));
    if (!hasAttestationToken(result.token)) throw new Error('App Check did not issue an attestation token.');
    appCheckTokenObtained = true;
  }

  if (!allowCloud && !deviceModel()) throw new Error(deviceUnavailable);
  const model = getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), {
    mode: allowCloud ? InferenceMode.PREFER_ON_DEVICE : InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: {
      createOptions: deviceTextOptions,
      promptOptions: responseConstraint ? { responseConstraint } : undefined
    },
    inCloudParams: allowCloud && cloudConfigured
      ? { model: cloudModel, generationConfig: { responseMimeType: 'application/json' } }
      : undefined
  }, {
    timeout: 30_000,
    // The SDK can call its cloud transport if it could not construct a Chrome adapter.
    baseUrl: allowCloud ? undefined : 'about:blank'
  });

  // PREFER_ON_DEVICE already routes to the cloud while the local model is unready.
  if (shouldWaitForDeviceDownload(availability, allowCloud)) {
    await model.initializeDeviceModel(onProgress ? boundedDeviceProgress(onProgress) : undefined);
  }

  const inferenceStarted = performance.now();
  const { response } = await model.generateContent(prompt);
  const source = verifyInferenceSource(response.inferenceSource, allowCloud);
  return {
    text: response.text(),
    evidence: {
      sdk: 'firebase/ai',
      mode: allowCloud ? 'prefer-on-device' : 'only-on-device',
      source, availability, appCheckTokenObtained,
      inferenceMs: Math.round(performance.now() - inferenceStarted),
      elapsedMs: Math.round(performance.now() - started),
      cloudModel: source === 'in_cloud' ? cloudModel : undefined
    }
  };
}

export async function requestPlanningAdvice(
  domain: AdviceDomain,
  facts: Readonly<Record<string, boolean | number>>,
  language: Language,
  allowCloud: boolean,
  onProgress: (fraction: number) => void
) {
  const bounded = domain === 'optics'
    ? { valid: facts.valid === true, reflections: Math.min(100, Math.max(0, Number(facts.reflections) || 0)) }
    : {
        allStationsReachable: facts.allStationsReachable === true,
        allExitsClear: facts.allExitsClear === true,
        bottlenecks: Math.min(1000, Math.max(0, Number(facts.bottlenecks) || 0))
      };
  const prompt = [
    'Give one human-reviewable planning suggestion for the supplied deterministic result.',
    'Never assert legal compliance, safety clearance, or real-world readiness.',
    'Return only a JSON object with keys action and explanation.',
    `Choose one action from: ${ACTIONS[domain].join(', ')}.`,
    `Write the explanation in ${language === 'de' ? 'German' : 'English'} (800 characters maximum).`,
    `Model summary: ${JSON.stringify(bounded)}`
  ].join('\n');
  const { text, evidence } = await requestHybridJson(prompt, allowCloud, onProgress);
  return { ...parseAdvice(text, domain), ...evidence };
}

export async function runHybridDiagnostic(allowCloud: boolean, onProgress: (fraction: number | null) => void = () => {}) {
  // Fixed synthetic fixture, independent of any open room, selection or brief.
  const info = {
    schema: 'escape-world-hybrid-diagnostic-1',
    timestamp: new Date().toISOString(),
    browser: navigator.userAgent,
    secureContext: globalThis.isSecureContext,
    deviceModelAvailability: await inspectDeviceModel(),
    requestedMode: allowCloud ? 'prefer-on-device' : 'only-on-device'
  };
  if (shouldWaitForDeviceDownload(info.deviceModelAvailability, allowCloud)) {
    onProgress(null);
  }
  const started = performance.now();
  try {
    const result = await requestPlanningAdvice('optics', { valid: true, reflections: 0 }, 'en', allowCloud, onProgress);
    return {
      ...info, status: 'passed', structuredResponseValid: true,
      action: result.action, sdk: result.sdk, mode: result.mode,
      source: result.source, availability: result.availability,
      appCheckTokenObtained: result.appCheckTokenObtained,
      inferenceMs: result.inferenceMs, elapsedMs: result.elapsedMs,
      cloudModel: result.cloudModel
    };
  } catch (error) {
    // Keep raw response, credentials, project URLs and exception details out of exported evidence.
    return {
      ...info, status: 'failed', elapsedMs: Math.round(performance.now() - started),
      ...safeDiagnosticFailure(error)
    };
  }
}

export type HybridDiagnostic = Awaited<ReturnType<typeof runHybridDiagnostic>>;
