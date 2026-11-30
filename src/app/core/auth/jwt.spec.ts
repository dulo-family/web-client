import { jwtSubject } from './jwt';

function jwt(payload: object): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'RS256' })}.${encode(payload)}.signature`;
}

describe('jwtSubject', () => {
  it("reads the token's subject", () => {
    expect(jwtSubject(jwt({ sub: '0193f2a1-ada' }))).toBe('0193f2a1-ada');
  });

  it('is null for tokens without a subject, or that are no JWT', () => {
    expect(jwtSubject(jwt({ scope: 'openid' }))).toBeNull();
    expect(jwtSubject('access-1')).toBeNull();
    expect(jwtSubject('a.%%%.c')).toBeNull();
  });
});
