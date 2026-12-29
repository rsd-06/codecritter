// Expression gallery: every preset, every character, side by side.
import { DEFAULT_PALETTES } from '@shared/defaults';
import type { CharacterId } from '@shared/types';
import { CHARACTER_IDS, createCharacter } from '../overlay/characters';
import { EXPRESSION_NAMES } from '../overlay/engine/expression';
import { defaultPoseState, type ExpressionName, type PawPose, type PoseName, type PropName } from '../overlay/engine/types';

const only = new URLSearchParams(location.search).get('only') as CharacterId | null;
const IDS: CharacterId[] = only ? [only] : [...CHARACTER_IDS];
const POSES: PoseName[] = ['sit', 'crouch', 'pounce', 'sleep', 'stretch', 'alert'];
const PAWS: PawPose[] = ['down', 'knead-L', 'knead-R', 'up', 'hold-cup', 'hold-paper', 'chin', 'wave', 'side-L', 'side-R', 'roll', 'toes'];

const grid = document.getElementById('grid')!;
const scaleSel = document.getElementById('gscale') as HTMLSelectElement;
const poseSel = document.getElementById('gpose') as HTMLSelectElement;
const modeSel = document.getElementById('gmode') as HTMLSelectElement;
const pawsSel = document.getElementById('gpaws') as HTMLSelectElement;
POSES.forEach((p) => poseSel.add(new Option(p)));
PAWS.forEach((p) => pawsSel.add(new Option(p)));
const params = new URLSearchParams(location.search);
if (params.get('pose')) poseSel.value = params.get('pose')!;
if (params.get('paws')) pawsSel.value = params.get('paws')!;
if (params.get('scale')) scaleSel.value = params.get('scale')!;
if (params.get('mode')) modeSel.value = params.get('mode')!;

const chars = Object.fromEntries(IDS.map((id) => [id, createCharacter(id, DEFAULT_PALETTES[id])])) as Record<
  CharacterId,
  ReturnType<typeof createCharacter>
>;

const PROPS: PropName[] = ['cup', 'paper', 'laptop', 'cane', 'note', 'keys', 'saber'];

function render(): void {
  const scale = Number(scaleSel.value);
  const mode = modeSel.value;
  const items: string[] =
    mode === 'poses' ? POSES : mode === 'paws' ? PAWS : mode === 'props' ? PROPS : [...EXPRESSION_NAMES];
  const baseExpr = (params.get('expr') as ExpressionName | null) ?? 'neutral';
  grid.replaceChildren();
  for (const name of items) {
    const card = document.createElement('figure');
    card.className = 'card';
    const row = document.createElement('div');
    row.className = 'pair';
    for (const id of IDS) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 112;
      c.style.width = `${64 * scale}px`;
      c.style.height = `${112 * scale}px`;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.translate(0, 48);
      const st = defaultPoseState();
      st.expression = mode === 'expressions' ? (name as ExpressionName) : baseExpr;
      st.petted = params.get('petted') === '1';
      st.pull = Number(params.get('pull') ?? 1);
      if (params.get('keys') === '1') st.prop = 'keys';
      st.pose = (mode === 'poses' ? name : poseSel.value) as PoseName;
      st.paws = (mode === 'paws' ? name : mode === 'props' && name === 'cup' ? 'hold-cup' : pawsSel.value) as PawPose;
      if (mode === 'props') {
        st.prop = name as PropName;
        st.propProgress = Number(params.get('progress') ?? 0.7);
        if (name === 'paper') st.paws = 'hold-paper';
        if (name === 'laptop' || name === 'keys') st.paws = 'knead-L';
        if (name === 'saber') st.paws = 'hold-cup';
      }
      chars[id].draw(ctx, st, 0);
      row.append(c);
    }
    const cap = document.createElement('figcaption');
    cap.textContent = name;
    card.append(row, cap);
    grid.append(card);
  }
}
[scaleSel, poseSel, pawsSel, modeSel].forEach((s) => s.addEventListener('change', render));
render();
(window as unknown as { __gallery: unknown }).__gallery = { render };
