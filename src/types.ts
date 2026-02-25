/**
 * Shared types used across the screenshot sorting pipeline.
 */

export interface ScreenshotFile {
  /** Absolute path to the screenshot as it was discovered. */
  sourcePath: string;
  /** Timestamp used to compute the dated YYYY/MM destination. */
  createdAt: Date;
  /** File extension including the leading dot, e.g. ".png". */
  extension: string;
}

export interface RouteMatch {
  /** Keyword from the config that triggered the route. */
  keyword: string;
  /** Destination folder name relative to the output root. */
  folder: string;
}

export interface RenamePlan {
  sourcePath: string;
  targetDir: string;
  targetName: string;
  targetPath: string;
  /** Optional routing rule that influenced the destination. */
  route?: RouteMatch;
}

export interface ProcessResult {
  plan: RenamePlan;
  applied: boolean;
  error?: string;
}
