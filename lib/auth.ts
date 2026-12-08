import type { AuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import { authenticateWithDevMock, authenticateWithLdap } from "@/lib/ldap";
import { isSessionExpired, SESSION_EXPIRED_MESSAGE, SESSION_MAX_AGE_SECONDS } from "@/lib/session-policy";

const isDevMode =
  process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_MODE === "true";

export const authOptions: AuthOptions = {
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS },
  logger: {
    // NextAuth logs every session the jwt callback rejects as
    // JWT_SESSION_ERROR with a full stack trace - once per request until the
    // browser drops the cookie. For our own lifetime cap that's the normal
    // end of every working day for every user, not an error, so it would
    // only flood logs and trip error-based alerting. Anything else is still
    // logged the way NextAuth's default logger does (this option replaces
    // it entirely).
    error(code, metadata) {
      if (code === "JWT_SESSION_ERROR" && metadata instanceof Error && metadata.message === SESSION_EXPIRED_MESSAGE) {
        return;
      }
      console.error(`[next-auth][error][${code}]`, `\nhttps://next-auth.js.org/errors#${code.toLowerCase()}`, metadata);
    },
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "LDAP",
      credentials: {
        username: { label: "Логин", type: "text" },
        password: { label: "Пароль", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) return null;

        let ldapUser;
        try {
          ldapUser = isDevMode
            ? await authenticateWithDevMock(credentials.username, credentials.password)
            : await authenticateWithLdap(credentials.username, credentials.password);
        } catch (err) {
          console.error("[auth] LDAP authentication failed with an error:", err);
          return null;
        }

        if (!ldapUser) return null;

        // role is intentionally omitted from `update` - LDAP proves identity,
        // never authorization. A brand-new account always starts at the
        // schema default (Role.NONE); only an Admin can change it afterwards.
        const user = await prisma.user.upsert({
          where: { ldapUid: ldapUser.ldapUid },
          update: {
            email: ldapUser.email,
            fullName: ldapUser.displayName,
            department: ldapUser.department,
            lastLoginAt: new Date(),
          },
          create: {
            ldapUid: ldapUser.ldapUid,
            email: ldapUser.email,
            fullName: ldapUser.displayName,
            department: ldapUser.department,
            lastLoginAt: new Date(),
          },
        });

        await prisma.auditLog.create({
          data: { actorId: user.id, action: "LOGIN" },
        });

        return {
          id: user.id,
          ldapUid: user.ldapUid,
          email: user.email,
          name: user.fullName,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.ldapUid = user.ldapUid;
        token.role = user.role;
        token.loginAt = Date.now();
        return token;
      }
      // Absolute cap measured from sign-in. session.maxAge alone is a
      // *sliding* window - every /api/auth/session refresh re-issues the
      // cookie - so a tab left open would otherwise never expire. Throwing
      // here makes NextAuth treat the session as invalid: getServerSession()
      // returns null and /api/auth/session clears the cookie. middleware.ts
      // applies the same check first, so pages never render with a null
      // session (the layout and page render in parallel, and pages assume
      // the session exists).
      if (isSessionExpired(token.loginAt)) {
        throw new Error(SESSION_EXPIRED_MESSAGE);
      }
      return token;
    },
    // Unlike the JWT (only refreshed at sign-in), the role here is re-read
    // from the DB on every session check - i.e. every server component
    // render and every useSession() call. This is what makes a role change
    // or revocation by an Admin take effect immediately across the app
    // instead of staying live for up to the session's lifetime, which
    // matters more here than in a general-purpose portal given the
    // compliance context (internal regulatory documents).
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.ldapUid = token.ldapUid;

        const dbUser = await prisma.user.findUnique({
          where: { id: token.id },
          select: { role: true },
        });
        session.user.role = dbUser?.role ?? "NONE";
      }
      return session;
    },
  },
  events: {
    async signOut({ token }) {
      if (token?.id) {
        await prisma.auditLog.create({ data: { actorId: token.id, action: "LOGOUT" } });
      }
    },
  },
};
