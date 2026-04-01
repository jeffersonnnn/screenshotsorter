import { createWorker, type Worker } from "tesseract.js";

/**
 * Result of running OCR over a single image.
 */
export interface OcrResult {
  /** Raw text as reported by the OCR engine. */
  text: string;
  /** Mean confidence reported by the engine, 0-100. */
  confidence: number;
}

/**
 * Minimal contract for anything that can extract text from an image.
 * Kept small so the pipeline can be tested with a fake implementation.
 */
export interface OcrEngine {
  recognize(imagePath: string): Promise<OcrResult>;
  dispose(): Promise<void>;
}

export interface TesseractOptions {
  /** Tesseract language code(s), e.g. "eng" or "eng+deu". */
  language?: string;
  /** Optional directory where trained data is cached between runs. */
  cachePath?: string;
}

/**
 * OCR engine backed by tesseract.js. The underlying worker is created
 * lazily on first use and reused for every subsequent image, since
 * spinning up a worker is by far the most expensive step.
 */
export class TesseractOcrEngine implements OcrEngine {
  private workerPromise: Promise<Worker> | null = null;
  private readonly language: string;
  private readonly cachePath?: string;

  constructor(options: TesseractOptions = {}) {
    this.language = options.language ?? "eng";
    this.cachePath = options.cachePath;
  }

  private getWorker(): Promise<Worker> {
    if (!this.workerPromise) {
      this.workerPromise = createWorker(this.language, undefined, {
        cachePath: this.cachePath,
      });
    }
    return this.workerPromise;
  }

  async recognize(imagePath: string): Promise<OcrResult> {
    const worker = await this.getWorker();
    const { data } = await worker.recognize(imagePath);
    return {
      text: data.text ?? "",
      confidence: typeof data.confidence === "number" ? data.confidence : 0,
    };
  }

  async dispose(): Promise<void> {
    if (!this.workerPromise) {
      return;
    }
    const worker = await this.workerPromise;
    this.workerPromise = null;
    await worker.terminate();
  }
}

/**
 * OCR engine that never detects any text. Useful for tests and for
 * running the sorter purely on timestamps without OCR overhead.
 */
export class NullOcrEngine implements OcrEngine {
  async recognize(_imagePath: string): Promise<OcrResult> {
    return { text: "", confidence: 0 };
  }

  async dispose(): Promise<void> {
    // nothing to release
  }
}
