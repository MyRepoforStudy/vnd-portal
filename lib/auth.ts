import type { AuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import { authenticateWithDevMock, authenticateWithLdap } from "@/lib/ldap";

const isDevMode =
  process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_MODE === "true";

export const authOptions: AuthOptions = {
  session: { strategy: "jwt" },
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
};
