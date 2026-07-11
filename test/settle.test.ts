import { describe, expect, it } from 'vitest';
import { SettleTimeoutError, waitForStableFile, type FileSnapshot } from '../src/settle';

function fakeEnv(sequence: Array<FileSnapshot | 'missing'>) {
  let clock = 0;
  let index = 0;
  return {
    now: () => clock,
    sleep: async (ms: number) => {
      clock += ms;
    },
    stat: async (_path: string): Promise<FileSnapshot> => {
      const entry = sequence[Math.min(index, sequence.length - 1)];
      index += 1;
      if (entry === 'missing') {
        const err = new Error('not found') as NodeJS.ErrnoException;
        err.code = 'ENOENT';
        throw err;
      }
      return entry;
    },
  };
}

describe('waitForStableFile', () => {
  it('resolves once the file stops growing', async () => {
    const env = fakeEnv([
      { size: 100, mtimeMs: 1 },
      { size: 500, mtimeMs: 2 },
      { size: 900, mtimeMs: 3 },
      { size: 900, mtimeMs: 3 },
      { size: 900, mtimeMs: 3 },
    ]);

    const result = await waitForStableFile('shot.png', { ...env, intervalMs: 100, stableChecks: 2 });

    expect(result.size).toBe(900);
    expect(result.checks).toBe(5);
    expect(result.waitedMs).toBe(400);
  });

  it('treats empty files as unsettled', async () => {
    const env = fakeEnv([
      { size: 0, mtimeMs: 1 },
      { size: 0, mtimeMs: 1 },
      { size: 0, mtimeMs: 1 },
      { size: 42, mtimeMs: 2 },
      { size: 42, mtimeMs: 2 },
    ]);

    const result = await waitForStableFile('shot.png', { ...env, intervalMs: 50, stableChecks: 1 });

    expect(result.size).toBe(42);
    expect(result.checks).toBe(5);
  });

  it('keeps polling while the file is temporarily missing', async () => {
    const env = fakeEnv(['missing', 'missing', { size: 10, mtimeMs: 5 }, { size: 10, mtimeMs: 5 }]);

    const result = await waitForStableFile('shot.png', { ...env, intervalMs: 10, stableChecks: 1 });

    expect(result.size).toBe(10);
  });

  it('throws SettleTimeoutError when the file never stabilises', async () => {
    let size = 0;
    let clock = 0;
    const options = {
      intervalMs: 100,
      stableChecks: 2,
      timeoutMs: 500,
      now: () => clock,
      sleep: async (ms: number) => {
        clock += ms;
      },
      stat: async () => {
        size += 10;
        return { size, mtimeMs: size };
      },
    };

    await expect(waitForStableFile('growing.png', options)).rejects.toBeInstanceOf(SettleTimeoutError);
  });

  it('rethrows unexpected stat errors', async () => {
    const options = {
      stat: async (): Promise<FileSnapshot> => {
        const err = new Error('permission denied') as NodeJS.ErrnoException;
        err.code = 'EACCES';
        throw err;
      },
      sleep: async () => {},
    };

    await expect(waitForStableFile('locked.png', options)).rejects.toThrow('permission denied');
  });
});
