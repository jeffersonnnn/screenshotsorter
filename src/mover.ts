import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Describes a single planned move from a source screenshot to its final
 * destination inside the dated archive structure.
 */
export interface MovePlan {
  source: string;
  destination: string;
  /** True when the destination name had to be suffixed to avoid a collision. */
  renamedForCollision: boolean;
}

export interface PlanMoveOptions {
  /** Absolute path of the screenshot to move. */
  source: string;
  /** Root directory under which YYYY/MM folders are created. */
  targetRoot: string;
  /** Base filename without extension, e.g. "invoice-acme-corp". */
  baseName: string;
  /** Date used to pick the YYYY/MM bucket. Defaults to the file's mtime. */
  date?: Date;
  /**
   * Paths already claimed during this run. Lets dry-run batches detect
   * collisions between files that have not actually been written yet.
   */
  reserved?: Set<string>;
}

export interface MoveResult {
  plan: MovePlan;
  applied: boolean;
}

const MAX_COLLISION_ATTEMPTS = 1000;

function pad2(value: number): string {
  return value.toString().padStart(2, '0');
}

/**
 * Returns the YYYY/MM directory for a given date beneath the target root.
 */
export function datedDirectory(targetRoot: string, date: Date): string {
  const year = date.getFullYear().toString();
  const month = pad2(date.getMonth() + 1);
  return path.join(targetRoot, year, month);
}

async function pathExists(candidate: string): Promise<boolean> {
  try {
    await fs.access(candidate);
    return true;
  } catch {
    return false;
  }
}

/**
 * Finds a destination path that does not already exist on disk and has not
 * been reserved earlier in the current run. Appends -2, -3, ... as needed.
 */
export async function resolveCollisionSafePath(
  directory: string,
  baseName: string,
  extension: string,
  reserved: Set<string> = new Set()
): Promise<{ filePath: string; suffixed: boolean }> {
  const ext = extension.startsWith('.') || extension === '' ? extension : `.${extension}`;

  for (let attempt = 1; attempt <= MAX_COLLISION_ATTEMPTS; attempt++) {
    const name = attempt === 1 ? `${baseName}${ext}` : `${baseName}-${attempt}${ext}`;
    const candidate = path.join(directory, name);
    const key = path.resolve(candidate);

    if (reserved.has(key)) {
      continue;
    }
    if (await pathExists(candidate)) {
      continue;
    }

    reserved.add(key);
    return { filePath: candidate, suffixed: attempt > 1 };
  }

  throw new Error(
    `Could not find a free filename for "${baseName}${ext}" in ${directory} after ${MAX_COLLISION_ATTEMPTS} attempts`
  );
}

/**
 * Computes where a screenshot should go without touching the filesystem
 * beyond read-only existence checks.
 */
export async function planMove(options: PlanMoveOptions): Promise<MovePlan> {
  const { source, targetRoot, baseName } = options;
  const reserved = options.reserved ?? new Set<string>();

  let date = options.date;
  if (!date) {
    const stats = await fs.stat(source);
    date = stats.mtime;
  }

  const directory = datedDirectory(targetRoot, date);
  const extension = path.extname(source).toLowerCase();
  const { filePath, suffixed } = await resolveCollisionSafePath(
    directory,
    baseName,
    extension,
    reserved
  );

  return {
    source,
    destination: filePath,
    renamedForCollision: suffixed,
  };
}

/**
 * Moves a file, falling back to copy + unlink when source and destination
 * live on different devices (EXDEV).
 */
async function moveFile(source: string, destination: string): Promise<void> {
  try {
    await fs.rename(source, destination);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== 'EXDEV') {
      throw err;
    }
    await fs.copyFile(source, destination);
    await fs.unlink(source);
  }
}

/**
 * Applies a move plan. In dry-run mode nothing is written and the plan is
 * returned as-is so callers can preview the result.
 */
export async function executeMove(plan: MovePlan, dryRun: boolean): Promise<MoveResult> {
  if (dryRun) {
    return { plan, applied: false };
  }

  // Re-check right before writing in case another process created the file
  // between planning and execution.
  if (await pathExists(plan.destination)) {
    throw new Error(`Destination already exists: ${plan.destination}`);
  }

  await fs.mkdir(path.dirname(plan.destination), { recursive: true });
  await moveFile(plan.source, plan.destination);

  return { plan, applied: true };
}

/**
 * Human-readable one-line summary of a move, used for logging and dry-run
 * previews.
 */
export function describeMove(result: MoveResult, cwd: string = process.cwd()): string {
  const from = path.relative(cwd, result.plan.source) || result.plan.source;
  const to = path.relative(cwd, result.plan.destination) || result.plan.destination;
  const prefix = result.applied ? 'moved' : 'would move';
  const note = result.plan.renamedForCollision ? ' (renamed to avoid collision)' : '';
  return `${prefix}: ${from} -> ${to}${note}`;
}
