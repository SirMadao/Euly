import { v5 as uuidv5, v7 as uuidv7 } from 'uuid';

/** Fixed namespace for Euly's deterministic (derived) ids. Never change it. */
export const EULY_NAMESPACE = '6f1d3c2e-8a4b-5e7f-9c0d-1a2b3c4d5e6f';

/** Random, time-ordered id for facts created by a user action. */
export const newId = (): string => uuidv7();

/** Deterministic id: the same parts always give the same id on every device. */
/** Parts are JSON-encoded, so distinct tuples can never collide (review M5). */
export const derivedId = (...parts: Array<string | number>): string => uuidv5(JSON.stringify(parts), EULY_NAMESPACE);

const COUNTER_MAX = 999999;
const PT_RE = /^(\d{13})-(\d{6})-([\w-]+)$/;

/**
 * Hybrid logical clock. Fixed-width fields, so strings sort in causal order:
 * 13-digit physical ms, 6-digit counter, device id. Pass the last persisted
 * value so a restart or a clock rolled back never goes backwards (review M5).
 */
export class Hlc {
  private last = 0;
  private counter = 0;
  constructor(
    private readonly deviceId: string,
    private readonly clock: () => number = Date.now,
    persisted?: string | null,
    private readonly persist?: (v: string) => void
  ) {
    if (persisted) this.observe(persisted);
  }
  now(): string {
    const pt = this.clock();
    if (pt > this.last) {
      this.last = pt;
      this.counter = 0;
    } else if (this.counter >= COUNTER_MAX) {
      this.last += 1;
      this.counter = 0;
    } else {
      this.counter++;
    }
    const v = `${String(this.last).padStart(13, '0')}-${String(this.counter).padStart(6, '0')}-${this.deviceId}`;
    this.persist?.(v);
    return v;
  }
  /** Advance past a clock seen elsewhere. Malformed values are ignored. */
  observe(remote: string): void {
    const m = PT_RE.exec(remote);
    if (!m) return;
    const rpt = Number(m[1]);
    const rc = Number(m[2]);
    if (rpt > this.last || (rpt === this.last && rc > this.counter)) {
      this.last = rpt;
      this.counter = rc;
    }
  }
}
