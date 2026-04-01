import path from "node:path";
import { watch, type FSWatcher } from "chokidar";

export const DEFAULT_IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".bmp"];

export interface WatcherOptions {
  /** Directory to watch for new screenshots. */
  directory: string;
  /** File extensions (lowercase, with leading dot) that count as screenshots. */
  extensions?: string[];
  /** Also process files already present when the watcher starts. */
  processExisting?: boolean;
  /** Milliseconds a file size must stay stable before it is considered written. */
  stabilityThresholdMs?: number;
}

export type ScreenshotHandler = (filePath: string) => Promise<void>;
export type ErrorHandler = (error: unknown, filePath?: string) => void;

export interface ScreenshotWatcher {
  close(): Promise<void>;
}

export function isScreenshotFile(filePath: string, extensions: string[]): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return extensions.includes(ext);
}

/**
 * Watches a single directory (non-recursively) and feeds new image files
 * to the handler one at a time. Processing is serialised so OCR work and
 * file moves never race each other.
 */
export function watchScreenshots(
  options: WatcherOptions,
  onScreenshot: ScreenshotHandler,
  onError: ErrorHandler = () => {}
): ScreenshotWatcher {
  const extensions = options.extensions ?? DEFAULT_IMAGE_EXTENSIONS;
  const seen = new Set<string>();
  let queue: Promise<void> = Promise.resolve();

  const watcher: FSWatcher = watch(options.directory, {
    depth: 0,
    ignoreInitial: !options.processExisting,
    awaitWriteFinish: {
      stabilityThreshold: options.stabilityThresholdMs ?? 500,
      pollInterval: 100,
    },
  });

  watcher.on("add", (filePath: string) => {
    if (!isScreenshotFile(filePath, extensions) || seen.has(filePath)) {
      return;
    }
    seen.add(filePath);

    queue = queue
      .then(() => onScreenshot(filePath))
      .catch((error) => onError(error, filePath))
      .finally(() => {
        seen.delete(filePath);
      });
  });

  watcher.on("error", (error: unknown) => onError(error));

  return {
    async close() {
      await watcher.close();
      await queue;
    },
  };
}
