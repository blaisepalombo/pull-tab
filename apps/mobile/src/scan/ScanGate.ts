/**
 * A code the camera hasn't reported for this long has left the view. Only then can the same
 * can be scanned again: one can held up is one log.
 */
export const LEFT_VIEW_MS = 1500;

/**
 * Lets one scan through at a time. The camera reports a barcode many times a second while it
 * stays in view. This drops every report while a scan is being handled, and the same code
 * for as long as it stays in view (each report renews it), until it's been out of view for
 * LEFT_VIEW_MS. Codes are compared after normalizing (D-03), so a can read as UPC-A once and
 * EAN-13 the next time is still the same can.
 *
 * `accept` returns a ticket. `suspend` (the tab lost focus) voids every ticket, so a scan
 * still waiting on the network can't navigate, show a notice, or reopen the gate under a
 * newer scan. `resume` treats the last can as still in view, so returning from a screen the
 * scan opened doesn't read the same can straight away.
 */
export class ScanGate {
  private busy = false;
  private last: { code: string; seenAt: number } | null = null;
  private generation = 0;

  /** A ticket if this report should be handled, else null. Hand the ticket back to `done`. */
  accept(code: string, now: number): number | null {
    if (this.last && this.last.code === code && now - this.last.seenAt < LEFT_VIEW_MS) {
      this.last = { code, seenAt: now };
      return null;
    }
    if (this.busy) return null;
    this.busy = true;
    this.last = { code, seenAt: now };
    return this.generation;
  }

  /** False once the tab lost focus after this ticket was issued: drop the result. */
  isCurrent(ticket: number): boolean {
    return ticket === this.generation;
  }

  done(ticket: number, now: number): void {
    if (!this.isCurrent(ticket)) return;
    this.busy = false;
    if (this.last) this.last = { ...this.last, seenAt: now };
  }

  /** The tab lost focus: void scans in progress. The last can is remembered. */
  suspend(): void {
    this.generation += 1;
    this.busy = false;
  }

  /** The tab is back: a can still in view counts as the one just handled. */
  resume(now: number): void {
    if (this.last) this.last = { ...this.last, seenAt: now };
  }
}
