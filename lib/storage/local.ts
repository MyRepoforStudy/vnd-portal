import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiError } from "@/lib/rbac";

// Deliberately outside public/ (unlike corporate-portal's news attachments):
// Next serves public/ statically with no auth check at all, which would
// bypass the ACL on isRestricted documents. Files here are only ever read
// through app/api/documents/[id]/download/route.ts, which checks
// canAccessDocument() and writes an AuditLog entry before streaming.
const UPLOAD_ROOT = path.join(process.cwd(), "uploads", "documents");

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB
// Matched by file extension rather than MIME type: browsers report
// inconsistent/generic content-types (e.g. application/octet-stream) for
// legacy Office formats, so extension is the reliable signal.
const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export interface SavedFile {
  filePath: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

/**
 * Checks size/type constraints without touching disk - called before any DB
 * row is created, so a rejected upload never leaves an orphan Document
 * behind (saveDocumentFile trusts its input has already passed this).
 */
export function validateDocumentFile(file: unknown): asserts file is File {
  if (!(file instanceof File)) {
    throw new ApiError(400, "Файл не найден в запросе");
  }
  if (file.size === 0) {
    throw new ApiError(400, "Пустой файл");
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new ApiError(400, "Файл превышает 25 МБ");
  }
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!CONTENT_TYPES[extension]) {
    throw new ApiError(400, "Допустимые форматы: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX");
  }
}

/** Saves an already-validated file (see validateDocumentFile) to disk, returning the DB-storable fields. */
export async function saveDocumentFile(documentId: string, file: File): Promise<SavedFile> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mimeType = CONTENT_TYPES[extension];

  const dir = path.join(UPLOAD_ROOT, documentId);
  await mkdir(dir, { recursive: true });

  const storedName = `${randomUUID()}.${extension}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(dir, storedName), buffer);

  return {
    // Stored relative to UPLOAD_ROOT so the root can move (e.g. to a mounted
    // volume with a different absolute path) without touching the DB.
    filePath: path.join(documentId, storedName),
    fileName: file.name,
    fileSize: file.size,
    mimeType,
  };
}

export async function readDocumentFile(relativePath: string): Promise<Buffer> {
  const full = path.join(UPLOAD_ROOT, relativePath);
  if (!full.startsWith(UPLOAD_ROOT + path.sep)) {
    // relativePath only ever comes from DocumentVersion.filePath, which this
    // module wrote itself - this is a defense-in-depth guard, not an
    // expected path at runtime.
    throw new ApiError(400, "Некорректный путь к файлу");
  }
  return readFile(full);
}

export async function deleteDocumentFile(relativePath: string): Promise<void> {
  const full = path.join(UPLOAD_ROOT, relativePath);
  if (!full.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new ApiError(400, "Некорректный путь к файлу");
  }
  await unlink(full).catch(() => {});
}

export function contentTypeForExtension(extension: string): string | undefined {
  return CONTENT_TYPES[extension.toLowerCase()];
}
