/**
 * Helpers for reading the signed-in user's context from the Primo NDE shell.
 *
 * The shell keeps a `user` slice in its NgRx store containing `isLoggedIn`
 * and the decoded Primo JWT, whose `userGroup` is the institution's Alma user
 * group code (e.g. GUEST for anonymous visitors). The same JWT is also kept in
 * sessionStorage under `primoExploreJwt`, which is used as a fallback when the
 * store cannot be injected.
 *
 * Everything here is deliberately defensive: Primo does not document these
 * structures, so any unexpected shape yields an "unknown" context rather than
 * an error, and callers treat unknown permissively.
 */
import { TalisAspireConfig } from './talis-aspire.config';

export interface PrimoUserContext {
  /** true/false when known, undefined when it could not be determined */
  isLoggedIn?: boolean;
  /** Alma user group code, e.g. GUEST, STUDENT, STAFF; undefined when unknown */
  userGroup?: string;
  /** Where the context came from, for diagnostics */
  source: 'store' | 'sessionStorage' | 'none';
}

export const UNKNOWN_USER_CONTEXT: PrimoUserContext = { source: 'none' };

export const PRIMO_JWT_STORAGE_KEY = 'primoExploreJwt';

/**
 * Decode the payload of a JWT without verifying it. Returns undefined for
 * anything that is not a well-formed three-part token with a JSON payload.
 */
export function decodeJwtPayload(token: unknown): Record<string, any> | undefined {
  if (typeof token !== 'string') {
    return undefined;
  }
  const parts = token.split('.');
  if (parts.length < 2) {
    return undefined;
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json);
    return payload && typeof payload === 'object' ? payload : undefined;
  } catch {
    return undefined;
  }
}

function coerceLoggedIn(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'true') return true;
    if (v === 'false') return false;
  }
  return undefined;
}

function coerceGroup(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  return undefined;
}

/**
 * Build a user context from the shell's NgRx root state.
 */
export function userContextFromState(state: any): PrimoUserContext {
  const user = state?.user;
  if (!user || typeof user !== 'object') {
    return UNKNOWN_USER_CONTEXT;
  }
  const decoded =
    user.decodedJwt && typeof user.decodedJwt === 'object'
      ? user.decodedJwt
      : decodeJwtPayload(user.jwt);
  const isLoggedIn = coerceLoggedIn(user.isLoggedIn);
  const userGroup = coerceGroup(decoded?.userGroup);
  if (isLoggedIn === undefined && userGroup === undefined) {
    return UNKNOWN_USER_CONTEXT;
  }
  return { isLoggedIn, userGroup, source: 'store' };
}

/**
 * Build a user context from the Primo JWT kept in sessionStorage. Used when
 * the shell store is unavailable. `isLoggedIn` is inferred: the JWT carries
 * GUEST for anonymous visitors.
 */
export function userContextFromSessionStorage(
  storage: Pick<Storage, 'getItem'> | undefined = typeof sessionStorage !==
  'undefined'
    ? sessionStorage
    : undefined,
): PrimoUserContext {
  try {
    const payload = decodeJwtPayload(storage?.getItem(PRIMO_JWT_STORAGE_KEY));
    const userGroup = coerceGroup(payload?.['userGroup']);
    if (!userGroup) {
      return UNKNOWN_USER_CONTEXT;
    }
    return {
      isLoggedIn: userGroup.toUpperCase() !== 'GUEST',
      userGroup,
      source: 'sessionStorage',
    };
  } catch {
    return UNKNOWN_USER_CONTEXT;
  }
}

/**
 * Whether the bookmark button should be shown to this user, honouring
 * `bookmarkThisButtonRequireLogin` and `bookmarkThisButtonUserGroups`.
 *
 * Fault tolerant by design: when the relevant fact about the user is unknown
 * the button is shown, so a change in the Primo shell can never silently hide
 * the button for everyone.
 */
export function shouldDisplayForUser(
  config: Pick<
    TalisAspireConfig,
    'bookmarkThisButtonRequireLogin' | 'bookmarkThisButtonUserGroups'
  >,
  user: PrimoUserContext,
): boolean {
  const requireLogin = config.bookmarkThisButtonRequireLogin ?? false;
  const groups = config.bookmarkThisButtonUserGroups ?? [];

  if (requireLogin && user.isLoggedIn === false) {
    return false;
  }
  if (groups.length > 0 && user.userGroup !== undefined) {
    const wanted = groups.map((g) => g.toUpperCase());
    return wanted.includes(user.userGroup.toUpperCase());
  }
  return true;
}

/**
 * Two contexts are the same for display purposes when login state and group
 * match; used to avoid re-rendering on unrelated store emissions.
 */
export function sameUserContext(a: PrimoUserContext, b: PrimoUserContext): boolean {
  return a.isLoggedIn === b.isLoggedIn && a.userGroup === b.userGroup;
}
