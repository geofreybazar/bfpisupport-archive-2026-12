import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { env } from '../../../config/env.js';

/** Where attachment bytes live (R-11). An S3-compatible driver can replace the filesystem one. */
export abstract class AttachmentStorage {
  abstract put(data: Buffer): Promise<{ storageKey: string; sha256: string }>;
  abstract read(storageKey: string): Promise<Buffer>;
  abstract remove(storageKey: string): Promise<void>;
}

/** Files under UPLOAD_DIR (outside the web root), named by a random 128-bit key, never by the user. */
@Injectable()
export class FilesystemStorage extends AttachmentStorage {
  private readonly root = env().UPLOAD_DIR;

  // Two-character fan-out keeps directories small at 300k+ files.
  private path(key: string): string {
    if (!/^[0-9a-f]{32}$/.test(key)) throw new Error('invalid storage key');
    return join(this.root, key.slice(0, 2), key);
  }

  async put(data: Buffer) {
    const storageKey = randomBytes(16).toString('hex');
    const path = this.path(storageKey);
    await mkdir(join(this.root, storageKey.slice(0, 2)), { recursive: true, mode: 0o700 });
    await writeFile(path, data, { mode: 0o600, flag: 'wx' });
    return { storageKey, sha256: createHash('sha256').update(data).digest('hex') };
  }

  read(storageKey: string): Promise<Buffer> {
    return readFile(this.path(storageKey));
  }

  async remove(storageKey: string): Promise<void> {
    await rm(this.path(storageKey), { force: true });
  }
}
