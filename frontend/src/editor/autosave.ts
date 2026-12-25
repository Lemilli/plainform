import type { Design, FormDoc, SaveResult } from "../api/types";

export type Draft = { title?: string; draft_doc?: FormDoc; design?: Design };
export type SaveStatus = "saved" | "saving" | "error" | "conflict";

type Options = {
  revision: number;
  save: (patch: Draft & { revision: number }) => Promise<SaveResult>;
  isConflict: (error: unknown) => boolean;
  /** True when the save may have gone through, because no clear answer came back. */
  isLost: (error: unknown) => boolean;
  onStatus: (status: SaveStatus, error?: unknown) => void;
  onSaved?: (result: SaveResult) => void;
  delay?: number;
};

const RETRY_DELAYS = [2_000, 5_000, 15_000, 30_000];

/** Saves one request at a time, so revisions always arrive in order. */
export class Autosaver {
  revision: number;
  private pending: Draft | null = null;
  /** A save without an answer. It is repeated exactly, so the server can tell it was already done. */
  private lost: Draft | null = null;
  private running: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private paused = false;
  private conflicted = false;
  private options: Options;

  constructor(options: Options) {
    this.options = options;
    this.revision = options.revision;
  }

  get dirty() {
    return this.pending !== null || this.lost !== null || this.running !== null;
  }

  change(patch: Draft) {
    this.pending = { ...this.pending, ...patch };
    if (this.conflicted) return;
    this.options.onStatus("saving");
    this.schedule(this.options.delay ?? 800);
  }

  /** Saves everything now. Rejects if that fails. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    await this.running;
  }

  /** Runs timers while the page is open. Returns the function that stops them. */
  start() {
    this.paused = false;
    if ((this.pending || this.lost) && !this.conflicted) this.schedule(0);
    return () => {
      this.paused = true;
      clearTimeout(this.timer);
    };
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    if (this.paused) return;
    this.timer = setTimeout(() => void this.flush().catch(() => {}), delay);
  }

  private async run() {
    while (this.lost || this.pending) {
      const patch = (this.lost ?? this.pending)!;
      if (this.lost) this.lost = null;
      else this.pending = null;
      this.options.onStatus("saving");
      try {
        const result = await this.options.save({ ...patch, revision: this.revision });
        this.revision = result.revision;
        this.failures = 0;
        this.options.onSaved?.(result);
      } catch (error) {
        if (this.options.isLost(error)) this.lost = patch;
        else this.pending = { ...patch, ...(this.pending as Draft | null) };
        if (this.options.isConflict(error)) {
          this.conflicted = true;
          this.options.onStatus("conflict");
        } else {
          this.options.onStatus("error", error);
          const delay = RETRY_DELAYS[Math.min(this.failures, RETRY_DELAYS.length - 1)]!;
          this.failures += 1;
          this.schedule(delay);
        }
        throw error;
      }
    }
    this.options.onStatus("saved");
  }
}
