export function boundedDeviceProgress(report: (fraction: number) => void) {
  let last = -1;
  return (fraction: number) => {
    if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1 || fraction <= last) return;
    last = fraction;
    report(fraction);
  };
}
