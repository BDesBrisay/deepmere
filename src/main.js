import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import './style.css';
import { World3D } from './engine/world3d.js';
import { preloadTextures } from './engine/textures.js';
import { Audio } from './audio.js';
import * as G from './game/game.js';
import { ROOMS, OBJECTS, DIRS, MAX_SCORE } from './game/world.js';

const $ = (id) => document.getElementById(id);
const audio = new Audio();
const SAVE_KEY = 'deepmere.save';
const BEST_KEY = 'deepmere.best';

// ---------------------------------------------------------------------------
// State: shared link > saved game > new game
// ---------------------------------------------------------------------------
let shared = null;
const hashMatch = location.hash.match(/j=([\w-]+)/);
if (hashMatch) shared = G.decodeState(hashMatch[1]);
let saved = null;
try {
  saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
  if (saved && saved.v !== G.SAVE_VERSION) saved = null;
} catch {
  saved = null;
}
let state = G.newState();
let started = false;
let busy = false;
const journal = [];

function save() {
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

// ---------------------------------------------------------------------------
// 3D world
// ---------------------------------------------------------------------------
const world = new World3D($('c'), { onTap: (id, x, y) => onWorldTap(id, x, y) });

// Title backdrop: the shore at dusk, slowly turning.
const bar = document.querySelector('#loading .bar i');
preloadTextures((p) => {
  bar.style.animation = 'none';
  bar.style.width = `${Math.round(p * 100)}%`;
}).then(() => {
  world.enter('shore', state, { yaw: 200, pitch: 4 });
  world.start(onFrame);
  $('loading').classList.add('done');
  $('beginBtn').disabled = false;
});
$('beginBtn').disabled = true;

if (shared) {
  $('continueBtn').textContent = 'Open shared journey';
  $('continueBtn').classList.remove('hidden');
  $('titleNote').textContent = `Someone shared their journey: ${shared.score}/${MAX_SCORE} points in ${shared.moves} moves.`;
} else if (saved && saved.moves > 0) {
  $('continueBtn').classList.remove('hidden');
  $('beginBtn').textContent = 'New journey';
}

$('beginBtn').onclick = () => startGame(G.newState(), true);
$('continueBtn').onclick = () => startGame(shared || saved, false);

async function startGame(s, fresh) {
  audio.start();
  if (world.isMobile && localStorage.getItem('deepmere.gyro') !== '0') {
    const ok = await world.look.enableGyro();
    $('gyroToggle').checked = ok;
  }
  state = s;
  if (shared) history.replaceState(null, '', location.pathname);
  $('title').classList.add('out');
  setTimeout(() => $('title').classList.add('hidden'), 1300);
  started = true;
  journal.length = 0;
  await world.transition(() => {
    world.enter(state.room, state, {});
    audio.setRoom(state.room);
  });
  $('hud').classList.remove('hidden');
  updateHud();
  if (fresh) {
    narrate(
      [
        { cls: 'room', text: ROOMS[state.room].name },
        { text: 'You came up the mountain road at sunset, the way the old stories said. The stories also said not to.' },
        { text: G.describe(state) },
      ],
      true
    );
    if (!localStorage.getItem('deepmere.coached')) setTimeout(() => $('coach').classList.remove('hidden'), 1800);
  } else {
    narrate([{ cls: 'room', text: ROOMS[state.room].name }, { text: G.describe(state) }], true);
  }
  save();
}

$('coachOk').onclick = () => {
  $('coach').classList.add('hidden');
  localStorage.setItem('deepmere.coached', '1');
};

// ---------------------------------------------------------------------------
// Narrative with typewriter
// ---------------------------------------------------------------------------
let typeTimer = null;
function narrate(parts, replace = true, cmd = null) {
  const el = $('narrText');
  if (replace) el.innerHTML = '';
  else finishTyping();
  if (cmd) parts = [{ cls: 'cmd', text: cmd }, ...parts];
  journal.push(...parts);
  if (journal.length > 400) journal.splice(0, journal.length - 400);
  clearInterval(typeTimer);
  const nodes = parts.map((p) => {
    const n = document.createElement('p');
    if (p.cls) n.className = p.cls;
    n.dataset.full = p.text;
    el.appendChild(n);
    return n;
  });
  let i = 0, c = 0;
  const speed = 2; // characters per tick (tick = 16ms)
  const step = () => {
    for (let k = 0; k < speed; k++) {
      while (i < nodes.length && c >= nodes[i].dataset.full.length) {
        nodes[i].textContent = nodes[i].dataset.full;
        nodes[i].classList.remove('caret');
        i++;
        c = 0;
      }
      if (i >= nodes.length) {
        clearInterval(typeTimer);
        return;
      }
      c++;
      nodes[i].textContent = nodes[i].dataset.full.slice(0, c);
      nodes[i].classList.add('caret');
    }
    $('narrative').scrollTop = 0;
  };
  // short structural lines appear instantly
  nodes.forEach((n) => {
    if (n.className === 'room' || n.className === 'cmd') n.textContent = n.dataset.full;
  });
  typeTimer = setInterval(step, 16);
  $('narrative').scrollTop = 0;
}
function finishTyping() {
  clearInterval(typeTimer);
  document.querySelectorAll('#narrText p').forEach((n) => {
    n.textContent = n.dataset.full;
    n.classList.remove('caret');
  });
}
$('narrative').addEventListener('click', (e) => {
  if (e.target.id === 'logBtn') return;
  finishTyping();
});
$('logBtn').onclick = () => {
  const jt = $('journalText');
  jt.innerHTML = '';
  journal.forEach((p) => {
    const n = document.createElement('p');
    if (p.cls) n.className = p.cls;
    n.textContent = p.text;
    jt.appendChild(n);
  });
  openSheet('journal');
  setTimeout(() => ($('journal').scrollTop = 1e6), 50);
};

function toast(text) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  $('toasts').appendChild(t);
  setTimeout(() => t.remove(), 2700);
}

// ---------------------------------------------------------------------------
// Dial: exits rotate with your facing
// ---------------------------------------------------------------------------
const ARROW = '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
const slotEls = [];
(function buildDial() {
  const ring = $('ring');
  for (let i = 0; i < 72; i++) {
    const t = document.createElement('div');
    t.className = 'tick';
    t.style.transform = `rotate(${i * 5}deg)`;
    if (i % 9 === 0) t.style.height = '10px';
    ring.appendChild(t);
  }
  ['N', 'E', 'S', 'W'].forEach((l, i) => {
    const c = document.createElement('div');
    c.className = 'card' + (i === 0 ? ' n' : '');
    c.textContent = l;
    c.style.transform = `rotate(${i * 90}deg)`;
    ring.appendChild(c);
  });
  const slots = $('slots');
  for (let i = 0; i < 8; i++) {
    const s = document.createElement('button');
    s.className = 'slot';
    s.innerHTML = ARROW + '<span class="lbl"></span>';
    s.dataset.slot = i;
    s.onclick = () => s.dataset.dir && go(s.dataset.dir);
    slots.appendChild(s);
    slotEls.push(s);
  }
  layoutSlots();
  addEventListener('resize', layoutSlots);
})();

function layoutSlots() {
  const d = $('dial').getBoundingClientRect().width || 180;
  const r = d * 0.36;
  slotEls.forEach((s, i) => {
    const a = (i * 45 * Math.PI) / 180;
    s.style.transform = `translate(${Math.sin(a) * r}px, ${-Math.cos(a) * r}px)`;
    s.querySelector('svg').style.transform = `rotate(${i * 45}deg)`;
    const lbl = s.querySelector('.lbl');
    // place label outside the ring
    const lr = d * 0.5 + 8;
    lbl.style.left = '50%';
    lbl.style.top = '50%';
    const dx = Math.sin(a) * (lr - r), dy = -Math.cos(a) * (lr - r);
    const ax = Math.sin(a) > 0.3 ? '0%' : Math.sin(a) < -0.3 ? '-100%' : '-50%';
    const ay = -Math.cos(a) > 0.3 ? '0%' : -Math.cos(a) < -0.3 ? '-100%' : '-50%';
    lbl.style.transform = `translate(calc(${ax} + ${dx}px), calc(${ay} + ${dy}px))`;
  });
}

let dialKey = '';
function updateDial() {
  const yaw = world.look.bearing;
  $('ring').style.transform = `rotate(${-yaw}deg)`;
  if (!started) return;
  const exits = G.exitsOf(state);
  const map = new Array(8).fill(null);
  for (const e of exits) {
    if (e.bearing == null) continue;
    const rel = (((e.bearing - yaw) % 360) + 360) % 360;
    const slot = Math.round(rel / 45) % 8;
    map[slot] = e;
  }
  const key = map.map((e) => (e ? e.dir + e.open + e.label : '-')).join('|') + exits.filter((e) => e.bearing == null).map((e) => e.dir + e.open).join();
  if (key === dialKey) return;
  dialKey = key;
  map.forEach((e, i) => {
    const s = slotEls[i];
    s.classList.toggle('on', !!e && e.open);
    s.classList.toggle('blocked', !!e && !e.open);
    s.dataset.dir = e ? e.dir : '';
    s.querySelector('.lbl').textContent = e ? cap(e.label) : '';
    s.setAttribute('aria-label', e ? `Go ${DIRS[e.dir].name}${e.open ? '' : ' (blocked)'}` : 'No exit');
  });
  for (const [btn, dir] of [[$('upBtn'), 'u'], [$('downBtn'), 'd']]) {
    const e = exits.find((x) => x.dir === dir);
    btn.classList.toggle('off', !e);
    btn.classList.toggle('blocked', !!e && !e.open);
  }
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

$('upBtn').onclick = () => go('u');
$('downBtn').onclick = () => go('d');

// ---------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------
async function go(dir) {
  if (busy) return;
  closeWheel();
  finishTyping();
  const from = state.room;
  const r = G.move(state, dir);
  if (!r.ok) {
    audio.blocked();
    $('dial').classList.remove('shake');
    void $('dial').offsetWidth;
    $('dial').classList.add('shake');
    narrate([{ text: r.text }], true, `Go ${DIRS[dir].name}`);
    updateHud();
    return;
  }
  busy = true;
  const bearing = DIRS[dir].bearing;
  if (bearing != null) world.look.turnTo(bearing, 0);
  else world.look.turnTo(world.look.tYaw, dir === 'u' ? 35 : -35);
  audio.step(4);
  await world.transition(
    () => {
      const def = { yaw: undefined };
      world.enter(state.room, state, def);
      const cur = world.current.def;
      let yaw = bearing;
      if (cur.entry && cur.entry[from] != null) yaw = cur.entry[from];
      if (yaw == null) yaw = cur.yaw ?? 0;
      world.look.set(yaw, cur.pitch ?? 0);
      audio.setRoom(state.room);
    },
    { dolly: 2.2 }
  );
  const parts = [{ cls: 'room', text: ROOMS[state.room].name }, { text: r.text }];
  if (r.first && state.room === 'gatehall') parts.push({ cls: 'hint', text: 'The dial shows the ways out, wherever they lie around you. Look around and they turn with you.' });
  narrate(parts, true);
  dialKey = '';
  updateHud();
  save();
  busy = false;
}

// ---------------------------------------------------------------------------
// Actions & the radial wheel
// ---------------------------------------------------------------------------
let wheelStack = [];
function openWheel(level) {
  if (!started || busy) return;
  finishTyping();
  wheelStack.push(level);
  $('wheel').classList.remove('hidden');
  renderWheel();
  audio.tick();
}
function closeWheel() {
  wheelStack = [];
  $('wheel').classList.add('hidden');
}
function backWheel() {
  wheelStack.pop();
  if (!wheelStack.length) closeWheel();
  else renderWheel();
  audio.tick();
}

function renderWheel() {
  const level = wheelStack[wheelStack.length - 1];
  const items = [];
  let title = '', sub = wheelStack.length > 1 ? 'back' : 'close';
  if (level.type === 'root') {
    title = ROOMS[state.room].name.replace(/^The /, '');
    for (const id of G.roomObjects(state)) items.push({ label: cap(OBJECTS[id].name), cls: OBJECTS[id].item ? 'item' : '', sub: OBJECTS[id].item ? 'here' : '', fn: () => openWheel({ type: 'obj', id }) });
    const inv = G.inventory(state);
    if (inv.length) items.push({ label: 'Bag', sub: `${inv.length} item${inv.length > 1 ? 's' : ''}`, fn: () => openWheel({ type: 'bag' }) });
    items.push({ label: 'Look around', cls: 'verb', fn: () => lookAround() });
    if (G.isDark(state)) title = 'Darkness';
  } else if (level.type === 'bag') {
    title = 'Bag';
    for (const id of G.inventory(state)) items.push({ label: cap(OBJECTS[id].name), cls: 'item', fn: () => openWheel({ type: 'obj', id }) });
    if (!items.length) items.push({ label: 'Empty', cls: 'verb', fn: backWheel });
  } else if (level.type === 'obj') {
    title = cap(OBJECTS[level.id].name);
    for (const a of G.actionsFor(state, level.id)) {
      if (a.verb === 'use') items.push({ label: a.label, cls: 'verb', fn: () => openWheel({ type: 'use', id: level.id, items: a.items }) });
      else items.push({ label: a.label, cls: 'verb', fn: () => act(level.id, a.verb) });
    }
  } else if (level.type === 'use') {
    title = `Use on ${OBJECTS[level.id].name}`;
    for (const it of level.items) items.push({ label: cap(OBJECTS[it].name), cls: 'item', fn: () => act(level.id, 'use', it) });
  }
  $('wheelTitle').textContent = title;
  $('wheelSub').textContent = sub;
  const wrap = $('wheelItems');
  wrap.innerHTML = '';
  const n = items.length;
  const box = $('wheelInner').getBoundingClientRect();
  const R = box.width * (n > 6 ? 0.37 : 0.34);
  items.forEach((it, i) => {
    const a = (i / n) * Math.PI * 2 - (n === 2 ? Math.PI / 2 : 0);
    const b = document.createElement('button');
    b.className = 'petal ' + (it.cls || '');
    b.innerHTML = `${escapeHtml(it.label)}${it.sub ? `<span class="k">${escapeHtml(it.sub)}</span>` : ''}`;
    b.style.left = `calc(50% + ${Math.sin(a) * R}px)`;
    b.style.top = `calc(50% + ${-Math.cos(a) * R}px)`;
    b.style.animationDelay = `${i * 0.025}s`;
    b.dataset.n = i + 1;
    b.onclick = (e) => {
      e.stopPropagation();
      audio.tick();
      it.fn();
    };
    wrap.appendChild(b);
  });
}
const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

$('actBtn').onclick = () => openWheel({ type: 'root' });
$('bagBtn').onclick = () => openWheel({ type: 'bag' });
$('wheelCenter').onclick = backWheel;
$('wheel').addEventListener('click', (e) => {
  if (e.target.id === 'wheel' || e.target.id === 'wheelInner' || e.target.id === 'wheelItems') closeWheel();
});

function lookAround() {
  closeWheel();
  narrate([{ cls: 'room', text: ROOMS[state.room].name }, { text: G.isDark(state) ? 'It is pitch dark.' : G.describe(state) }], true);
}

function act(id, verb, withId) {
  closeWheel();
  const label = verb === 'use' ? `Use ${OBJECTS[withId].name} on ${OBJECTS[id].name}` : `${cap(verbLabel(id, verb))} ${OBJECTS[id].name}`;
  const res = G.perform(state, id, verb, withId, { facing: world.look.bearing });
  narrate([{ text: res.text }], true, label);
  world.sync(state, true);
  handleEvents(res.events);
  updateHud();
  dialKey = '';
  save();
}
function verbLabel(id, verb) {
  if (verb === 'examine') return 'examine';
  if (verb === 'take') return 'take';
  return (OBJECTS[id].verbs?.[verb]?.label || verb).toLowerCase();
}

function handleEvents(events) {
  for (const e of events) {
    switch (e.type) {
      case 'score':
        toast(`+${e.pts}  ·  ${state.score} of ${MAX_SCORE}`);
        audio.score();
        break;
      case 'take':
        audio.tick();
        break;
      case 'lantern':
        audio.match();
        world.sync(state, true);
        break;
      case 'hatch':
        audio.creak(1.6);
        break;
      case 'drawer':
        audio.noiseHit({ dur: 0.25, vol: 0.15, freq: 300 });
        break;
      case 'moth':
        audio.chime();
        break;
      case 'drain':
        audio.creak(3);
        audio.whoosh(5, 400);
        break;
      case 'gate':
        setTimeout(() => audio.creak(5), 600);
        break;
      case 'basin':
        audio.chime();
        break;
      case 'bell':
        audio.bell();
        world.current.def.ringBell?.();
        break;
      case 'eft':
        setTimeout(() => audio.whoosh(3, 200), 400);
        break;
      case 'align':
        audio.clunk();
        setTimeout(() => audio.creak(2.5), 500);
        break;
      case 'chest':
        audio.creak(1.2);
        break;
      case 'clunk':
        audio.clunk();
        break;
      case 'win':
        onWin();
        break;
    }
  }
}

function onWin() {
  audio.win();
  $('hud').classList.add('won');
  const best = JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
  if (!best || state.moves < best.moves) localStorage.setItem(BEST_KEY, JSON.stringify({ moves: state.moves, score: state.score, at: Date.now() }));
  setTimeout(() => {
    world.look.turnTo(0, 28);
    narrate(
      [
        { cls: 'room', text: 'The Great Lamp burns' },
        { text: `You relit Deepmere in ${state.moves} moves, scoring ${state.score} of ${MAX_SCORE}. Rank: ${G.rank(state.score)}.` },
        { cls: 'hint', text: 'Open the menu to share your journey.' },
      ],
      false
    );
  }, 6500);
}

// Tapping things in the 3D world
function onWorldTap(id, x, y) {
  if (!started || busy || !$('wheel').classList.contains('hidden')) return;
  if (!id) return;
  const here = G.roomObjects(state);
  if (!here.includes(id)) id = world.current.def.alias?.[id];
  if (!id || !here.includes(id)) return;
  const lbl = $('tapLabel');
  lbl.textContent = cap(OBJECTS[id].name);
  lbl.style.left = x + 'px';
  lbl.style.top = y + 'px';
  lbl.classList.remove('hidden');
  clearTimeout(lbl._t);
  lbl._t = setTimeout(() => lbl.classList.add('hidden'), 900);
  openWheel({ type: 'obj', id });
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
function updateHud() {
  $('roomTitle').textContent = ROOMS[state.room].name;
  $('score').textContent = state.score;
  $('moves').textContent = state.moves;
  const n = G.inventory(state).length;
  $('bagCount').textContent = n;
  $('bagCount').dataset.n = n;
  $('actBtn').classList.toggle('pulse', state.moves < 3);
}

let lastHint = 0;
$('hintBtn').onclick = () => {
  if (!started) return;
  closeWheel();
  narrate([{ cls: 'hint', text: G.hint(state) }], true, 'Hint');
  lastHint = Date.now();
  void lastHint;
};

function onFrame() {
  updateDial();
}

// ---------------------------------------------------------------------------
// Menu & sheets
// ---------------------------------------------------------------------------
function openSheet(id) {
  document.querySelectorAll('.sheet').forEach((s) => s.classList.add('hidden'));
  $(id).classList.remove('hidden');
}
document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => b.closest('.sheet').classList.add('hidden')));

$('menuBtn').onclick = () => {
  $('rankLine').innerHTML = `Rank: <b>${G.rank(state.score)}</b> · ${state.score}/${MAX_SCORE}`;
  const best = JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
  $('bestLine').textContent = best ? `Your best: relit the Lamp in ${best.moves} moves.` : '';
  $('soundToggle').checked = !audio.muted;
  $('gyroToggle').checked = world.look.gyro;
  document.querySelectorAll('#qualitySeg button').forEach((b) => b.classList.toggle('on', +b.dataset.q === world.quality));
  openSheet('menu');
};
$('soundToggle').onchange = (e) => {
  audio.start();
  audio.setMuted(!e.target.checked);
};
$('gyroToggle').onchange = async (e) => {
  if (e.target.checked) {
    const ok = await world.look.enableGyro();
    e.target.checked = ok;
    if (!ok) toast('Device motion is not available here');
    localStorage.setItem('deepmere.gyro', ok ? '1' : '0');
  } else {
    world.look.disableGyro();
    localStorage.setItem('deepmere.gyro', '0');
  }
};
document.querySelectorAll('#qualitySeg button').forEach(
  (b) =>
    (b.onclick = () => {
      world._lockedQuality = true;
      world.setQuality(+b.dataset.q);
      world.enter(state.room, state, { yaw: world.look.yaw, pitch: world.look.pitch });
      document.querySelectorAll('#qualitySeg button').forEach((x) => x.classList.toggle('on', x === b));
    })
);
$('helpBtn').onclick = () => openSheet('help');
$('restartBtn').onclick = async () => {
  $('menu').classList.add('hidden');
  $('hud').classList.remove('won');
  localStorage.removeItem(SAVE_KEY);
  await startGame(G.newState(), true);
};
$('shareBtn').onclick = async () => {
  const url = `${location.origin}${location.pathname}#j=${G.encodeState(state)}`;
  const text = state.flags.won
    ? `I relit the Great Lamp of Deepmere in ${state.moves} moves. Rank: ${G.rank(state.score)}. Can you do it in fewer?`
    : `I'm ${state.score}/${MAX_SCORE} into Deepmere, a 3D adventure beneath a mountain lake. Pick up where I left off:`;
  try {
    if (navigator.share) await navigator.share({ title: 'Deepmere', text, url });
    else {
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast('Link copied');
    }
  } catch {
    /* cancelled */
  }
};

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------
addEventListener('keydown', (e) => {
  if (!started) {
    if (e.key === 'Enter') $('beginBtn').click();
    return;
  }
  const wheelOpen = !$('wheel').classList.contains('hidden');
  if (e.key === 'Escape') {
    if (wheelOpen) backWheel();
    else document.querySelectorAll('.sheet').forEach((s) => s.classList.add('hidden'));
    return;
  }
  if (wheelOpen) {
    const n = parseInt(e.key, 10);
    if (n >= 1) document.querySelector(`.petal[data-n="${n}"]`)?.click();
    return;
  }
  const k = e.key.toLowerCase();
  const slotFor = { arrowup: 0, w: 0, arrowright: 2, d: 2, arrowdown: 4, s: 4, arrowleft: 6, a: 6 }[k];
  if (slotFor !== undefined) {
    e.preventDefault();
    const dir = slotEls[slotFor].dataset.dir;
    if (dir) go(dir);
    else {
      audio.blocked();
      world.look.turnBy([0, 90, 180, -90][slotFor / 2]);
    }
    return;
  }
  if (k === 'q') world.look.turnBy(-45);
  else if (k === 'e') world.look.turnBy(45);
  else if (k === 'r' || k === 'pageup') go('u');
  else if (k === 'f' || k === 'pagedown') go('d');
  else if (k === ' ' || k === 'enter') {
    e.preventDefault();
    openWheel({ type: 'root' });
  } else if (k === 'b' || k === 'i') openWheel({ type: 'bag' });
  else if (k === 'h') $('hintBtn').click();
});

// Idle turn on the title screen
setInterval(() => {
  if (!started) world.look.turnBy(0.06);
}, 16);

// Debug hook for automated checks
window.__deepmere = { world, get state() { return state; }, G };
