import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createLocalFileStorage,
  detectAllowedMimeType,
  sanitizeDisplayFilename,
} from '../src/lib/storage.js';

describe('secure file storage adapter', () => {
  it('detects allowed MIME types from magic bytes only', () => {
    expect(detectAllowedMimeType(Buffer.from('%PDF-1.7 sample'))).toBe('application/pdf');
    expect(detectAllowedMimeType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]))).toBe('image/jpeg');
    expect(
      detectAllowedMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe('image/png');
    // Fake PDF containing executable/HTML content
    expect(detectAllowedMimeType(Buffer.from('<script>alert(1)</script>'))).toBeNull();
    expect(detectAllowedMimeType(Buffer.from('MZ\x90\x00exe'))).toBeNull();
  });

  it('sanitizes dangerous display filenames', () => {
    expect(sanitizeDisplayFilename('../../evil"name\r\n.pdf')).toBe('evil_name__.pdf');
  });

  it('saves, reads, rejects mismatched MIME, and blocks path traversal keys', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'fg-upload-test-'));
    try {
      const storage = createLocalFileStorage(dir);
      const pdf = Buffer.from('%PDF-1.4\n%test\n');

      const saved = await storage.save({
        buffer: pdf,
        mimeType: 'application/pdf',
        originalFilename: '../id_proof.pdf',
      });
      expect(saved.storageKey).toMatch(/^[a-f0-9-]{36}\.pdf$/);
      expect((await storage.read(saved.storageKey)).equals(pdf)).toBe(true);

      await expect(
        storage.save({
          buffer: pdf,
          mimeType: 'image/png',
          originalFilename: 'spoof.png',
        }),
      ).rejects.toThrow();

      await expect(storage.read('../../.env')).rejects.toThrow(/Invalid storage key/);
      await expect(storage.read('../../../etc/passwd')).rejects.toThrow(/Invalid storage key/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
