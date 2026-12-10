import {
  decodeJwtPayload,
  userContextFromState,
  userContextFromSessionStorage,
  shouldDisplayForUser,
  sameUserContext,
  PRIMO_JWT_STORAGE_KEY,
} from './primo-user';

function makeJwt(payload: object): string {
  const b64 = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `eyJhbGciOiJFUzI1NiJ9.${b64}.signature`;
}

describe('primo-user', () => {
  describe('decodeJwtPayload', () => {
    it('decodes a base64url payload', () => {
      expect(decodeJwtPayload(makeJwt({ userGroup: 'STAFF' }))).toEqual({ userGroup: 'STAFF' });
    });

    it('returns undefined for malformed input', () => {
      expect(decodeJwtPayload(undefined)).toBeUndefined();
      expect(decodeJwtPayload('not-a-jwt')).toBeUndefined();
      expect(decodeJwtPayload('a.!!!.c')).toBeUndefined();
      expect(decodeJwtPayload(42)).toBeUndefined();
    });
  });

  describe('userContextFromState', () => {
    it('reads isLoggedIn and userGroup from the shell user slice', () => {
      const ctx = userContextFromState({
        user: { isLoggedIn: true, decodedJwt: { userGroup: 'STUDENT' } },
      });
      expect(ctx).toEqual({ isLoggedIn: true, userGroup: 'STUDENT', source: 'store' });
    });

    it('falls back to decoding the raw jwt when decodedJwt is absent', () => {
      const ctx = userContextFromState({
        user: { isLoggedIn: false, jwt: makeJwt({ userGroup: 'GUEST' }) },
      });
      expect(ctx.userGroup).toBe('GUEST');
      expect(ctx.isLoggedIn).toBe(false);
    });

    it('returns unknown for missing or malformed state', () => {
      expect(userContextFromState(undefined).source).toBe('none');
      expect(userContextFromState({}).source).toBe('none');
      expect(userContextFromState({ user: 'nope' }).source).toBe('none');
      expect(userContextFromState({ user: {} }).source).toBe('none');
    });
  });

  describe('userContextFromSessionStorage', () => {
    it('reads the Primo JWT and infers login from the group', () => {
      const storage = { getItem: (k: string) => (k === PRIMO_JWT_STORAGE_KEY ? makeJwt({ userGroup: 'FACULTY' }) : null) };
      expect(userContextFromSessionStorage(storage)).toEqual({ isLoggedIn: true, userGroup: 'FACULTY', source: 'sessionStorage' });
      const guest = { getItem: () => makeJwt({ userGroup: 'GUEST' }) };
      expect(userContextFromSessionStorage(guest).isLoggedIn).toBe(false);
    });

    it('returns unknown when there is no usable token', () => {
      expect(userContextFromSessionStorage({ getItem: () => null }).source).toBe('none');
      expect(userContextFromSessionStorage(undefined).source).toBe('none');
      expect(userContextFromSessionStorage({ getItem: () => { throw new Error('blocked'); } }).source).toBe('none');
    });
  });

  describe('shouldDisplayForUser', () => {
    const guest = { isLoggedIn: false, userGroup: 'GUEST', source: 'store' as const };
    const student = { isLoggedIn: true, userGroup: 'STUDENT', source: 'store' as const };
    const unknown = { source: 'none' as const };

    it('shows to everyone when no restriction is configured', () => {
      expect(shouldDisplayForUser({}, guest)).toBe(true);
      expect(shouldDisplayForUser({ bookmarkThisButtonUserGroups: [] }, guest)).toBe(true);
    });

    it('requireLogin hides from guests and shows to signed-in users', () => {
      const cfg = { bookmarkThisButtonRequireLogin: true };
      expect(shouldDisplayForUser(cfg, guest)).toBe(false);
      expect(shouldDisplayForUser(cfg, student)).toBe(true);
    });

    it('user groups match case-insensitively', () => {
      const cfg = { bookmarkThisButtonUserGroups: ['staff', 'Student'] };
      expect(shouldDisplayForUser(cfg, student)).toBe(true);
      expect(shouldDisplayForUser(cfg, guest)).toBe(false);
    });

    it('fails open when the user context is unknown', () => {
      expect(shouldDisplayForUser({ bookmarkThisButtonRequireLogin: true }, unknown)).toBe(true);
      expect(shouldDisplayForUser({ bookmarkThisButtonUserGroups: ['STAFF'] }, unknown)).toBe(true);
      // group known but login unknown: group rule still applies
      expect(shouldDisplayForUser({ bookmarkThisButtonUserGroups: ['STAFF'] }, { userGroup: 'STUDENT', source: 'store' })).toBe(false);
    });
  });

  describe('sameUserContext', () => {
    it('compares login state and group only', () => {
      expect(sameUserContext({ isLoggedIn: true, userGroup: 'A', source: 'store' }, { isLoggedIn: true, userGroup: 'A', source: 'sessionStorage' })).toBe(true);
      expect(sameUserContext({ isLoggedIn: true, userGroup: 'A', source: 'store' }, { isLoggedIn: true, userGroup: 'B', source: 'store' })).toBe(false);
    });
  });
});
