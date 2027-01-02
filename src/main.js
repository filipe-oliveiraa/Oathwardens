import { World, PLAYER_COLORS } from './render/world.js';
import { Audio } from './audio.js';
import { UI, h, fillCodex } from './ui/ui.js';
import { HostSession, GuestSession } from './session.js';
import { HostLink, GuestLink, cleanCode, cleanName, netError } from './net.js';
import { Sim } from './sim/sim.js';
import { HEROES, HERO_KEYS, DIFFICULTY, TICK, PROTOCOL, WAVES } from './sim/data.js';

const $ = (id) => document.getElementById(id);
const DEF = { name: '', sound: 0.7, music: 0.4, mute: false, shake: 1, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, quality: 'high', hero: 'witch' };
let set = { ...DEF }; try { set = { ...DEF, ...JSON.parse(localStorage.getItem('oathwardens') || '{}') }; } catch {}
const save = () => { try { localStorage.setItem('oathwardens', JSON.stringify(set)); } catch {} };
const quality = new URLSearchParams(location.search).get('q'); if (quality) set.quality = quality;

let world;
try { world = new World($('view'), set); } catch (e) { $('title').hidden = true; $('nogl').hidden = false; if (document.createElement('canvas').getContext('webgl2')) { $('nogl').querySelector('h2').textContent = 'The game could not start'; $('nogl').querySelector('p').textContent = `Reload the page. If it happens again, send this to the developer: ${e.message}`; } throw e; }
const audio = new Audio(set), pics = world.portraits(), ui = new UI(world, audio, set, pics);
fillCodex(pics);

let session = null, link = null, lobby = null, role = 'solo', demo = null, lastCode = '';
const show = (id) => { for (const k of ['title', 'lobby', 'join', 'game']) $(k).hidden = k !== id; };
const applySettings = () => { world.fx.shakeScale = set.calm ? 0 : set.shake; audio.volume(); world.resize(); save(); };

// ------------------------------------------------------------ saved battle
// The host keeps the start of the current wave, so a crash or a closed tab costs one wave at most.
const SAVE = 'oathwardens-battle';
const saveBattle = (text) => { try { const w = JSON.parse(text).wave; if (w > 0) localStorage.setItem(SAVE, JSON.stringify({ v: PROTOCOL, w, text })); } catch {} };
const dropSave = () => { try { localStorage.removeItem(SAVE); } catch {} };
function readSave() { try { const q = JSON.parse(localStorage.getItem(SAVE)); if (!q || q.v !== PROTOCOL || !(q.w < WAVES.length)) return null; const sim = Sim.restore(q.text); return sim && (sim.s.retries !== 0 || sim.s.continues > 0) && { sim, wave: q.w + 1 }; } catch { return null; } }
function offerSave() { const q = readSave(), b = $('resumeBtn'); b.hidden = !q; $('host').classList.toggle('main', !q); if (q) b.textContent = `Continue at wave ${q.wave}${q.sim.s.coop ? ` with ${q.sim.s.players[1].name}` : ''}`; }
const trouble = (ok) => ui.toast(ok ? 'Something went wrong. The wave starts again.' : 'The battle cannot continue. Reload the page to go on from the last wave.');

// ------------------------------------------------------------ the battle behind the menu
function startDemo() {
  world.reset();
  const sim = new Sim({ players: [{ name: '', hero: 'witch' }, { name: '', hero: 'storm' }], difficulty: 'story', seed: 5 }), s = sim.s;
  s.players.forEach((p) => (p.gold = 1e6)); s.wave = 5; s.auto = true;
  for (const [k, x, z, a, b] of [['arrow', -13, 1.5, 0, 3], ['pyre', -7.5, 1, 3, 1], ['cauldron', -2.3, -4.2, 1, 2], ['storm', 3.3, 1.5, 3, 0], ['golem', 2.5, 4.6, 1, 2], ['tide', 7.5, 5, 0, 2], ['arrow', 7.6, 1.5, 3, 0], ['pyre', 14, -4.6, 0, 2], ['storm', -8, -1.4, 1, 2]]) {
    if (sim.cmd(0, { c: 'build', k, x, z })) { const t = s.towers[s.towers.length - 1]; for (let i = 0; i < a && i < 1; i++) sim.cmd(0, { c: 'up', id: t.id, p: 0 }); for (let i = 0; i < b; i++) sim.cmd(0, { c: 'up', id: t.id, p: 1 }); for (let i = 1; i < a; i++) sim.cmd(0, { c: 'up', id: t.id, p: 0 }); }
  }
  s.players[0].x = s.players[0].tx = -2; s.players[0].z = s.players[0].tz = 2.4; s.players[1].x = s.players[1].tx = 7.6; s.players[1].z = s.players[1].tz = 3.2;
  sim.startWave(); demo = { sim, acc: 0 }; sim.drain();
}
const mute = { play() {} }, quiet = { float() {}, coin() {} };
function demoStep(dt) {
  demo.acc += dt; if (demo.acc < TICK) return; const n = Math.min(4, Math.floor(demo.acc / TICK)); demo.acc -= n * TICK; for (let i = 0; i < n; i++) demo.sim.step();
  const s = demo.sim.s; if (s.phase === 'won' || s.phase === 'lost' || s.wave > 9) return startDemo();
  if (Math.random() < 0.02) for (const i of [0, 1]) { const e = s.enemies.find((q) => Math.hypot(q.x - s.players[i].x, q.z - s.players[i].z) < 7); if (e) demo.sim.cmd(i, { c: 'cast', s: s.players[i].cd[1] <= 0 ? 1 : 0, x: e.x, z: e.z }); }
  world.apply(demo.sim.snapshot(), n * TICK); for (const e of demo.sim.drain()) world.event(e, mute, quiet);
}

// ------------------------------------------------------------ battle
function onFrame(s, ev, meta, gap) {
  world.apply(s, gap); ui.apply(s, meta);
  for (const e of ev) { try { ui.event(e); world.event(e, audio, ui); } catch (x) { console.error(x); } if ((e[0] === 'won' || (e[0] === 'lost' && s.rt === 0)) && role !== 'guest') dropSave(); }
}
function begin(make) { demo = null; world.reset(); if (session) session.end(); session = make(); ui.start(session); $('status').hidden = true; show('game'); }
function startHost() {
  const players = lobby.players.map((p) => ({ name: p.name, hero: p.hero }));
  if (link) link.send({ t: 'go' });
  dropSave();
  begin(() => new HostSession({ players, difficulty: lobby.difficulty, link, onFrame, onSave: saveBattle, onTrouble: trouble }));
}
function quit() { if (session) session.end(); session = null; if (link) link.close(); link = null; ui.stop(); audio.battle = false; $('status').hidden = true; startDemo(); show('title'); offerSave(); }
function status(text, ...btns) { $('statusText').textContent = text; $('statusBtns').replaceChildren(...btns.map(([t, f]) => h('button', { class: 'btn', onclick: f }, t))); $('status').hidden = false; }

// ------------------------------------------------------------ lobby
function drawLobby() {
  const me = role === 'guest' ? 1 : 0, solo = role === 'solo'; $('codeBox').hidden = role !== 'host'; $('lobbyTitle').textContent = solo ? 'Choose your hero' : role === 'host' ? 'Your war room' : `${lobby.players[0].name}'s war room`;
  $('seats').hidden = solo;
  $('seats').replaceChildren(...[0, 1].map((i) => { const p = lobby.players[i], e = h('div', { class: 'seat' + (p ? '' : ' empty') }, p ? h('img', { src: pics.hero[p.hero], alt: '' }) : null, h('div', {}, h('b', {}, p ? p.name : 'Waiting for your ally'), h('span', {}, p ? `${HEROES[p.hero].name}${i === 1 || me === 1 ? (p.ready || i === 0 ? '' : ', choosing') : ''}${i === 1 && p.ready ? ', ready' : ''}` : 'Send them the code'))); e.style.setProperty('--pc', PLAYER_COLORS[i]); return e; }));
  $('heroes').replaceChildren(...HERO_KEYS.map((k) => { const H = HEROES[k], taken = !solo && lobby.players[1 - me] && lobby.players[1 - me].hero === k, b = h('button', { class: 'hero' + (lobby.players[me].hero === k ? ' on' : ''), id: 'hero-' + k, disabled: taken, onclick: () => pickHero(k) }, h('img', { src: pics.hero[k], alt: '' }), h('b', {}, H.name), h('p', {}, taken ? `${lobby.players[1 - me].name} chose this hero.` : H.text), h('small', {}, H.skills.map((s) => s.name).join(', '))); b.setAttribute('aria-pressed', lobby.players[me].hero === k); b.style.setProperty('--hc', H.color); return b; }));
  $('diffs').replaceChildren(...Object.entries(DIFFICULTY).map(([k, D]) => { const b = h('button', { class: 'diff' + (lobby.difficulty === k ? ' on' : ''), id: 'diff-' + k, disabled: role === 'guest', onclick: () => { lobby.difficulty = k; syncLobby(); } }, h('b', {}, D.name), h('span', {}, D.text)); b.setAttribute('aria-pressed', lobby.difficulty === k); return b; }));
  const go = $('go'); if (role === 'guest') { go.textContent = lobby.players[1].ready ? 'Ready. Waiting for the host' : 'I am ready'; go.disabled = false; } else { const wait = role === 'host' && !(lobby.players[1] && lobby.players[1].ready); go.textContent = solo ? 'Begin' : wait ? (lobby.players[1] ? `Waiting for ${lobby.players[1].name}` : 'Waiting for your ally') : 'Begin together'; go.disabled = wait; }
}
const syncLobby = () => { drawLobby(); if (role === 'host' && link) link.send({ t: 'lobby', lobby }); };
function pickHero(k) { set.hero = k; save(); audio.play('click'); if (role === 'guest') link.send({ t: 'hero', k }); else { lobby.players[0].hero = k; syncLobby(); } }
function openLobby(r) { role = r; lobby = { players: [{ name: set.name, hero: set.hero, ready: true }], difficulty: lobby ? lobby.difficulty : 'classic' }; show('lobby'); }

function continueBattle() {
  const q = readSave(); if (!q || !q.sim.useContinue()) return offerSave(); const s = q.sim.s;
  role = s.coop ? 'host' : 'solo'; lobby = { players: s.players.map((p) => ({ name: p.name, hero: p.hero, ready: true })), difficulty: s.difficulty };
  if (s.coop) host(true);
  begin(() => new HostSession({ sim: q.sim, link, onFrame, onSave: saveBattle, onTrouble: trouble }));
  if (s.coop) session.setAway(true);
}
function host(again) {
  if (again !== true) openLobby('host'); $('code').textContent = '·····'; $('codeNote').textContent = 'Opening a room'; drawLobby();
  link = new HostLink();
  link.on = {
    code: (c) => { lastCode = c; if (session && session.away) status(`Send ${session.sim.s.players[1].name} the code ${c}. The battle waits for them.`, ['Play on alone', () => { session.setAway(true, true); $('status').hidden = true; }], ['Leave', quit]); $('code').textContent = c; $('codeNote').textContent = /^http/.test(location.protocol) ? 'Send this code, or copy a link that fills it in.' : 'Your ally opens the same game file and types this code.'; $('copy').textContent = /^http/.test(location.protocol) ? 'Copy link' : 'Copy code'; },
    fail: (e) => { $('codeNote').textContent = netError(e); if (session && session.away) status(netError(e), ['Play on alone', () => { session.setAway(true, true); $('status').hidden = true; }], ['Leave', quit]); },
    joined: ({ name }) => {
      audio.play('bond');
      if (session) { session.sim.s.players[1].name = name; if (lobby.players[1]) lobby.players[1].name = name; session.setAway(false); $('status').hidden = true; link.send({ t: 'go' }); ui.toast(`${name} is back.`); return; }
      const free = HERO_KEYS.find((k) => k !== lobby.players[0].hero); lobby.players[1] = { name, hero: free, ready: false }; syncLobby();
    },
    msg: (m) => {
      if (m.t === 'cmd' && session) session.remote(m.c);
      else if (m.t === 'again' && session && ['won', 'lost'].includes(session.sim.s.phase)) $('again').click();
      else if (!session && lobby.players[1]) { const p = lobby.players[1]; if (m.t === 'hero' && HERO_KEYS.includes(m.k) && m.k !== lobby.players[0].hero) { p.hero = m.k; p.ready = false; syncLobby(); } if (m.t === 'ready') { p.ready = !p.ready; syncLobby(); } }
    },
    left: () => {
      if (!session) { const n = lobby.players[1] && lobby.players[1].name; lobby.players.length = 1; syncLobby(); if (n) $('codeNote').textContent = `${n} left. The code still works.`; return; }
      const n = session.sim.s.players[1].name; session.setAway(true);
      status(`${n} lost the connection. The battle waits. They can rejoin with the code ${link.code}.`, ['Play on alone', () => { session.setAway(true, true); $('status').hidden = true; }], ['Leave', quit]);
    },
  };
  link.open_();
}
function join(code) {
  lastCode = code; $('joinNote').textContent = 'Looking for the room'; $('joinGo').disabled = true; if (link) link.close(); link = new GuestLink(); let refused = '';
  link.on = {
    open: () => { role = 'guest'; $('joinGo').disabled = false; $('joinNote').textContent = ''; link.send({ t: 'hero', k: set.hero }); },
    fail: (e) => { $('joinGo').disabled = false; $('joinNote').textContent = netError(e); if (session) status(netError(e), ['Try again', () => { status('Reconnecting'); join(lastCode); }], ['Leave', quit]); },
    msg: (m) => {
      if (m.t === 'no') { refused = String(m.why).slice(0, 140); show('join'); $('joinNote').textContent = refused; }
      else if (m.t === 'lobby' && m.lobby && Array.isArray(m.lobby.players)) { role = 'guest'; lobby = m.lobby; if (!session) { show('lobby'); drawLobby(); } }
      else if (m.t === 'back') backToLobby();
      else if (m.t === 'go') begin(() => new GuestSession({ link, onFrame }));
      else if (m.t === 'snap' && session) session.receive(m);
    },
    left: () => { if (refused) return; if (session) status('The connection to the host dropped.', ['Rejoin', () => { status('Reconnecting'); join(lastCode); }], ['Leave', quit]); else { show('join'); $('joinNote').textContent = 'The host closed the room.'; } },
  };
  link.join(code, set.name);
}

// ------------------------------------------------------------ wiring
const named = (f) => () => { audio.unlock(); set.name = cleanName($('name').value); save(); f(); };
$('name').value = set.name; $('version').textContent = `Version ${VERSION}`;
$('resumeBtn').onclick = named(continueBattle); $('solo').onclick = named(() => { openLobby('solo'); drawLobby(); }); $('host').onclick = named(() => host()); $('joinBtn').onclick = named(() => { show('join'); $('joinCode').focus(); });
$('joinForm').onsubmit = (e) => { e.preventDefault(); const c = cleanCode($('joinCode').value); if (c.length < 5) { $('joinNote').textContent = 'The code has five characters.'; return; } join(c); };
for (const b of document.querySelectorAll('.back')) b.onclick = () => { if (link) link.close(); link = null; lobby = null; show('title'); };
$('go').onclick = () => { audio.unlock(); if (role === 'guest') link.send({ t: 'ready' }); else startHost(); };
$('copy').onclick = async () => { const t = /^http/.test(location.protocol) ? location.href.split('#')[0] + '#' + lastCode : lastCode; try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copied'; } catch { $('codeNote').textContent = t; } };
$('resume').onclick = () => session && session.send({ c: 'pause' }); $('leave').onclick = quit; $('retry').onclick = () => session && session.send({ c: 'retry' }); $('endLeave').onclick = quit;
// A new battle goes back to the room, so both can change hero and the host can change difficulty.
function backToLobby() { if (session) session.end(); session = null; ui.stop(); audio.battle = false; $('status').hidden = true; startDemo(); show('lobby'); }
$('again').onclick = () => {
  if (role === 'guest') return link.send({ t: 'again' });
  const ally = role === 'host' && link.open; backToLobby();
  if (role === 'host') { if (ally) { lobby.players[1].ready = false; link.send({ t: 'back' }); } else lobby.players.length = 1; }
  syncLobby();
};
$('codexClose').onclick = () => ui.codex(); $('codexPause').onclick = () => ui.codex(); $('howto').onclick = () => ui.codex(); $('learn').onclick = () => { $('intro').hidden = false; $('introGo').focus(); };
for (const [id, k] of [['vSound', 'sound'], ['vMusic', 'music'], ['vShake', 'shake']]) { $(id).value = set[k]; $(id).oninput = (e) => { set[k] = +e.target.value; applySettings(); }; }
$('vCalm').checked = set.calm; $('vCalm').onchange = (e) => { set.calm = e.target.checked; applySettings(); }; $('vLow').checked = set.quality === 'low'; $('vLow').onchange = (e) => { set.quality = e.target.checked ? 'low' : 'high'; applySettings(); };
addEventListener('beforeunload', (e) => { if (session && role !== 'guest' && session.sim.s.wave > 0 && !['won', 'lost'].includes(session.sim.s.phase)) e.preventDefault(); });

ui.onSettings = () => { $('vMute').checked = !set.mute; audio.volume(); save(); }; $('vMute').checked = !set.mute; $('vMute').onchange = (e) => { set.mute = !e.target.checked; ui.onSettings(); };
world.onLost = (gone) => { if (gone) status('The graphics card restarted. One moment.', ['Reload the page', () => location.reload()]); else $('status').hidden = true; };
applySettings(); startDemo(); show('title'); offerSave();
const invite = cleanCode(location.hash.slice(1)); if (invite.length === 5) { $('joinCode').value = invite; $('invited').hidden = false; $('joinBtn').textContent = 'Join room ' + invite; $('joinBtn').onclick = named(() => { show('join'); join(invite); }); }
let prev = performance.now(), slow = 0;
function loop(now) {
  requestAnimationFrame(loop); // first, so that one bad frame cannot stop the game
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now; if (demo) demoStep(dt);
  world.frame(dt); ui.frame(dt);
  if (set.quality === 'high' && dt > 0.045) { if (++slow === 150 && session) { ui.toast('Running slowly? Turn on Simple graphics in the menu.'); } } else slow = Math.max(0, slow - 0.3);
}
requestAnimationFrame(loop);
// Read-only window for automated tests.
window.__oath = { get snap() { return ui.snap; }, get session() { return session; }, world, get fps() { return 1000 / Math.max(1, performance.now() - prev); } };
