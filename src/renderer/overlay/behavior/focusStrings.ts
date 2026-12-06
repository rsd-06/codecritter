// Focus Guard lines, per character voice. {min} minutes, {what} scrolling / watching / playing, {n} seconds,
// {name} the user's name (dropped gracefully when empty). Playful, never hostile. Bubbles hold two lines of
// ~22 characters, so every line stays under 44 characters once filled in (focus.test.ts checks).
import type { CharacterId } from '@shared/types';
import type { FocusCategory } from '@shared/focus';
import { format } from './strings';

export type FocusStringKey =
  | 'nudge'
  | 'nudgeDaily'
  | 'arrive'
  | 'nag'
  | 'hint'
  | 'cancelled'
  | 'closed'
  | 'back'
  | 'snooze'
  | 'left'
  | 'dragged';

export const FOCUS_STRINGS: Record<CharacterId, Record<FocusStringKey, readonly string[]>> = {
  stitch: {
    nudge: [
      "You've been {what} for {min} min...",
      'Hehe, {min} min of {what}, {name}!',
      'Psst {name}! {min} min of {what}!',
      'Ohana says: enough {what} for now!',
    ],
    nudgeDaily: ['Daily limit reached, {name}! Ehh!', 'That is {min} min today, {name}...', 'Daily total hit! Break time!'],
    arrive: ['Psst! Over here, {name}!', 'Hello! I am on your tab!', 'Look who is here! Hehe!'],
    nag: ['Still {what}? Hehe, come on!', 'Ohana misses you! Work time?', 'Hey hey! Click me, {name}!'],
    hint: ['Click me to stop!', 'Click me, {name}! Quick!', 'Click me to cancel!'],
    cancelled: ['Phew! Tab saved! Hehe!', 'Okay okay, tab is safe!', 'Cancelled! You win, {name}!'],
    closed: ['Tab closed! You are welcome!', 'Bye bye tab! Hehe!', 'Done! Back to work, {name}!'],
    back: ['Yay! Back to work, {name}!', 'Ohana is proud! Go go go!', "That's the spirit, {name}!"],
    snooze: ['5 more min. I am watching!', 'Okay okay... 5 min!', 'Five min. Then we talk, hehe.'],
    left: ['Good! Away from the scroll!', 'Thanks for leaving it, {name}!', 'Phew! Back to real life!'],
    dragged: ['Hey! Okay, okay, I will go.', 'Wheee! Five min, no more!', 'Fine, fine. See you in 5.'],
  },
  yoda: {
    nudge: [
      'For {min} min, {what} you have been.',
      '{min} min of {what}, hmm. Enough!',
      'Too long, {what} you are, {name}.',
      'Much {what} this is. Stop, you must.',
    ],
    nudgeDaily: ['Reached, your daily limit is, {name}.', '{min} min today, hmm. Too much.', 'Enough for today, this is.'],
    arrive: ['Here I am, hmm. See me, you do?', 'On your tab I stand, {name}.', 'Look at me, you must. Hmm.'],
    nag: ['Back to work, you should, {name}.', 'Distracted you are. Hmm.', 'Click me, you must. Choose, you will.'],
    hint: ['Stop me, click you must.', 'Click me to cancel, hmm.', 'Click, {name}. Spare it.'],
    cancelled: ['Spared, the tab is. Hmm.', 'Cancelled, it is. Wise, you are.', 'Saved, your tab is, {name}.'],
    closed: ['Closed, the tab is. Welcome you are.', 'Gone, the tab is. Hmm.', 'Done, it is. Work, you will.'],
    back: ['Wise, you are, {name}. Work!', 'Back to work, good. Hmm.', 'Proud I am, {name}.'],
    snooze: ['Five more minutes, then. Hmm.', 'Watching you, I am. Five min.', 'Five min, yes. Then, work you must.'],
    left: ['Left it, you have. Good, hmm.', 'Wise choice, leaving was, {name}.', 'Away from it, you are. Good.'],
    dragged: ['Hmm! Move me, you did. Go I will.', 'Fine. Five min, you have.', 'Carried away, I am. Hmm.'],
  },
  // deadpan one-liners
  cat: {
    nudge: [
      '{min} min of {what}. Impressive.',
      'You have been {what} for {min} min.',
      'Still {what}? {min} min. Bold.',
      '{min} min of {what}, {name}. Cool.',
    ],
    nudgeDaily: ['Daily limit reached. Shocking.', '{min} min today. I counted.', 'That is enough for today, {name}.'],
    arrive: ['I am here now. Deal with it.', 'Hello. I live on your tab now.', 'Do not mind me. Keep scrolling.'],
    nag: ['I can stare all day, {name}.', 'Still here. Still judging.', 'Click me. I dare you.'],
    hint: ['Click me. Or lose the tab.', 'Click to cancel. Or not.', 'Stop me. I dare you.'],
    cancelled: ['Fine. The tab lives.', 'Cancelled. I am not mad.', 'Spared. You owe me.'],
    closed: ['Tab closed. You are welcome.', 'Gone. Like my patience.', 'Closed. Now work, {name}.'],
    back: ['Good. Work. I will nap.', 'Back to work. Finally.', 'Wow. Productive. I am moved.'],
    snooze: ['Five min. I am counting.', 'Fine. Five min. Then I return.', 'Five min. I will be right here.'],
    left: ['You left. I am almost proud.', 'Good. Away from it. Meh.', 'Look at you. Leaving things.'],
    dragged: ['Excuse me. Fine. Five min.', 'Rude. I will be back in 5.', 'You carry me. Fine. Five min.'],
  },
  // excitable
  dog: {
    nudge: [
      '{min} min of {what}! Woof!',
      "You've been {what} for {min} min!",
      'Hey {name}! {min} min of {what}!',
      'Woof! Enough {what}? Let us work!',
    ],
    nudgeDaily: ['Daily limit! Woof woof!', '{min} min today, {name}! Whoa!', 'Daily total hit! Break time!'],
    arrive: ['Hi hi hi! I am on your tab!', 'Over here, {name}! Woof!', 'Surprise! It is me! Wag wag!'],
    nag: ['Still here! Let us work, {name}!', 'Work time! Please? Woof!', 'Click me! Click click click!'],
    hint: ['Click me to stop it!', 'Click me! Quick! Woof!', 'Click to cancel, {name}!'],
    cancelled: ['Yay! Tab saved! Woof!', 'Phew! You clicked me! Yay!', 'Cancelled! Good human!'],
    closed: ['Tab closed! Good boy me!', 'Fetched it! Gone! Woof!', 'Done! Back to work, {name}!'],
    back: ['Yay! Back to work! Woof!', 'Good human! Let us go!', 'Best human ever, {name}!'],
    snooze: ['5 more min! I will wait!', 'Okay! 5 min! Wag wag!', 'Five min! Then play? Work!'],
    left: ['Yay, you left it! Woof!', 'Good job leaving, {name}!', 'Away from it! So proud!'],
    dragged: ['Whoa! Okay okay! 5 min!', 'Wheee! Carry me! Back in 5!', 'Okay! I will go! Woof!'],
  },
  // playful vampire
  mavis: {
    nudge: [
      "You've been {what} for {min} min!",
      '{min} min of {what}, {name}! Bat-ty!',
      'Psst! {min} min of {what}!',
      'That is a lot of {what}, {name}!',
    ],
    nudgeDaily: ['Daily limit hit, {name}!', '{min} min today! Time to stop!', 'Daily total! Fly away from it!'],
    arrive: ['Boo! Over here, {name}!', 'Surprise! I am on your tab!', 'Peekaboo! It is me!'],
    nag: ['Still here, {name}! Back to work?', 'Flap flap! Click me, {name}!', 'Hellooo! Time to work!'],
    hint: ['Click me to stop!', 'Click me, {name}! Hurry!', 'Click to cancel!'],
    cancelled: ['Phew! Tab saved! Eep!', 'Okay okay! Saved!', 'Cancelled! You win, {name}!'],
    closed: ['Tab closed! Poof!', 'Gone in a puff! Yay!', 'Closed! Now work, {name}!'],
    back: ['Yay! Back to work, {name}!', 'That is the spirit!', 'So proud of you, {name}!'],
    snooze: ['Five more min. Watching you!', 'Okay! 5 min! Flap flap!', 'Five min. Then I come back!'],
    left: ['You left! Hooray, {name}!', 'Good! Away from it! Yay!', 'Phew! Back to real life!'],
    dragged: ['Hey! Okay, okay, I fly off!', 'Whoa! Five min, then I return!', 'Fine! See you in 5!'],
  },
};

export const WHAT: Record<FocusCategory, string> = { shortVideo: 'scrolling', video: 'watching', games: 'playing' };

export interface FocusVars {
  name?: string;
  min?: number;
  what?: string;
  n?: number;
}

/** Fill {min} / {what} / {n}, then the shared name handling. */
export function formatFocus(template: string, v: FocusVars = {}): string {
  let s = template;
  if (v.min !== undefined) s = s.replace(/\{min\}/g, String(v.min));
  if (v.what !== undefined) s = s.replace(/\{what\}/g, v.what);
  if (v.n !== undefined) s = s.replace(/\{n\}/g, String(v.n));
  return format(s, { name: v.name });
}

/** A random line (never the same index twice in a row when `avoid` is given). */
export function pickFocus(
  character: CharacterId,
  key: FocusStringKey,
  vars: FocusVars,
  rng: () => number = Math.random,
  avoid = -1,
): { text: string; index: number } {
  const list = FOCUS_STRINGS[character][key];
  let i = Math.floor(rng() * list.length) % list.length;
  if (i === avoid && list.length > 1) i = (i + 1) % list.length;
  return { text: formatFocus(list[i]!, vars), index: i };
}
