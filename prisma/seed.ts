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

async function saveSeedFile(documentId: string, title: string, documentNumber: string) {
  const dir = path.join(UPLOAD_ROOT, documentId);
  await mkdir(dir, { recursive: true });
  const fileName = "document.pdf";
  // The built-in PDF font has no Cyrillic, so the page body only carries an
  // ASCII label; the real (Cyrillic) title is the DB record and file name.
  const pdf = buildPlaceholderPdf(`Sample document ${documentNumber.replace(/[^\x20-\x7e]/g, "")}`.trim());
  await writeFile(path.join(dir, fileName), pdf);
  return {
    filePath: path.join(documentId, fileName),
    fileName: `${title}.pdf`,
    fileSize: pdf.length,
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

  // Same top-level structure as migration *_library_structure creates on an
  // empty production install, plus a few subcategories to exercise nesting.
  async function category(slug: string, name: string, icon: string, order: number, parentId?: string) {
    return prisma.category.upsert({
      where: { slug },
      update: {},
      create: { slug, name, icon, order, parentId },
    });
  }
  const normative = await category("normative", "Нормативные документы", "scale", 0);
  const policies = await category("policies", "Политики", "scale", 0, normative.id);
  const regulations = await category("regulations", "Положения", "scale", 1, normative.id);
  const processes = await category("processes", "Бизнес-процессы и регламенты", "workflow", 1);
  const instructions = await category("instructions", "Инструкции", "book", 2);
  const hrDocs = await category("hr", "Кадровые документы", "users", 3);
  const infosec = await category("infosec", "Информационная безопасность", "shield", 4);
  await category("finance", "Финансовые документы", "wallet", 5);
  await category("administrative", "Административные документы", "building", 6);
  const templates = await category("templates", "Формы и шаблоны", "template", 7);
  await category("other", "Прочие документы", "folder", 8);

  async function seedDocument(opts: {
    title: string;
    documentNumber: string;
    categoryId: string;
    description: string;
    ownerDepartment: string;
    keywords?: string;
    isRestricted?: boolean;
  }) {
    const existing = await prisma.document.findFirst({ where: { documentNumber: opts.documentNumber } });
    if (existing) return existing;

    const publishedAt = new Date();
    const document = await prisma.document.create({
      data: {
        title: opts.title,
        documentNumber: opts.documentNumber,
        description: opts.description,
        keywords: opts.keywords,
        ownerDepartment: opts.ownerDepartment,
        categoryId: opts.categoryId,
        isRestricted: opts.isRestricted ?? false,
        publishedAt,
        createdById: hr.id,
        searchText: [opts.title, opts.documentNumber, opts.description, opts.keywords, opts.ownerDepartment]
          .filter(Boolean)
          .join(" "),
      },
    });

    const saved = await saveSeedFile(document.id, opts.title, opts.documentNumber);
    await prisma.documentVersion.create({
      data: {
        documentId: document.id,
        versionNumber: 1,
        status: "PUBLISHED",
        title: opts.title,
        summary: "Первая редакция",
        fileName: saved.fileName,
        filePath: saved.filePath,
        fileSize: saved.fileSize,
        mimeType: saved.mimeType,
        authorId: hr.id,
        publishedById: hr.id,
        publishedAt,
      },
    });

    return document;
  }

  await seedDocument({
    title: "Кредитная политика банка",
    documentNumber: "ВНД-001",
    categoryId: policies.id,
    description: "Принципы кредитования физических и юридических лиц, лимиты и полномочия",
    ownerDepartment: "Департамент кредитных рисков",
    keywords: "кредит, лимиты, залог",
  });

  await seedDocument({
    title: "Политика ПОД/ФТ",
    documentNumber: "ВНД-014",
    categoryId: policies.id,
    description: "Противодействие легализации доходов, полученных преступным путём, и финансированию терроризма",
    ownerDepartment: "Комплаенс",
    keywords: "ПОД/ФТ, AML, подозрительные операции",
  });

  await seedDocument({
    title: "Положение об оплате труда",
    documentNumber: "ВНД-027",
    categoryId: hrDocs.id,
    description: "Порядок начисления заработной платы, премий и надбавок",
    ownerDepartment: "HR",
    keywords: "зарплата, премия, KPI",
  });

  await seedDocument({
    title: "Положение о структурных подразделениях",
    documentNumber: "ВНД-033",
    categoryId: regulations.id,
    description: "Функции и подчинённость подразделений головного офиса",
    ownerDepartment: "Административный департамент",
  });

  await seedDocument({
    title: "Инструкция по работе с паролями",
    documentNumber: "ИБ-007",
    categoryId: infosec.id,
    description: "Требования к сложности, хранению и смене паролей сотрудников",
    ownerDepartment: "Служба информационной безопасности",
    keywords: "пароль, учётная запись, доступ",
  });

  await seedDocument({
    title: "Инструкция по открытию текущего счёта",
    documentNumber: "ИН-112",
    categoryId: instructions.id,
    description: "Пошаговый порядок открытия счёта физическому лицу в АБС",
    ownerDepartment: "Розничный бизнес",
    keywords: "счёт, АБС, физические лица",
  });

  await seedDocument({
    title: "Форма заявления на отпуск",
    documentNumber: "Ф-004",
    categoryId: templates.id,
    description: "Бланк заявления на ежегодный оплачиваемый отпуск",
    ownerDepartment: "HR",
    keywords: "отпуск, заявление, бланк",
  });

  const restricted = await seedDocument({
    title: "Регламент внутреннего расследования",
    documentNumber: "ВНД-031",
    categoryId: processes.id,
    description: "Порядок проведения служебных расследований. Ограниченный доступ: Комплаенс и служба безопасности",
    ownerDepartment: "Комплаенс",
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
    categoryId: processes.id,
    description: "Порядок обработки исходящих и входящих платежей",
    ownerDepartment: "Операционный департамент",
    keywords: "платёж, SWIFT, перевод",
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
