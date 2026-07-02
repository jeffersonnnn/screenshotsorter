import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

/**
 * Result of a successful duplicate lookup.
 */
export interface DuplicateMatch {
  /** Absolute path of the file that already exists in the destination. */
  existingPath: string;
  /** Hex-encoded content hash shared by both files. */
  hash: string;
}

type SizeIndex = Map<number, string[]>;

/**
 * Streams a file through a hash function and resolves with the hex digest.
 * Streaming keeps memory usage flat even for large, high-DPI screenshots.
 */
export function hashFile(filePath: string, algorithm = 'sha256'): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash(algorithm);
    const stream = createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function isNotFound(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as NodeJS.ErrnoException).code === 'ENOENT'
  );
}

/**
 * Detects whether a screenshot already exists (byte-for-byte) in a target
 * directory. Files are first bucketed by size so that hashing only happens
 * for plausible candidates, and both directory listings and hashes are cached
 * for the lifetime of the index (typically a single watch session).
 */
export class DuplicateIndex {
  private readonly dirCache = new Map<string, SizeIndex>();
  private readonly hashCache = new Map<string, string>();

  constructor(private readonly algorithm = 'sha256') {}

  /**
   * Returns the first file in `targetDir` whose content matches `filePath`,
   * or `null` if no duplicate exists. The source file itself is never
   * reported as its own duplicate.
   */
  async findDuplicate(filePath: string, targetDir: string): Promise<DuplicateMatch | null> {
    const source = path.resolve(filePath);
    const { size } = await stat(source);
    const bySize = await this.indexDirectory(targetDir);
    const candidates = (bySize.get(size) ?? []).filter((candidate) => candidate !== source);

    if (candidates.length === 0) {
      return null;
    }

    const sourceHash = await this.hash(source);

    for (const candidate of candidates) {
      let candidateHash: string;
      try {
        candidateHash = await this.hash(candidate);
      } catch (err) {
        if (isNotFound(err)) {
          // File vanished since indexing; drop it and keep looking.
          this.forget(candidate);
          continue;
        }
        throw err;
      }
      if (candidateHash === sourceHash) {
        return { existingPath: candidate, hash: sourceHash };
      }
    }

    return null;
  }

  /**
   * Registers a file that was just written into an indexed directory so that
   * later lookups see it without rescanning the disk.
   */
  async record(filePath: string): Promise<void> {
    const absolute = path.resolve(filePath);
    const dir = path.dirname(absolute);
    const bySize = this.dirCache.get(dir);
    if (!bySize) {
      // Directory not indexed yet; it will be scanned lazily on first lookup.
      return;
    }
    const { size } = await stat(absolute);
    const bucket = bySize.get(size) ?? [];
    if (!bucket.includes(absolute)) {
      bucket.push(absolute);
      bySize.set(size, bucket);
    }
  }

  /**
   * Drops cached state for a single directory, or everything when called
   * without arguments.
   */
  invalidate(dir?: string): void {
    if (dir === undefined) {
      this.dirCache.clear();
      this.hashCache.clear();
      return;
    }
    const absolute = path.resolve(dir);
    const bySize = this.dirCache.get(absolute);
    if (bySize) {
      for (const paths of bySize.values()) {
        for (const p of paths) {
          this.hashCache.delete(p);
        }
      }
    }
    this.dirCache.delete(absolute);
  }

  private forget(filePath: string): void {
    this.hashCache.delete(filePath);
    const bySize = this.dirCache.get(path.dirname(filePath));
    if (!bySize) return;
    for (const [size, paths] of bySize) {
      const remaining = paths.filter((p) => p !== filePath);
      if (remaining.length === 0) {
        bySize.delete(size);
      } else if (remaining.length !== paths.length) {
        bySize.set(size, remaining);
      }
    }
  }

  private async hash(filePath: string): Promise<string> {
    const cached = this.hashCache.get(filePath);
    if (cached) return cached;
    const digest = await hashFile(filePath, this.algorithm);
    this.hashCache.set(filePath, digest);
    return digest;
  }

  private async indexDirectory(dir: string): Promise<SizeIndex> {
    const absolute = path.resolve(dir);
    const cached = this.dirCache.get(absolute);
    if (cached) return cached;

    const bySize: SizeIndex = new Map();
    let entries;
    try {
      entries = await readdir(absolute, { withFileTypes: true });
    } catch (err) {
      if (isNotFound(err)) {
        this.dirCache.set(absolute, bySize);
        return bySize;
      }
      throw err;
    }

    for (const entry of entries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      const full = path.join(absolute, entry.name);
      try {
        const { size } = await stat(full);
        const bucket = bySize.get(size) ?? [];
        bucket.push(full);
        bySize.set(size, bucket);
      } catch (err) {
        if (!isNotFound(err)) throw err;
      }
    }

    this.dirCache.set(absolute, bySize);
    return bySize;
  }
}
