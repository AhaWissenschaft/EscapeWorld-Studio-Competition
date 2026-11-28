export const ACTIONS = {
  route: ['review_clearance', 'compare_route_variants'],
  optics: ['check_reflector_alignment', 'check_receiver_position']
} as const;

export type AdviceDomain = keyof typeof ACTIONS;

export function parseAdvice(text: string, domain: AdviceDomain) {
  if (text.length > 4096) throw new Error('Model output exceeds the advice limit.');
  const value = JSON.parse(text.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i, '$1'));
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2 ||
      !ACTIONS[domain].some(action => action === value.action) ||
      typeof value.explanation !== 'string' || !value.explanation.trim() || value.explanation.length > 800) {
    throw new Error('Model output did not match the planning advice contract.');
  }
  return { action: String(value.action), explanation: value.explanation.trim() };
}
