import path from 'node:path';

/**
 * The pipeline module wires together the individual stages that turn a raw
 * screenshot into a renamed, filed image. Each stage is injected so the
 * pipeline stays decoupled from concrete OCR, routing and filesystem
 * implementations, which keeps it easy to test and to reorganize later.
 */

export interface PipelineStages {
  /** Extract visible text from the image at the given path. */
  recognize(filePath: string): Promise<string>;
  /** Turn recognized text into a kebab-case base filename (no extension). */
  buildName(text: string, fallback: string): string;
  /** Pick a destination root folder for the file based on its text. */
  route(text: string): string;
  /** Compute the final dated, collision-safe destination path. */
  resolveDestination(root: string, baseName: string, ext: string, date: Date): Promise<string>;
  /** Move the file. Implementations must respect dry-run themselves or be skipped. */
  move(source: string, destination: string): Promise<void>;
}

export interface PipelineOptions {
  dryRun: boolean;
  /** Clock injection point, mainly for tests. */
  now?: () => Date;
}

export type PipelineStatus = 'moved' | 'previewed' | 'failed';

export interface PipelineResult {
  source: string;
  destination: string | null;
  status: PipelineStatus;
  recognizedText: string;
  error?: Error;
}

export interface Pipeline {
  process(filePath: string): Promise<PipelineResult>;
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

export function createPipeline(stages: PipelineStages, options: PipelineOptions): Pipeline {
  const now = options.now ?? (() => new Date());

  async function process(filePath: string): Promise<PipelineResult> {
    const source = path.resolve(filePath);
    const ext = path.extname(source).toLowerCase();
    const fallback = path.basename(source, path.extname(source));
    let recognizedText = '';

    try {
      recognizedText = await stages.recognize(source);
      const baseName = stages.buildName(recognizedText, fallback);
      const root = stages.route(recognizedText);
      const destination = await stages.resolveDestination(root, baseName, ext, now());

      if (options.dryRun) {
        return { source, destination, status: 'previewed', recognizedText };
      }

      await stages.move(source, destination);
      return { source, destination, status: 'moved', recognizedText };
    } catch (err) {
      return {
        source,
        destination: null,
        status: 'failed',
        recognizedText,
        error: toError(err),
      };
    }
  }

  return { process };
}
