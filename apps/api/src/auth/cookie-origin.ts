const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isCookieRequestOriginAllowed(
  method: string,
  hasSessionCookie: boolean,
  origin: string | undefined,
  expectedOrigin: string,
): boolean {
  if (SAFE_METHODS.has(method.toUpperCase()) || !hasSessionCookie) return true;
  return origin === expectedOrigin;
}
