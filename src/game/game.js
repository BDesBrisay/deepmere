import { ROOMS, OBJECTS, DIRS, TREASURES, MAX_SCORE, lit, basinCount } from './world.js';

export const SAVE_VERSION = 1;

export function newState() {
  const loc = {};
  for (const [id, o] of Object.entries(OBJECTS)) if (o.item) loc[id] = o.start ?? null;
  return { v: SAVE_VERSION, room: 'shore', loc, flags: {}, moves: 0, score: 0, got: [], seen: ['shore'], t0: Date.now() };
}

export function isDark(s, roomId = s.room) {
  return !!ROOMS[roomId].dark && !lit(s);
}

/** Objects in the current room that the player can interact with. */
export function roomObjects(s) {
  if (isDark(s)) return [];
  const out = [];
  for (const [id, o] of Object.entries(OBJECTS)) {
    const here = o.item ? s.loc[id] === s.room : o.room === s.room;
    if (!here) continue;
    if (o.visible && !o.visible(s)) continue;
    out.push(id);
  }
  return out;
}

export function inventory(s) {
  return Object.keys(OBJECTS).filter((id) => OBJECTS[id].item && s.loc[id] === 'inv');
}

export function exitsOf(s) {
  const room = ROOMS[s.room];
  return Object.entries(room.exits).map(([dir, ex]) => ({
    dir,
    to: ex.to,
    bearing: DIRS[dir].bearing,
    open: ex.when ? ex.when(s) : true,
    label: s.seen.includes(ex.to) ? ROOMS[ex.to].name.replace(/^The /, '') : DIRS[dir].name,
  }));
}

/** Verbs available for an object, as [{verb, label, with?}]. */
export function actionsFor(s, id) {
  const o = OBJECTS[id];
  const acts = [{ verb: 'examine', label: 'Examine' }];
  const inInv = s.loc[id] === 'inv';
  if (o.item && !inInv) acts.push({ verb: 'take', label: 'Take' });
  for (const [verb, v] of Object.entries(o.verbs || {})) {
    if (v.when && !v.when(s)) continue;
    acts.push({ verb, label: v.label });
  }
  if (!inInv) {
    const inv = inventory(s).filter((i) => i !== id);
    if (inv.length) acts.push({ verb: 'use', label: 'Use…', items: inv });
  }
  return acts;
}

function makeApi(s, out) {
  return {
    score(key, pts) {
      if (s.got.includes(key)) return;
      s.got.push(key);
      s.score = Math.min(MAX_SCORE, s.score + pts);
      if (pts) out.events.push({ type: 'score', pts });
    },
    event(type) {
      out.events.push({ type });
    },
  };
}

/** Perform a verb on an object. Returns {text, events}. Mutates state. */
export function perform(s, id, verb, withId, ctx = {}) {
  const o = OBJECTS[id];
  const out = { text: '', events: [] };
  const api = makeApi(s, out);
  s.moves++;
  if (verb === 'examine') {
    out.text = typeof o.examine === 'function' ? o.examine(s) : o.examine;
    if (o.after) o.after(s);
    out.events.push({ type: 'examine', id });
  } else if (verb === 'take') {
    const ok = o.canTake ? o.canTake(s) : true;
    if (ok !== true) out.text = ok;
    else {
      s.loc[id] = 'inv';
      out.text = `Taken: ${o.name}.`;
      if (o.treasure) {
        api.score('take-' + id, 10);
        out.text = `You take the ${o.name}. ` + treasureLine(id);
      }
      if (id === 'lantern' && s.flags.lanternLit) out.text = 'You lift the lantern from its nail. It is still burning.';
      out.events.push({ type: 'take', id });
    }
  } else if (verb === 'use') {
    const fn = o.use && o.use[withId];
    const wo = OBJECTS[withId];
    out.text = fn ? fn(s, api, ctx) : `You try the ${wo.name} on the ${o.name}. Nothing useful happens.`;
  } else {
    const v = o.verbs && o.verbs[verb];
    out.text = v ? v.run(s, api, ctx) : 'Nothing happens.';
  }
  return out;
}

function treasureLine(id) {
  return {
    moth: 'Its wings tremble against your palm. A treasure of the Lanternwrights.',
    pearl: 'It is heavy, and cold, and full of moonlight. A treasure of the Lanternwrights.',
    bell: 'It gives a faint shiver of a note as you lift it. A treasure of the Lanternwrights.',
    crown: 'The coals in its setting brighten at your touch. A treasure of the Lanternwrights.',
    astrolabe: 'The stars on its face seem to wheel slowly. A treasure of the Lanternwrights.',
  }[id];
}

/** Attempt to move. Returns {ok, text, events}. */
export function move(s, dir) {
  const ex = ROOMS[s.room].exits[dir];
  if (!ex) return { ok: false, text: 'You can not go that way.', events: [] };
  if (ex.when && !ex.when(s)) return { ok: false, text: ex.no, events: [{ type: 'blocked' }] };
  if (ROOMS[ex.to].dark && !lit(s)) {
    return {
      ok: false,
      text:
        s.loc.lantern === 'inv'
          ? 'Beyond here the dark is absolute. You would break your neck. Your lantern is not lit.'
          : 'Beyond here the dark is absolute. You will not go on without a light.',
      events: [{ type: 'blocked' }],
    };
  }
  s.room = ex.to;
  s.moves++;
  const first = !s.seen.includes(ex.to);
  if (first) s.seen.push(ex.to);
  return { ok: true, first, text: describe(s), events: [{ type: 'move', dir }] };
}

export function describe(s) {
  return ROOMS[s.room].desc(s);
}

export function rank(score) {
  if (score >= 100) return 'Keeper of the Great Lamp';
  if (score >= 80) return 'Master Lanternwright';
  if (score >= 55) return 'Journeyman of the Deep';
  if (score >= 30) return 'Apprentice Lamplighter';
  if (score >= 10) return 'Curious Wanderer';
  return 'Lost Tourist';
}

/** A gentle hint for the current situation. */
export function hint(s) {
  const has = (i) => s.loc[i] === 'inv';
  if (!has('hook') || !has('lantern')) return 'The boathouse to the east of the shore might have something useful. Old boathouses always have a few tools lying around.';
  if (!s.flags.drawer) return 'Lanterns need flame. Have you looked through the workbench in the boathouse?';
  if (!has('matches')) return 'There were matches in that drawer.';
  if (!s.flags.lanternLit) return 'Your lantern is not lit. Open the bag and light it.';
  if (s.loc.moth === null) return 'Something silver glints in the boathouse rafters. Your boat hook is long.';
  if (!s.flags.hatch) return 'The hatch on the cairn is rusted shut. A long pole could work as a lever.';
  if (!s.flags.drained) return 'The chapel is flooded. Somewhere past the glowing grotto, old machinery might control the water.';
  if (s.loc.pearl === 'chapel') return 'The chapel is drained now. Go and see what was on the altar.';
  if (!s.flags.gate) return 'The Great Gate shows two flames waiting. Try setting treasures in the basin in the gate hall.';
  if (s.loc.bell === 'bellhall') return 'There is a bell north of the chapel. The hymn there has advice for you.';
  if (!s.flags.eft) return 'Read the hymn in the hall of bells, then think about what has a silver tongue.';
  if (!s.flags.keyFound) return 'Look carefully at the mushroom ring in the grotto.';
  if (!s.flags.aligned) return 'The astrolabe asks you to face the waters you came from. Look around until you face the mural of the Mere, then set the stars.';
  if (s.loc.astrolabe === 'observatory') return 'The golden disc of the astrolabe came loose. Take it.';
  if (!s.flags.chest) return 'The forge chest has a keyhole shaped like an anvil. Remember the key in the grotto.';
  if (s.loc.crown === 'forge') return 'The crown is in the open chest.';
  if (basinCount(s) < 5) {
    const missing = TREASURES.filter((t) => s.loc[t] !== 'basin').map((t) => OBJECTS[t].name);
    return `The basin in the gate hall still needs: ${missing.join(', ')}.`;
  }
  if (!s.flags.won) return 'Everything is ready. Go down to the Heart of Deepmere and kindle the Great Lamp with your lantern.';
  return 'You have done it. Share your journey!';
}

// ---------------------------------------------------------------------------
// Save / share encoding. Compact: room index, flags bitfield, item locations.
// ---------------------------------------------------------------------------
const ROOM_IDS = Object.keys(ROOMS);
const ITEM_IDS = Object.keys(OBJECTS).filter((id) => OBJECTS[id].item);
const FLAG_IDS = ['hatch', 'drawer', 'lanternLit', 'drained', 'gate', 'eft', 'keyFound', 'aligned', 'chest', 'won'];
const LOCS = [null, 'inv', 'basin', ...ROOM_IDS];

export function encodeState(s) {
  const bytes = [SAVE_VERSION, ROOM_IDS.indexOf(s.room)];
  let f = 0;
  FLAG_IDS.forEach((k, i) => {
    if (s.flags[k]) f |= 1 << i;
  });
  bytes.push(f & 255, f >> 8);
  for (const id of ITEM_IDS) bytes.push(LOCS.indexOf(s.loc[id]));
  bytes.push(s.score, s.moves & 255, (s.moves >> 8) & 255);
  let seen = 0;
  ROOM_IDS.forEach((r, i) => {
    if (s.seen.includes(r)) seen |= 1 << i;
  });
  bytes.push(seen & 255, seen >> 8);
  bytes.push(s.got.length, ...s.got.map((g) => GOT_KEYS.indexOf(g)));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const GOT_KEYS = ['hatch', 'light', 'drain', 'eft', 'align', 'win', ...TREASURES.map((t) => 'take-' + t), ...TREASURES.map((t) => 'place-' + t)];

export function decodeState(str) {
  try {
    const b = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = [...b].map((c) => c.charCodeAt(0));
    let i = 0;
    if (bytes[i++] !== SAVE_VERSION) return null;
    const s = newState();
    s.room = ROOM_IDS[bytes[i++]];
    const f = bytes[i++] | (bytes[i++] << 8);
    FLAG_IDS.forEach((k, j) => {
      if (f & (1 << j)) s.flags[k] = true;
    });
    for (const id of ITEM_IDS) s.loc[id] = LOCS[bytes[i++]] ?? null;
    s.score = bytes[i++];
    s.moves = bytes[i++] | (bytes[i++] << 8);
    const seen = bytes[i++] | (bytes[i++] << 8);
    s.seen = ROOM_IDS.filter((_, j) => seen & (1 << j));
    const n = bytes[i++] || 0;
    s.got = [];
    for (let k = 0; k < n; k++) s.got.push(GOT_KEYS[bytes[i++]]);
    s.got = s.got.filter(Boolean);
    if (!s.room) return null;
    return s;
  } catch {
    return null;
  }
}

export { ROOMS, OBJECTS, MAX_SCORE };
