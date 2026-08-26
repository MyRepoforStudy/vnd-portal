import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const UPLOAD_ROOT = path.join(process.cwd(), "uploads", "documents");

function escapePdfText(s: string): string {
  return s.replace(/[\\()]/g, (c) => `\\${c}`);
}

/** Builds a tiny but structurally valid single-page PDF (correct xref offsets) so seeded documents have a real downloadable file. Content text is ASCII-only placeholder filler - the real (Cyrillic) title lives in the DB, not the PDF body. */
function buildPlaceholderPdf(label: string): Buffer {
  const objs: string[] = [];
  objs.push("<</Type/Catalog/Pages 2 0 R>>");
  objs.push("<</Type/Pages/Kids[3 0 R]/Count 1>>");
  objs.push(
    "<</Type/Page/Parent 2 0 R/Resources<</Font<</F1 5 0 R>>>>/MediaBox[0 0 400 260]/Contents 4 0 R>>"
  );
  const content = `BT /F1 14 Tf 40 200 Td (${escapePdfText(label)}) Tj 0 -20 Td (VND Portal - seed placeholder) Tj ET`;
  objs.push(`<</Length ${Buffer.byteLength(content, "latin1")}>>stream\n${content}\nendstream`);
  objs.push("<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>");

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

async function saveSeedFile(documentId: string, label: string) {
  const dir = path.join(UPLOAD_ROOT, documentId);
  await mkdir(dir, { recursive: true });
  const fileName = "document.pdf";
  await writeFile(path.join(dir, fileName), buildPlaceholderPdf(label));
  return {
    filePath: path.join(documentId, fileName),
    fileName: `${label}.pdf`,
    fileSize: buildPlaceholderPdf(label).length,
    mimeType: "application/pdf",
  };
}

async function main() {
  const adminUid = process.env.ADMIN_LDAP_UID || "admin.user";
  const hrUid = process.env.HR_LDAP_UID || "hr.user";
  const viewerUid = process.env.VIEWER_LDAP_UID || "viewer.user";
  const noneUid = "none.user";

  const admin = await prisma.user.upsert({
    where: { ldapUid: adminUid },
    update: {},
    create: {
      ldapUid: adminUid,
      email: `${adminUid}@bank.local`,
      fullName: "Админ Админов",
      department: "IT",
      role: "ADMIN",
    },
  });

  const hr = await prisma.user.upsert({
    where: { ldapUid: hrUid },
    update: {},
    create: {
      ldapUid: hrUid,
      email: `${hrUid}@bank.local`,
      fullName: "Елена HR-ова",
      department: "HR",
      role: "HR",
    },
  });

  const viewer = await prisma.user.upsert({
    where: { ldapUid: viewerUid },
    update: {},
    create: {
      ldapUid: viewerUid,
      email: `${viewerUid}@bank.local`,
      fullName: "Виктор Вьюеров",
      department: "Комплаенс",
      role: "VIEWER",
    },
  });

  const none = await prisma.user.upsert({
    where: { ldapUid: noneUid },
    update: {},
    create: {
      ldapUid: noneUid,
      email: `${noneUid}@bank.local`,
      fullName: "Асель Нонова",
      department: "Розничный бизнес",
      role: "NONE",
    },
  });

  const lending = await prisma.category.upsert({
    where: { slug: "lending" },
    update: {},
    create: { name: "Кредитование", slug: "lending", order: 0 },
  });
  const retailLending = await prisma.category.upsert({
    where: { slug: "retail-lending" },
    update: {},
    create: { name: "Розничное кредитование", slug: "retail-lending", parentId: lending.id, order: 0 },
  });
  const compliance = await prisma.category.upsert({
    where: { slug: "compliance" },
    update: {},
    create: { name: "Комплаенс", slug: "compliance", order: 1 },
  });
  const hrPolicies = await prisma.category.upsert({
    where: { slug: "hr-policies" },
    update: {},
    create: { name: "HR-политики", slug: "hr-policies", order: 2 },
  });
  const operations = await prisma.category.upsert({
    where: { slug: "operations" },
    update: {},
    create: { name: "Операционные процедуры", slug: "operations", order: 3 },
  });

  async function seedDocument(opts: {
    title: string;
    documentNumber: string;
    categoryId: string;
    summary: string;
    isRestricted?: boolean;
  }) {
    const existing = await prisma.document.findFirst({ where: { documentNumber: opts.documentNumber } });
    if (existing) return existing;

    const document = await prisma.document.create({
      data: {
        title: opts.title,
        documentNumber: opts.documentNumber,
        categoryId: opts.categoryId,
        isRestricted: opts.isRestricted ?? false,
        createdById: hr.id,
        searchText: `${opts.title} ${opts.summary} ${opts.documentNumber}`,
      },
    });

    const saved = await saveSeedFile(document.id, opts.title);
    await prisma.documentVersion.create({
      data: {
        documentId: document.id,
        versionNumber: 1,
        status: "PUBLISHED",
        title: opts.title,
        summary: opts.summary,
        fileName: saved.fileName,
        filePath: saved.filePath,
        fileSize: saved.fileSize,
        mimeType: saved.mimeType,
        authorId: hr.id,
        publishedById: hr.id,
        publishedAt: new Date(),
      },
    });

    return document;
  }

  await seedDocument({
    title: "Положение о розничном кредитовании",
    documentNumber: "ВНД-001",
    categoryId: retailLending.id,
    summary: "Порядок предоставления розничных кредитов физическим лицам",
  });

  await seedDocument({
    title: "Политика ПОД/ФТ",
    documentNumber: "ВНД-014",
    categoryId: compliance.id,
    summary: "Противодействие легализации доходов, полученных преступным путём",
  });

  await seedDocument({
    title: "Положение об оплате труда",
    documentNumber: "ВНД-027",
    categoryId: hrPolicies.id,
    summary: "Порядок начисления заработной платы и премий",
  });

  const restricted = await seedDocument({
    title: "Регламент внутреннего расследования",
    documentNumber: "ВНД-031",
    categoryId: compliance.id,
    summary: "Ограниченный доступ: только Комплаенс и служба безопасности",
    isRestricted: true,
  });
  await prisma.documentAccess.upsert({
    where: { id: `${restricted.id}-dept-seed` },
    update: {},
    create: {
      id: `${restricted.id}-dept-seed`,
      documentId: restricted.id,
      granteeType: "DEPARTMENT",
      department: "Комплаенс",
    },
  });

  await seedDocument({
    title: "Регламент проведения платежей",
    documentNumber: "ВНД-042",
    categoryId: operations.id,
    summary: "Порядок обработки исходящих и входящих платежей",
  });

  const existingRequest = await prisma.accessRequest.findFirst({
    where: { requesterId: none.id, type: "ROLE_GRANT", status: "PENDING" },
  });
  if (!existingRequest) {
    await prisma.accessRequest.create({
      data: {
        type: "ROLE_GRANT",
        requesterId: none.id,
        requestedRole: "VIEWER",
        message: "Нужен доступ для ознакомления с внутренними положениями отдела",
      },
    });
  }

  console.log("Seed complete:");
  console.log(`  ADMIN:  ${adminUid} / любой пароль (AUTH_DEV_MODE)`);
  console.log(`  HR:     ${hrUid} / любой пароль (AUTH_DEV_MODE)`);
  console.log(`  VIEWER: ${viewerUid} / любой пароль (AUTH_DEV_MODE)`);
  console.log(`  NONE:   ${noneUid} / любой пароль (AUTH_DEV_MODE)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
