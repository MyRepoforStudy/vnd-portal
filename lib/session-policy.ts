// Session lifetime policy, shared by lib/auth.ts (Node) and middleware.ts
// (Edge runtime) - so no Prisma or other Node-only imports here.

/**
 * How long a sign-in stays valid, counted from the moment of login. Default
 * 8 hours (one working day); NextAuth's own default is 30 days, far too long
 * for a bank: LDAP is only consulted at sign-in, so someone disabled in AD
 * keeps a working session until it expires.
 */
const parsedHours = Number(process.env.SESSION_MAX_HOURS);
export const SESSION_MAX_AGE_SECONDS = Math.round(
  (Number.isFinite(parsedHours) && parsedHours > 0 ? parsedHours : 8) * 60 * 60
);

export const SESSION_EXPIRED_MESSAGE = "Session exceeded its maximum lifetime; sign-in required";

/**
 * True if a token's sign-in is older than the allowed lifetime. Tokens
 * issued before loginAt existed count as expired (a one-time re-login).
 *
 * Unlike the role, loginAt is fixed when the JWT is issued, so reading it
 * from the token (as middleware does) can never be stale - which is why this
 * check is safe in middleware while a role check was not.
 */
export function isSessionExpired(loginAt: number | undefined, now: number = Date.now()): boolean {
  return !loginAt || now - loginAt > SESSION_MAX_AGE_SECONDS * 1000;
}
