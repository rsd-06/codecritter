// All user-facing lines, keyed by character. {name} / {agent} / {agents} are substituted; an empty
// name is removed gracefully ("{name}! Stretch time!" -> "Stretch time!"). Every key has 3+ variants.
import type { AgentId, CharacterId } from '@shared/types';

export type StringKey =
  | 'stretch'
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
  // playful vampire
  mavis: {
    stretch: [
      'Stretch your wings, {name}!',
      'Up, up! Big bat stretch!',
      '{name}! Stretch time! Flap flap!',
      'Hang upside down... or just stretch!',
    ],
    water: [
      'Drink up, {name}! Water, not blood!',
      'Hydrate! Even vampires need it!',
      'Water time, {name}! Bottoms up!',
      'Sip sip! Stay fresh, {name}!',
    ],
    message: ['Ooh, {name}! A message!', 'Psst! Reminder from the castle!', '{name}! Look, a note!'],
    pomodoroFocus: ['Focus time, {name}! You got this!', 'Night shift starts now!', 'Locked in! Go, {name}!'],
    pomodoroBreak: ['Break time! Let us fly!', 'Relax, {name}! Coffin nap?', 'Break! Stretch those wings!'],
    pomodoroDone: ['All done, {name}! So proud!', 'You did it! Party at the hotel!', 'Woohoo! Great job, {name}!'],
    done: ['{agent} is done! Yay, {name}!', '{agent} finished! Ta-da!', 'Woohoo! {agent} is done!'],
    alert: ['{name}! {agent} needs you!', '{agent} is calling, {name}!', 'Hey! {agent} wants you!'],
    error: ['Yikes! {agent} hit an error!', 'Oh no, {agent} broke something!', 'Uh oh, {name}! {agent} failed!'],
    thinking: ['{agent} is thinking...', 'Shh... {agent} is brewing...', '{agent} is on it...'],
    thinkingMany: ['{agents} are thinking...', 'Busy night! {agents} at work...', '{agents} are on it...'],
    bedtime: [
      'Sun is coming, {name}! Bed!',
      'Even I sleep sometime, {name}!',
      'Late night? Rest, {name}!',
    ],
    updated: ['New look! v{version}, {name}!', 'Ooh, updated to v{version}!', 'v{version}! Fresh as a full moon!'],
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
