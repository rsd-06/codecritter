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
  | 'stop'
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
    stop: ['Okay okay, no more nudges!', 'Fine! Ohana still loves you!', 'I stop. For now. Hehe.'],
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
    stop: ['Stop, I will. Hmm.', 'Leave you be, I shall.', 'Your choice, this is. Hmm.'],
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
    stop: ['Fine. I will stop. For now.', 'Noted. I am leaving. Slowly.', 'As you wish. I saw nothing.'],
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
    stop: ['Okay! No more nudges! Woof!', 'Got it! I will stop! Wag!', 'Okay okay! Bye for now!'],
    snooze: ['5 more min! I will wait!', 'Okay! 5 min! Wag wag!', 'Five min! Then play? Work!'],
    left: ['Yay, you left it! Woof!', 'Good job leaving, {name}!', 'Away from it! So proud!'],
    dragged: ['Whoa! Okay okay! 5 min!', 'Wheee! Carry me! Back in 5!', 'Okay! I will go! Woof!'],
  },
  // bookish and kind
  owl: {
    nudge: ['{min} min of {what}, {name}. Hoo.', 'Ahem. {min} min of {what}.', 'You have been {what} for {min} min.', 'My notes say: {min} min of {what}.'],
    nudgeDaily: ['Your daily limit, {name}. Hoo.', '{min} min today. I kept count.', 'Enough for one day, {name}.'],
    arrive: ['Hoo! I shall wait right here.', 'Excuse me. I perch here now.', 'A visit from your owl, {name}.'],
    nag: ['I am still watching, {name}.', 'A wise one would stop here.', 'Shall we go back, {name}?'],
    hint: ['Click me to stop it.', 'Click me to cancel, {name}.', 'One click saves the tab.'],
    cancelled: ['Very well. The tab stays.', 'Cancelled. A fair choice.', 'Saved, {name}. Just in time.'],
    closed: ['Closed, like a finished book.', 'The tab is shut. Onward!', 'Done. Back to it, {name}.'],
    back: ['Splendid. Back to work, {name}.', 'A wise choice, {name}!', 'Hoo-ray for focus!'],
    stop: ['As you wish. No more nudges.', 'Understood. I fly home.', 'I shall trust you, {name}.'],
    snooze: ['Five minutes. I have a watch.', 'Five more, then, {name}.', 'Five min. I read meanwhile.'],
    left: ['Well done leaving it, {name}.', 'Wisely left. Hoo!', 'That took will. Bravo.'],
    dragged: ['Oh! Very well. Five min.', 'Relocated! Back in five.', 'Hoo! I will go. Five min.'],
  },
  // sleepy, never in a hurry
  frog: {
    nudge: ['{min} min of {what}... ribbit.', 'Mmm. {min} min of {what}, {name}.', 'You drifted: {min} min of {what}.', '{name}... {min} min of {what}.'],
    nudgeDaily: ['Daily limit... ribbit, {name}.', '{min} min today. Big pond.', 'That is enough for today.'],
    arrive: ['Plop. I live here now.', 'Hi. I sat on your tab.', '*plop* Hello, {name}.'],
    nag: ['Still here... still a frog.', 'Hop back to work, {name}?', 'I can sit here all day.'],
    hint: ['Tap me to stop... ribbit.', 'Click the frog to cancel.', 'Click me, {name}. Quick-ish.'],
    cancelled: ['Okay. The tab floats on.', 'Phew... that was fast.', 'Saved. Back to blinking.'],
    closed: ['Gulp. Tab gone.', 'Plop. Closed it, {name}.', 'Yum. One tab less.'],
    back: ['Hop hop, back to work!', 'Good. I can nap now.', 'Nice hop, {name}.'],
    stop: ['Okay... no more nudges.', 'I will float away, then.', 'Fine by me. Zzz.'],
    snooze: ['Five min... I will nap.', 'Okay. Five more. Zzz.', 'Five min. Wake me, {name}.'],
    left: ['You hopped away. Nice.', 'Good leap, {name}.', 'Calm water again. Ahh.'],
    dragged: ['Whoa... okay. Five min.', 'Ribbit! Going, going.', 'Carried off. Back in five.'],
  },
  // theatrical and very polite
  count: {
    nudge: ['{min} min of {what}! The horror!', '{name}! {min} min of {what}!', 'Ve have been {what} {min} min!', 'Alas! {min} min of {what}, {name}.'],
    nudgeDaily: ['The daily limit has fallen!', '{min} min today, {name}! Gasp!', 'Enough! The day is spent.'],
    arrive: ['Good evening. I have arrived!', 'I vas invited. By your tab.', 'Behold! I stand on your tab!'],
    nag: ['I am immortal. I can vait.', 'Vork calls, {name}! Hear it?', 'Still here! Still dramatic!'],
    hint: ['Click to break the spell!', 'Click me, {name}! Hurry!', 'One click stops me!'],
    cancelled: ['Mercy! The tab lives on!', 'Spared! You are kind, {name}.', 'Curses! Vell, vell. It stays.'],
    closed: ['The tab is dust! Bleh!', 'Gone, vith a puff of smoke!', 'It is done. To vork, {name}!'],
    back: ['Bravo! You return to vork!', 'The spell is broken, {name}!', 'Such discipline! I bow.'],
    stop: ['I vithdraw. Good night!', 'As you command, {name}.', 'No more nudges. My vord.'],
    snooze: ['Five minutes, {name}! Tick tock!', 'Five more. I count them all.', 'Five min. Then I rise again!'],
    left: ['You escaped it, {name}! Bravo!', 'Free at last! Vonderful!', 'A noble exit, {name}.'],
    dragged: ['Unhand me! Fine, five min.', 'Vhoosh! I return in five!', 'My cape! Very vell, five min.'],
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
