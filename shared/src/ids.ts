import { v5 as uuidv5, v7 as uuidv7 } from 'uuid';

/** Fixed namespace for Euly's deterministic (derived) ids. Never change it. */
export const EULY_NAMESPACE = '6f1d3c2e-8a4b-5e7f-9c0d-1a2b3c4d5e6f';

/** Random, time-ordered id for facts created by a user action. */
export const newId = (): string => uuidv7();

/** Deterministic id: the same parts always give the same id on every device. */
export const derivedId = (...parts: Array<string | number>): string => uuidv5(parts.join('|'), EULY_NAMESPACE);

/**
 * Hybrid logical clock. Strings sort lexicographically in causal order:
 * 13-digit physical ms, 4-digit counter, device id.
 */
export class Hlc {
  private last = 0;
  private counter = 0;
  constructor(private readonly deviceId: string, private readonly clock: () => number = Date.now) {}
  now(): string {
    const pt = this.clock();
    if (pt > this.last) {
      this.last = pt;
      this.counter = 0;
    } else {
      this.counter++;
    }
    return `${String(this.last).padStart(13, '0')}-${String(this.counter).padStart(4, '0')}-${this.deviceId}`;
  }
  /** Advance past a clock seen from another device. */
  observe(remote: string): void {
    const [pt, c] = remote.split('-');
    const rpt = Number(pt);
    const rc = Number(c);
    if (rpt > this.last || (rpt === this.last && rc > this.counter)) {
      this.last = rpt;
      this.counter = rc;
    }
  }
}
