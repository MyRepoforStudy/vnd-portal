import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Production bootstrap for the very first Admin account - distinct from
 * prisma/seed.ts, which creates fake mock-LDAP test users and must never
 * run against a real deployment.
 *
 * Every LDAP-authenticated user starts at Role.NONE (see lib/auth.ts), so
 * without this there would be no way to promote anyone to ADMIN through the
 * UI - the very first admin has nobody above them to grant access.
 *
 * Pre-creates a User row for ADMIN_LDAP_UID with role=ADMIN and a
 * placeholder email/name. On that person's first real LDAP login,
 * lib/auth.ts's upsert fills in their real email/fullName/department (it
 * only ever *creates* with a role, never overwrites role on update), so the
 * placeholder is transient and never shown anywhere a user would see it.
 * Safe to run on every deploy: no-ops if the row already exists.
 */
async function main() {
  const ldapUid = process.env.ADMIN_LDAP_UID;
  if (!ldapUid) {
    console.log("ADMIN_LDAP_UID is not set - skipping admin bootstrap.");
    return;
  }

  const existing = await prisma.user.findUnique({ where: { ldapUid } });
  if (existing) {
    console.log(`User "${ldapUid}" already exists (role=${existing.role}) - leaving as-is.`);
    return;
  }

  await prisma.user.create({
    data: {
      ldapUid,
      email: `${ldapUid}@placeholder.local`,
      fullName: ldapUid,
      role: "ADMIN",
    },
  });
  console.log(
    `Bootstrapped "${ldapUid}" as ADMIN. Real name/email/department will be filled in automatically on their first LDAP login.`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
