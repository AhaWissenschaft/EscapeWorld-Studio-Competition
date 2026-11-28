// Export only fixed public labels, never exception-provided text or codes.
const reasons = [
  'Device model unavailable. Cloud routing is disabled.',
  'Firebase web configuration is missing.',
  'Firebase web configuration is incomplete.',
  'Firebase cloud configuration is incomplete.',
  'App Check did not issue an attestation token.'
] as const;

export function safeDiagnosticFailure(error: unknown) {
  const reason = error instanceof Error ? reasons.find(value => value === error.message) : undefined;
  return { code: reason ? 'prerequisite-failed' : 'diagnostic-failed', reason };
}
