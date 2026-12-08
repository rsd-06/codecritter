// The 'focus' behaviour state: while Focus Guard has a nudge or a visit going, the critter belongs to it
// (right below reminders, above the agent / typing / scroll reactions).
import type { Brain } from './brain';
import type { BState } from './states';

export class FocusState implements BState {
  readonly id = 'focus';
  readonly minDuration = 0;
  readonly interruptible = true;
  wants(b: Brain): boolean {
    return b.focus.wants();
  }
  enter(_b: Brain): void {}
  update(_dt: number, b: Brain): void {
    b.focus.update();
  }
  exit(_b: Brain): void {}
  animates(b: Brain): boolean {
    return b.focus.animates();
  }
  nextEvent(b: Brain): number {
    return b.focus.nextEvent();
  }
}
