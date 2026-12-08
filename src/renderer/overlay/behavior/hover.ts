// Click-through gate (pure). The overlay is click-through except over the critter's own pixels; the
// renderer decides from hit-tests and tells the shell. The shell can also reset click-through on its
// own (show after hide, window re-creation, a native menu, a peek slide), so a plain "send on change"
// cache goes stale: the renderer would believe the window is interactive while the shell has made it
// click-through again, and clicks on the visible critter fall through to the app behind it.
// Fix: the gate re-asserts the current state every REASSERT_S while hit-tests keep arriving, and
// forgets its cache whenever the shell may have changed things behind its back (`invalidate`).

export const REASSERT_S = 0.5;

export class HoverGate {
  private sent: boolean | null = null;
  private sentAt = -Infinity;

  /**
   * Feed one hit-test result at time `t` (s). Returns the value to send to the shell
   * (`setInteractive`), or null when nothing needs sending.
   */
  update(over: boolean, t: number): boolean | null {
    if (over !== this.sent || t - this.sentAt >= REASSERT_S) {
      this.sent = over;
      this.sentAt = t;
      return over;
    }
    return null;
  }

  /** The shell may have changed click-through on its own: the next hit-test is always sent. */
  invalidate(): void {
    this.sent = null;
  }

  /** What the shell was last told (null = unknown). */
  get state(): boolean | null {
    return this.sent;
  }
}
