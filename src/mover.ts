import path from 'node:path';
import { constants } from 'node:fs';
import { copyFile, mkdir, rename, unlink } from 'node:fs/promises';
import { findAvailablePath, pathExists, type ExistsFn } from './paths.js';

export interface MovePlan {
  source: string;
  destination: string;
}

export interface PlanOptions {
  /**
   * Destinations already claimed earlier in the same batch. The set is
   * updated with the new destination, which keeps dry-run previews and
   * back-to-back moves from picking the same filename.
   */
  reserved?: Set<string>;
  /** Override for the filesystem existence check. */
  exists?: ExistsFn;
}

/**
 * Works out where a file would be moved without touching the filesystem.
 */
export async function planMove(
  source: string,
  targetDir: string,
  baseName: string,
  options: PlanOptions = {},
): Promise<MovePlan> {
  const { reserved } = options;
  const diskExists = options.exists ?? pathExists;

  const exists: ExistsFn = async (candidate) => {
    if (reserved?.has(path.resolve(candidate))) {
      return true;
    }
    // A file being renamed in place should not collide with itself.
    if (path.resolve(candidate) === path.resolve(source)) {
      return false;
    }
    return diskExists(candidate);
  };

  const destination = await findAvailablePath(targetDir, baseName, path.extname(source), exists);
  reserved?.add(path.resolve(destination));

  return { source, destination };
}

function isCrossDeviceError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'EXDEV'
  );
}

/**
 * Applies a previously computed plan. Falls back to copy + unlink when the
 * source and destination are on different devices.
 */
export async function executeMove(plan: MovePlan): Promise<void> {
  if (path.resolve(plan.source) === path.resolve(plan.destination)) {
    return;
  }

  await mkdir(path.dirname(plan.destination), { recursive: true });

  try {
    await rename(plan.source, plan.destination);
  } catch (error) {
    if (!isCrossDeviceError(error)) {
      throw error;
    }
    await copyFile(plan.source, plan.destination, constants.COPYFILE_EXCL);
    await unlink(plan.source);
  }
}

/**
 * Convenience wrapper that plans and executes a move in one step.
 * Returns the final destination path.
 */
export async function moveFile(
  source: string,
  targetDir: string,
  baseName: string,
  options: PlanOptions = {},
): Promise<string> {
  const plan = await planMove(source, targetDir, baseName, options);
  await executeMove(plan);
  return plan.destination;
}
