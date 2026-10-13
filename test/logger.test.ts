import { describe, expect, it } from 'vitest';
import { createLogger, isLogLevel, shouldUseColor, type LogStream } from '../src/logger';

function memoryStream(isTTY = false): LogStream & { lines: string[] } {
  const lines: string[] = [];
  return {
    isTTY,
    lines,
    write(chunk: string) {
      lines.push(chunk);
      return true;
    },
  };
}

describe('shouldUseColor', () => {
  it('disables color when NO_COLOR is set', () => {
    expect(shouldUseColor(memoryStream(true), { NO_COLOR: '1' })).toBe(false);
  });

  it('enables color when FORCE_COLOR is set even without a TTY', () => {
    expect(shouldUseColor(memoryStream(false), { FORCE_COLOR: '1' })).toBe(true);
  });

  it('falls back to TTY detection', () => {
    expect(shouldUseColor(memoryStream(true), {})).toBe(true);
    expect(shouldUseColor(memoryStream(false), {})).toBe(false);
  });
});

describe('createLogger', () => {
  it('filters messages below the configured level', () => {
    const stdout = memoryStream();
    const stderr = memoryStream();
    const log = createLogger({ level: 'warn', color: false, stdout, stderr });

    log.debug('hidden');
    log.info('hidden');
    log.warn('careful');

    expect(stdout.lines).toEqual([]);
    expect(stderr.lines).toEqual(['warn careful\n']);
  });

  it('writes plain output without ANSI codes when color is off', () => {
    const stdout = memoryStream();
    const log = createLogger({ color: false, stdout, stderr: memoryStream() });

    log.info('moved %d files', 3);

    expect(stdout.lines).toEqual(['moved 3 files\n']);
  });

  it('can change level at runtime', () => {
    const stderr = memoryStream();
    const log = createLogger({ color: false, stdout: memoryStream(), stderr });

    log.debug('first');
    log.setLevel('debug');
    log.debug('second');

    expect(stderr.lines).toEqual(['debug second\n']);
    expect(log.isEnabled('debug')).toBe(true);
  });

  it('silent suppresses everything', () => {
    const stdout = memoryStream();
    const stderr = memoryStream();
    const log = createLogger({ level: 'silent', color: false, stdout, stderr });

    log.error('boom');
    log.success('done');

    expect(stdout.lines).toEqual([]);
    expect(stderr.lines).toEqual([]);
  });
});

describe('isLogLevel', () => {
  it('accepts known levels only', () => {
    expect(isLogLevel('debug')).toBe(true);
    expect(isLogLevel('verbose')).toBe(false);
    expect(isLogLevel(undefined)).toBe(false);
  });
});
