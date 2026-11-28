export function isJsonConfigResponse(contentType: string | null): boolean {
  return contentType?.split(';', 1)[0].trim().toLowerCase() === 'application/json';
}

export function hasAttestationToken(token: unknown): boolean {
  return typeof token === 'string' && token.trim().length > 0;
}
