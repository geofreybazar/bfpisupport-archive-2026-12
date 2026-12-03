// Client-side hints for FileUpload (FR-005). They save a wasted upload; the server decides.
export interface AttachmentLimits {
  maxBytes: number;
  maxPerMessage: number;
  maxPerTicket: number;
  allowedKinds: string[];
}

const EXTENSIONS: Record<string, string[]> = {
  png: ['.png'],
  jpeg: ['.jpg', '.jpeg'],
  webp: ['.webp'],
  pdf: ['.pdf'],
  docx: ['.docx'],
  xlsx: ['.xlsx'],
  pptx: ['.pptx'],
  txt: ['.txt'],
  log: ['.log'],
};

/** The `accept` attribute for the allowed kinds. */
export const acceptFor = (limits: AttachmentLimits) =>
  limits.allowedKinds.flatMap((k) => EXTENSIONS[k] ?? []).join(',');

export const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(bytes % (1024 * 1024) ? 1 : 0)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Why a file will be refused, or null if it looks acceptable. */
export function fileProblem(
  file: { name: string; size: number },
  limits: AttachmentLimits,
): string | null {
  const ext = /\.[^.]+$/.exec(file.name.toLowerCase())?.[0] ?? '';
  if (!acceptFor(limits).split(',').includes(ext))
    return `${file.name}: this type of file is not allowed.`;
  if (file.size > limits.maxBytes)
    return `${file.name} is larger than ${formatSize(limits.maxBytes)}.`;
  if (file.size === 0) return `${file.name} is empty.`;
  return null;
}
