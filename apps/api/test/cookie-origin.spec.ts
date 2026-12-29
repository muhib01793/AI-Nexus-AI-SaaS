import { isCookieRequestOriginAllowed } from '../src/auth/cookie-origin';

describe('cookie request origin policy', () => {
  const webOrigin = 'https://app.example.test';

  it('requires the configured origin for state-changing requests carrying session cookies', () => {
    expect(isCookieRequestOriginAllowed('POST', true, webOrigin, webOrigin)).toBe(true);
    expect(isCookieRequestOriginAllowed('POST', true, 'https://attacker.example.test', webOrigin)).toBe(false);
    expect(isCookieRequestOriginAllowed('POST', true, undefined, webOrigin)).toBe(false);
  });

  it('does not block safe methods or bearer-only requests without session cookies', () => {
    expect(isCookieRequestOriginAllowed('GET', true, 'https://attacker.example.test', webOrigin)).toBe(true);
    expect(isCookieRequestOriginAllowed('POST', false, 'https://attacker.example.test', webOrigin)).toBe(true);
  });
});
