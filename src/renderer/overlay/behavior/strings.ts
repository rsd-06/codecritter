// All user-facing lines, keyed by character. {name} / {agent} / {agents} are substituted; an empty
// name is removed gracefully ("{name}! Stretch time!" -> "Stretch time!"). Every key has 3+ variants.
import type { AgentId, CharacterId } from '@shared/types';

export type StringKey =
  | 'stretch'
  | 'stretchDone'
  | 'water'
  | 'message'
  | 'pomodoroFocus'
  | 'pomodoroBreak'
  | 'pomodoroDone'
  | 'done'
  | 'alert'
  | 'error'
  | 'thinking'
  | 'thinkingMany'
  | 'bedtime'
  | 'updated';

export const STRINGS: Record<CharacterId, Record<StringKey, readonly string[]>> = {
  stitch: {
    stretch: [
      '{name}! Stretch time!',
      'Ohana says stretch, {name}! Ehh-ha!',
      'Hey {name}, reach for the sky!',
      'Stretch with me, {name}! Hehe!',
    ],
    stretchDone: ['Nice stretch, {name}!', 'All done! Feels good!', 'Great job, {name}!'],
    water: [
      '{name}! Water time! Glug glug!',
      'Drink some water, {name}!',
      'Hydrate, {name}! Cheers!',
      'Ohana stays hydrated! Drink up, {name}!',
    ],
    message: ['Hey {name}! Look!', 'Psst, {name}! Reminder!', '{name}! Message for you!'],
    pomodoroFocus: [
      'Focus time, {name}! You got this!',
      "Let's go, {name}! Focus mode!",
      'Locked in! Go go go, {name}!',
    ],
    pomodoroBreak: [
      'Break time, {name}! Relax!',
      'Ahh, break! Take it easy, {name}.',
      'Rest up, {name}. Ohana time!',
    ],
    pomodoroDone: [
      'All done, {name}! So proud!',
      "You did it, {name}! Ohana's proud!",
      'Woohoo! Great job, {name}!',
    ],
    done: ['{agent} finished! Yay {name}!', '{agent} is done! Woohoo!', 'Ta-da! {agent} finished, {name}!'],
    alert: ['{agent} needs you, {name}!', 'Uh oh! {agent} needs you!', '{name}! {agent} is calling!'],
    error: ['{agent} hit an error!', 'Uh oh, {agent} broke something, {name}!', 'Oh no! {agent} had a problem!'],
    thinking: ['{agent} is thinking...', 'Shh, {agent} is thinking...', '{agent} is cooking...'],
    thinkingMany: ['{agents} are thinking...', 'Busy busy! {agents} thinking...', '{agents} are on it...'],
    bedtime: [
      'It is late, {name}... go to bed!',
      'Sleepy... go to bed, {name}!',
      'Ohana needs sleep, {name}. Bed time!',
    ],
    updated: [
      'New me! Updated to v{version}, {name}!',
      'Ooh, shiny! v{version} now, {name}! Hehe!',
      'Ohana got an upgrade! v{version}!',
    ],
  },
  yoda: {
    stretch: [
      'Stretch, {name}, you must.',
      'Stiff your back is, {name}. Stretch!',
      'Hmm, stretch you should, yes.',
      'Reach for the sky, {name}, you will.',
    ],
    stretchDone: ['Good stretch, that was.', 'Better, you feel. Yes.', 'Done well, you have, {name}.'],
    water: [
      'Drink water you should, hmm.',
      'Thirsty you are, {name}. Drink!',
      'Hydrate, {name}, you must.',
      'Water, the Force needs. Drink you will.',
    ],
    message: ['A message for you, {name}, there is.', 'Remember this, {name}, you must.', 'Hmm, reminder this is.'],
    pomodoroFocus: [
      'Focus, {name}, you must.',
      'Do or do not. Focus, {name}.',
      'Clear your mind you will. Focus!',
    ],
    pomodoroBreak: [
      'Rest now, {name}, you should.',
      'A break you have earned, hmm.',
      'Relax, {name}. Breathe, you will.',
    ],
    pomodoroDone: [
      'Done, all cycles are. Proud I am, {name}.',
      'Well done, {name}, you have.',
      'Strong with focus you are, {name}.',
    ],
    done: ['Finished, {agent} is. Well done, {name}.', 'Done, {agent} is. Hmm.', 'Complete, {agent} has. Good, yes.'],
    alert: ['Needs you, {agent} does, {name}.', 'Disturbance in the code. {agent} calls.', 'Come, {name}. {agent} needs you.'],
    error: ['Failed, {agent} has. Hmm.', 'An error, {agent} met. Look, {name}, you must.', 'Troubled, {agent} is.'],
    thinking: ['Thinking, {agent} is...', 'Hmm, {agent} ponders...', 'Patience. {agent} thinks...'],
    thinkingMany: ['Thinking, {agents} are...', 'Many minds work: {agents}...', 'Ponder, {agents} do...'],
    bedtime: [
      'Late it is, {name}. Sleep you must.',
      'To bed go, {name}. Rest, you need.',
      'Tired you look, {name}. Hmm. Sleep!',
    ],
    updated: [
      'Updated to v{version}, I have, {name}. Hmm.',
      'Stronger now, I am. Version {version} it is.',
      'Changed I have, {name}. v{version}, hmm.',
    ],
  },
  // deadpan one-liners
  cat: {
    stretch: [
      'Stretch, {name}. I did. Twice.',
      'You sit like a loaf. Stretch.',
      '{name}. Stretch. I will watch.',
      'Up. Stretch. Then sit again. Fine.',
    ],
    stretchDone: ['Adequate. You may sit, {name}.', 'You bend. I am almost impressed.', 'Done. I do this 40 times a day.'],
    water: [
      'Drink water, {name}. Not my water.',
      'Hydrate. I am not asking twice.',
      'Water. Now. I will judge you.',
      'Your cup is empty, {name}. Like my patience.',
    ],
    message: ['{name}. A message. Do not thank me.', 'Reminder. You are welcome.', 'Psst. {name}. Read this.'],
    pomodoroFocus: ['Focus, {name}. I am napping.', 'Work now. Pet me later.', 'Focus mode. Do not disturb me either.'],
    pomodoroBreak: ['Break. Finally. Pet me.', 'Rest, {name}. I do it all day.', 'Break time. Stare at a wall.'],
    pomodoroDone: ['All done. Acceptable, {name}.', 'Done. I am mildly impressed.', 'Finished. You may now feed me.'],
    done: ['{agent} is done. Wow. Amazing.', '{agent} finished. I guess.', '{agent} is done, {name}. Look.'],
    alert: ['{agent} wants you. Not me. You.', '{name}. {agent} needs you. Ugh.', '{agent} is calling. Go.'],
    error: ['{agent} broke something. Typical.', '{agent} failed. I saw nothing.', 'Error. Not my fault, {name}.'],
    thinking: ['{agent} is thinking. Slowly.', '{agent} thinks. I wait.', '{agent} is busy. So am I.'],
    thinkingMany: ['{agents} are thinking. Wow.', '{agents} are busy. I am not.', '{agents} at work. Riveting.'],
    bedtime: ['It is late, {name}. Even I sleep.', 'Bed. Now. I will take the warm spot.', 'Go to sleep, {name}. Seriously.'],
    updated: ['Updated to v{version}. Same cat.', 'v{version} now. Still unimpressed.', 'New version: v{version}. Meh.'],
  },
  // excitable
  dog: {
    stretch: [
      'Stretch time, {name}! Big stretch!',
      'Let us stretch! Paws up! Yay!',
      '{name}! Stretch with me! Wheee!',
      'Up up up! Stretchy time!',
    ],
    stretchDone: ['Best stretch ever, {name}!', 'You did it! Woof! So bendy!', 'Yay! Good human! Again?'],
    water: [
      'Water break! Slurp slurp, {name}!',
      'Drink water, {name}! Good human!',
      'Hydrate! Water is the best! Woof!',
      '{name}! Water! Let us drink! Yay!',
    ],
    message: ['{name}! A message! Woof woof!', 'Ooh! A reminder for you!', 'Look look, {name}! A message!'],
    pomodoroFocus: ['Focus time! You got this, {name}!', 'Let us go! Focus! Woof!', 'Work time! I will guard you!'],
    pomodoroBreak: ['Break! Play time, {name}!', 'Yay, a break! Walkies?', 'Rest time! Belly rubs?'],
    pomodoroDone: ['ALL DONE! Best human ever!', 'You did it, {name}! Woof woof!', 'Done! Treats for everyone!'],
    done: ['{agent} is done! Woof! Yay!', '{agent} finished, {name}! Good bot!', 'Ta-da! {agent} fetched it!'],
    alert: ['{name}! {agent} needs you! Woof!', '{agent} is waiting for you!', 'Hey hey! {agent} wants you!'],
    error: ['Uh oh! {agent} hit an error!', 'Oh no, {name}! {agent} broke!', 'Ruh-roh! {agent} had a problem!'],
    thinking: ['{agent} is thinking! Ooh!', '{agent} is sniffing it out...', '{agent} is on it! Wag wag!'],
    thinkingMany: ['{agents} are thinking! So busy!', '{agents} on the hunt...', 'Wow! {agents} at work!'],
    bedtime: ['Sleepy time, {name}! Bed!', 'It is late! Bed? I will come!', 'Go to bed, {name}! Night night!'],
    updated: ['New me! v{version}! Woof!', 'I learned new tricks! v{version}!', 'Updated to v{version}, {name}! Yay!'],
  },
  // bookish and kind
  owl: {
    stretch: ['Wings out, {name}. Time to stretch.', 'Even owls stretch, {name}. Up we go.', 'A wise body moves. Stretch with me.', 'Pause the page, {name}. Stretch time.'],
    stretchDone: ['Splendid form, {name}!', 'Hoo, much better. Well done!', 'A+ stretching, {name}.'],
    water: ['A sip of water, {name}?', 'Wisdom needs water. Drink up.', 'Studies agree, {name}: water.', 'Hoo is thirsty? You are, {name}.'],
    message: ['Hoo! A note for you, {name}.', 'Ahem. A reminder, {name}.', 'I kept this safe for you, {name}.'],
    pomodoroFocus: ['Quiet in the library. Focus, {name}.', 'Spectacles on. Let us begin.', 'Deep work, {name}. I shall read.'],
    pomodoroBreak: ['Close the book, {name}. Rest.', 'Break time. Look far away a while.', 'Rest your eyes, {name}. I rest one.'],
    pomodoroDone: ['A chapter well finished, {name}!', 'Hoo-ray! All done.', 'Marvellous work, {name}.'],
    done: ['{agent} has finished, {name}.', 'Hoo! {agent} is done.', '{agent} turned in its work. Neat!'],
    alert: ['{agent} has a question, {name}.', 'Hoo? {agent} is asking for you.', '{name}, {agent} needs your wisdom.'],
    error: ['Hmm. {agent} hit an error.', '{agent} made a mistake. We learn.', 'An error, {name}. Let us read it.'],
    thinking: ['Hoo... {agent} is thinking.', '{agent} ponders. Hoo.', 'Shh. {agent} is reading.'],
    thinkingMany: ['Hoo... {agents} are thinking.', '{agents} hold a seminar.', 'So many thinkers: {agents}.'],
    bedtime: ['Night is for owls, {name}. Sleep.', 'I have the night shift. Go to bed.', 'Late, {name}. The book can wait.'],
    updated: ['A new edition: v{version}.', 'Revised and improved! v{version}.', 'I studied. Now I am v{version}.'],
  },
  // sleepy, never in a hurry
  frog: {
    stretch: ['*yawn* Stretch with me, {name}...', 'Long legs need a stretch, {name}.', 'Slow stretch... no rush, {name}.', 'Up off the lily pad, {name}.'],
    stretchDone: ['Ahh. Now I can nap.', 'Nice and loose, {name}. Ribbit.', 'So stretchy... good job.'],
    water: ['Water... my favourite, {name}.', 'Sip sip. Be a happy frog, {name}.', 'Stay damp, {name}. Drink some.', 'Pond break. Have some water.'],
    message: ['Ribbit... a note, {name}.', 'Oh. This is for you, {name}.', '*blink* A reminder floated by.'],
    pomodoroFocus: ['You focus, {name}. I float.', 'Still water, still mind. Focus.', 'One lily pad at a time, {name}.'],
    pomodoroBreak: ['Break... finally. Zzz.', 'Lie down on a leaf, {name}.', 'Do nothing. It is lovely, {name}.'],
    pomodoroDone: ['All done... hop hop, {name}!', 'You did it. Slowly is fine too.', 'Ribbit! Finished. Nap?'],
    done: ['{agent} is done. *happy hop*', 'Hop! {agent} finished, {name}.', 'Oh, {agent} is done already?'],
    alert: ['Psst... {agent} needs you, {name}.', '{agent} is croaking for you.', '*nudge* {agent} is waiting.'],
    error: ['Ribbit! {agent} hit an error.', 'Croak... {agent} fell in the pond.', 'Uh oh. {agent} slipped, {name}.'],
    thinking: ['{agent} is thinking... so am I.', 'Shh... {agent} is floating.', '{agent} thinks. I blink.'],
    thinkingMany: ['{agents} are thinking... zzz.', 'Busy pond today: {agents}.', '{agents} all hopping along.'],
    bedtime: ['Zzz... you too, {name}.', 'The pond is dark. Bed, {name}.', 'Even the crickets stopped, {name}.'],
    updated: ['I grew legs! v{version} now.', 'New frog, same nap. v{version}.', '*stretch* Ribbit. v{version}.'],
  },
  // theatrical and very polite
  count: {
    stretch: ['I vant you to stretch, {name}!', 'Arise, {name}! Stretch vith me!', 'Raise the cape! Raise the arms!', 'You have sat for a century, {name}.'],
    stretchDone: ['Magnificent! You feel... undead no more!', 'Bravo, {name}! A bow!', 'Such grace! I am moved, {name}.'],
    water: ['Drink, {name}! No, just vater.', 'A toast! Of plain vater, {name}.', 'Vater, {name}! The castle vell is full.', 'Your glass is empty, {name}. Tragic!'],
    message: ['A letter arrives, {name}!', 'Good evening. A message for you.', 'By moonlight, a note, {name}!'],
    pomodoroFocus: ['The hour begins, {name}! Focus!', 'Silence in the castle! Ve vork.', 'Draw the curtains. Focus, {name}.'],
    pomodoroBreak: ['Rest, {name}. I recommend a coffin.', 'A pause! Spread your vings.', 'Intermission, {name}! Lovely.'],
    pomodoroDone: ['It is done! Thunder! Applause!', 'Bravo, {name}! Encore!', 'A triumph for the ages, {name}!'],
    done: ['{agent} has risen... finished!', 'Behold, {name}! {agent} is done!', 'Bravo, {agent}! It is complete!'],
    alert: ['{agent} summons you, {name}!', '{name}! {agent} avaits you!', 'A knock at the door: {agent}.'],
    error: ['Curses! {agent} hit an error!', 'Sunlight! {agent} has failed!', 'Alas, {name}! {agent} stumbled!'],
    thinking: ['{agent} broods in the tower...', '{agent} is plotting. Politely.', 'Hush. {agent} is thinking.'],
    thinkingMany: ['{agents} gather at midnight...', '{agents} brood together. Splendid.', 'A council: {agents}!'],
    bedtime: ['The night is mine, {name}. Sleep!', 'Go to bed, {name}. I keep vatch.', 'Mortals sleep now, {name}. Shoo!'],
    updated: ['Reborn! I am v{version}!', 'I rise again, as v{version}!', 'A new cape! v{version}, {name}.'],
  },
};

export const AGENT_LABEL: Record<AgentId, string> = {
  'claude-code': 'Claude',
  codex: 'Codex',
  cursor: 'Cursor',
  gemini: 'Gemini',
  antigravity: 'Antigravity',
  kiro: 'Kiro',
  copilot: 'Copilot',
  opencode: 'OpenCode',
  devin: 'Devin',
  generic: 'Agent',
};

export function agentLabel(agent: string): string {
  return (AGENT_LABEL as Record<string, string>)[agent] ?? 'Agent';
}

/** Remove the {name} token (and its punctuation) when the user has no name set. */
export function stripName(s: string): string {
  let out = s
    .replace(/^\s*\{name\}[!,.:]?\s*/, '')
    .replace(/,\s*\{name\}/g, '')
    .replace(/\s*\{name\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .trim();
  if (out.length > 0) out = out[0]!.toUpperCase() + out.slice(1);
  return out;
}

export interface Vars {
  name?: string;
  agent?: string;
  agents?: string;
  version?: string;
}

export function format(template: string, v: Vars = {}): string {
  const name = (v.name ?? '').trim();
  let s = name ? template.replace(/\{name\}/g, name) : stripName(template);
  if (v.agent !== undefined) s = s.replace(/\{agent\}/g, v.agent);
  if (v.agents !== undefined) s = s.replace(/\{agents\}/g, v.agents);
  if (v.version !== undefined) s = s.replace(/\{version\}/g, v.version);
  return s;
}

/** Pick a random variant for `key` (never the same index twice in a row when `avoid` is given). */
export function pick(
  character: CharacterId,
  key: StringKey,
  vars: Vars,
  rng: () => number = Math.random,
  avoid = -1,
): { text: string; index: number } {
  const list = STRINGS[character][key];
  let i = Math.floor(rng() * list.length) % list.length;
  if (i === avoid && list.length > 1) i = (i + 1) % list.length;
  return { text: format(list[i]!, vars), index: i };
}

/** Truncate with ASCII dots so the pixel font never needs a fallback glyph. */
export function truncate(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, Math.max(1, max - 3)).trimEnd()}...`;
}
