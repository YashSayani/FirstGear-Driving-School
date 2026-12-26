import { randomUUID } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, extname, resolve, sep } from 'node:path';
import { ALLOWED_UPLOAD_MIME_TYPES, MAX_UPLOAD_SIZE_BYTES } from '@firstgear/shared';

export interface FileStorageAdapter {
  save(input: { buffer: Buffer; mimeType: string; originalFilename: string }): Promise<{
    storageKey: string;
    sanitizedFilename: string;
    sizeBytes: number;
  }>;
  read(storageKey: string): Promise<Buffer>;
  exists(storageKey: string): Promise<boolean>;
}

/**
 * Inspect magic bytes rather than trusting browser-supplied MIME types or extensions.
 */
export function detectAllowedMimeType(buffer: Buffer): (typeof ALLOWED_UPLOAD_MIME_TYPES)[number] | null {
  if (buffer.length < 4) return null;

  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return 'application/pdf';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  return null;
}

const MIME_TO_EXT: Record<(typeof ALLOWED_UPLOAD_MIME_TYPES)[number], string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

export function sanitizeDisplayFilename(filename: string): string {
  const base = basename(filename).replace(/[\r\n"\\]/g, '_').replace(/[^\w.\- ]/g, '_').trim();
  if (!base) return 'document';
  return base.slice(0, 180);
}

export function createLocalFileStorage(uploadDir: string): FileStorageAdapter {
  const rootDir = resolve(process.cwd(), uploadDir);

  function resolveSafePath(storageKey: string): string {
    // Strictly allow only server-generated UUID + allowed extension keys
    if (!/^[a-f0-9-]{36}\.(pdf|jpg|png)$/i.test(storageKey)) {
      throw new Error('Invalid storage key.');
    }
    const target = resolve(rootDir, storageKey);
    if (!target.startsWith(`${rootDir}${sep}`)) {
      throw new Error('Storage path escapes upload root.');
    }
    return target;
  }

  return {
    async save(input) {
      if (input.buffer.length === 0 || input.buffer.length > MAX_UPLOAD_SIZE_BYTES) {
        throw new Error('File size is outside allowed bounds.');
      }
      const detected = detectAllowedMimeType(input.buffer);
      if (!detected || detected !== input.mimeType) {
        throw new Error('File content does not match an allowed document type.');
      }

      await mkdir(rootDir, { recursive: true });
      const storageKey = `${randomUUID()}${MIME_TO_EXT[detected]}`;
      const targetPath = resolveSafePath(storageKey);
      await writeFile(targetPath, input.buffer, { flag: 'wx' });

      const cleanName = sanitizeDisplayFilename(input.originalFilename);
      const withExt = extname(cleanName) ? cleanName : `${cleanName}${MIME_TO_EXT[detected]}`;

      return {
        storageKey,
        sanitizedFilename: withExt,
        sizeBytes: input.buffer.length,
      };
    },

    async read(storageKey) {
      const targetPath = resolveSafePath(storageKey);
      return readFile(targetPath);
    },

    async exists(storageKey) {
      try {
        const targetPath = resolveSafePath(storageKey);
        await stat(targetPath);
        return true;
      } catch {
        return false;
      }
    },
  };
}
