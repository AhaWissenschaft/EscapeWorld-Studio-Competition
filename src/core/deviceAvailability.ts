// Accept only the documented Chrome Prompt API availability states.
export function normalizeDeviceAvailability(value: unknown): 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unknown' {
  switch (value) {
    case 'available': case 'downloadable': case 'downloading': case 'unavailable': return value;
    default: return 'unknown';
  }
}

export function shouldWaitForDeviceDownload(availability: string, allowCloud: boolean): boolean {
  return !allowCloud && (availability === 'downloadable' || availability === 'downloading');
}

// Availability is a probe, not inference. A timeout cannot cancel the underlying browser API.
export async function probeDeviceAvailability(probe: () => Promise<unknown>, timeoutMs = 5000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<'check-failed'>(resolve => {
      timer = setTimeout(() => resolve('check-failed'), timeoutMs);
    });
    return await Promise.race([Promise.resolve().then(probe).then(normalizeDeviceAvailability), deadline]);
  } catch {
    return 'check-failed' as const;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
