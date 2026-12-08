// File formats the library accepts. No server-only imports: used by client
// components (filters) as well as the upload code in lib/storage/local.ts.

/** Accepted extensions -> MIME type stored on the version. */
export const EXTENSION_MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** Groups shown to users ("Тип файла" column and filter). */
export const FILE_TYPES = {
  pdf: { label: "PDF", mimes: [EXTENSION_MIME.pdf] },
  word: { label: "Word", mimes: [EXTENSION_MIME.doc, EXTENSION_MIME.docx] },
  excel: { label: "Excel", mimes: [EXTENSION_MIME.xls, EXTENSION_MIME.xlsx] },
  powerpoint: { label: "PowerPoint", mimes: [EXTENSION_MIME.ppt, EXTENSION_MIME.pptx] },
} as const;

export type FileTypeKey = keyof typeof FILE_TYPES;

export function isFileTypeKey(value: string | undefined): value is FileTypeKey {
  return !!value && value in FILE_TYPES;
}

export function fileTypeLabel(mimeType: string): string {
  for (const type of Object.values(FILE_TYPES)) {
    if ((type.mimes as readonly string[]).includes(mimeType)) return type.label;
  }
  return "Файл";
}

/** Browsers render PDFs natively; Office formats can only be downloaded. */
export function isPreviewable(mimeType: string): boolean {
  return mimeType === EXTENSION_MIME.pdf;
}
