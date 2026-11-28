// Fail closed on stalled or rejected attestation. This does not cancel the SDK request.
export async function awaitAttestation<T>(request: () => Promise<T>, timeoutMs = 10000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('App Check did not issue an attestation token.')), timeoutMs);
    });
    return await Promise.race([Promise.resolve().then(request), deadline]);
  } catch {
    throw new Error('App Check did not issue an attestation token.');
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
