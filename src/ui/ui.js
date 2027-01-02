import { TOWERS, TOWER_KEYS, HEROES, ENEMIES, WAVES, COMBOS, MODES, SELL, ULT_LEVEL, CAST_RANGE, towerCost, upgradeCost, towerStats, canUpgrade, PERKS, TWISTS, PACTS, pactOf, DIFFICULTY, ENEMY_KEYS } from '../sim/data.js';
import { canBuild, PATH_LEN, CELL_POS, BOUNDS } from '../sim/map.js';
import { PLAYER_COLORS } from '../render/world.js';
import { ICON } from './icons.js';

const $ = (id) => document.getElementById(id);
const ELEMENT = { phys: 'Physical', fire: 'Fire', water: 'Water', shock: 'Lightning', poison: 'Poison', frost: 'Frost' };
const MODE_TEXT = { first: 'First in line', last: 'Last in line', strong: 'Strongest', close: 'Closest' };
// Good first building spots: the ones that reach the most road, spread out.
const SPOTS = (() => { const all = [], out = []; for (let x = -BOUNDS.x + 1; x < BOUNDS.x; x += 0.8) for (let z = -7; z < 7; z += 0.8) if (canBuild(x, z, [])) all.push([x, z, CELL_POS.filter((c) => Math.hypot(c[0] - x, c[1] - z) < 5).length]); all.sort((a, b) => b[2] - a[2]); for (const q of all) if (out.length < 8 && out.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > 5)) out.push(q); return out; })();
export const EMOTES = ['♥', 'Nice!', 'Help!', 'Combo?'];
// Build an element. Text always goes through textContent, so a player name can never become markup.
export const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) { if (k === 'class') e.className = props[k]; else if (k === 'icon') e.innerHTML = ICON[props[k]]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), props[k]); else if (k in e && k !== 'style') e[k] = props[k]; else e.setAttribute(k, props[k]); } e.append(...kids.filter((x) => x !== null && x !== undefined)); return e; };

export class UI {
  constructor(world, audio, settings, pics) {
    Object.assign(this, { world, audio, set: settings, pics, mode: null, sel: 0, mouse: { x: 0, z: 0, cx: 0, cy: 0, in: false }, floats: [], tip: 0 });
    this.build(); this.input();
  }
  start(session) { this.s = session; this.me = session.me; this.snap = null; this.sel = 0; this.mode = null; this.tip = 0; this.tipAt = 0; this.wasWave = -1; this.chat = []; $('bubbles').replaceChildren(); document.body.classList.add('playing'); $('panel').hidden = true; this.skills = null; this.choiceKey = null; $('choice').hidden = true; this.struck = this.walked = this.castOnce = this.comboSeen = false; this.alarmed = 0; this.fell = ''; this.marks = []; $('intro').hidden = !!this.set.seen; }
  stop() { this.s = null; this.world.showGhost(null); this.world.showAim(false); this.world.showRange(null); this.world.showReach(null); this.marks = []; document.body.classList.remove('playing'); for (const k of ['panel', 'end', 'pause', 'tip', 'tooltip', 'codex', 'intro']) $(k).hidden = true; }

  build() {
    $('cards').replaceChildren(...TOWER_KEYS.map((k, i) => {
      const T = TOWERS[k];
      const b = h('button', { class: 'card', id: 'card-' + k, onclick: () => this.pickTower(k) }, h('kbd', {}, String(i + 1)), h('img', { src: this.pics.tower[k], alt: '' }), h('span', { class: 'nm' }, T.name.split(' ').pop()), h('span', { class: 'price' }, String(T.cost)));
      b.setAttribute('aria-label', `${T.name}, ${T.cost} gold`);
      this.hover(b, () => [T.name, ELEMENT[T.element], T.text, ...T.paths.map((p) => `${p.name}: ${p.tiers.map((t) => t.name).join(', ')}`)]);
      return b;
    }));
    $('emotes').replaceChildren(...EMOTES.map((e, i) => h('button', { onclick: () => this.send({ c: 'emote', i }), 'aria-label': 'Say ' + e }, e)));
    $('ready').onclick = () => this.send({ c: 'ready' }); $('speed').onclick = () => this.send({ c: 'speed' }); $('auto').onclick = () => this.send({ c: 'auto' });
    $('oath').onclick = () => this.oath();
    this.hover($('oath'), () => { const p = PACTS[this.pactKey()]; return [p.name, 'Joint spell', p.text, this.snap.p.length > 1 ? 'Combos fill the ring. When it is full, both of you press R within two seconds.' : 'Combos fill the ring. When it is full, point at the road and press R.']; });
    this.hover($('portrait'), () => { const me = this.snap.p[this.me]; return [HEROES[me.h].name, `Level ${this.snap.lv}`, ...(me.k.length ? me.k.map((k) => `${PERKS[k].name}: ${PERKS[k].text}`) : ['No perks yet. You choose one after some waves.'])]; });
    $('introGo').onclick = () => { $('intro').hidden = true; this.set.seen = true; this.onSettings?.(); };
    $('gift').onclick = () => this.gift(); $('menuBtn').onclick = () => this.send({ c: 'pause' }); $('codexBtn').onclick = () => this.codex(); $('tip').querySelector('button').onclick = () => { this.tip = 9; $('tip').hidden = true; };
    this.hover($('gift'), () => ['Send 50 gold', '', 'Gives 50 of your gold to your ally. Shortcut: G']); this.hover($('auto'), () => ['Auto start', '', 'Starts each wave as soon as the last one ends.']);
  }
  hover(el, fn) {
    const show = () => { const [a, b, ...rest] = fn(); $('tooltip').replaceChildren(h('b', {}, a), b ? h('i', {}, b) : null, ...rest.map((t) => h('p', {}, t))); $('tooltip').hidden = false; const r = el.getBoundingClientRect(), t = $('tooltip').getBoundingClientRect(); $('tooltip').style.left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)) + 'px'; $('tooltip').style.top = (r.top > t.height + 20 ? r.top - t.height - 10 : r.bottom + 10) + 'px'; };
    el.addEventListener('pointerenter', show); el.addEventListener('focus', () => el.matches(':focus-visible') && show()); const hide = () => ($('tooltip').hidden = true); el.addEventListener('pointerleave', hide); el.addEventListener('blur', hide); el.addEventListener('click', hide);
  }
  send(c) { if (!this.s) return; const ok = this.s.send(c); if (ok === false) this.audio.play('no'); else if (['ready', 'speed', 'auto', 'mode'].includes(c.c)) this.audio.play('click'); return ok; }
  gift() { if (this.snap && this.snap.p.length > 1) this.send({ c: 'gift', n: 50 }); }
  cost(k) { return towerCost(k, this.snap.t.filter((t) => t[2] === this.me && TOWER_KEYS[t[1]] === k).length, this.snap.df); }
  pickTower(k) { if (!this.snap) return; if (this.mode && this.mode.k === k) return this.cancel(); if (this.snap.p[this.me].g < this.cost(k)) { this.audio.play('no'); this.toast(`${TOWERS[k].name} costs ${this.cost(k)} gold.`); return; } this.select(0); this.mode = { type: 'build', k }; this.audio.play('click'); }
  aim(n) {
    const p = this.snap && this.snap.p[this.me]; if (!p) return;
    if (n === 2 && this.snap.lv < ULT_LEVEL) { this.toast(`Unlocks at hero level ${ULT_LEVEL}.`); return this.audio.play('no'); }
    if (p.c[n] > 0) return this.audio.play('no');
    if (this.mode && this.mode.type === 'aim' && this.mode.n === n) return this.fire(n);
    this.mode = { type: 'aim', n };
  }
  fire(n) { this.send({ c: 'cast', s: n, x: this.mouse.x, z: this.mouse.z }); this.mode = null; }
  cancel() { this.mode = null; }
  pactKey() { return this.snap.p.length > 1 ? pactOf(this.snap.p.map((p) => p.h)) : 'solo'; }
  oath() { const s = this.snap; if (!s) return; if (s.oa < 100) { this.audio.play('no'); return this.toast('The oath is not full yet. Combos fill it.'); } if (s.ph !== 'wave') return this.toast('Save it for a wave.'); this.send({ c: 'oath', x: this.mouse.x, z: this.mouse.z }); }
  // Perks and twists. They wait for an answer, and the map stays usable behind them.
  choice(s) {
    const me = s.p[this.me], ally = s.p[1 - this.me], box = $('choice'), perk = me.of, om = s.om, key = perk ? 'p' + perk : om ? 'o' + om.opts + om.votes : ally && ally.of ? 'w' : ''; if (key === this.choiceKey) return; this.choiceKey = key; box.hidden = !key || s.ph === 'won' || s.ph === 'lost'; if (!key) return;
    const head = (a, b) => { box.children[0].textContent = a; box.children[1].textContent = b; }, body = box.children[2];
    if (perk) { head('Choose a perk', 'It lasts for the whole battle.'); body.replaceChildren(...perk.map((k) => h('button', { class: 'pick', id: 'perk-' + k, onclick: () => this.send({ c: 'perk', k }) }, h('b', {}, PERKS[k].name), h('p', {}, PERKS[k].text), h('small', {}, PERKS[k].hero ? HEROES[PERKS[k].hero].name : 'Any hero')))); }
    else if (om) { const split = ally && om.votes[0] >= 0 && om.votes[1] >= 0; head('The next wave brings', split ? 'You do not agree yet. Talk it over.' : ally ? 'Choose together. The harder one pays more.' : 'The harder one pays more.');
      body.replaceChildren(...om.opts.map((k, i) => { const T = TWISTS[k], pay = Math.floor((T.gold * (ally ? 1.25 : 1)) / s.p.length); return h('button', { class: 'pick' + (T.hard ? ' hard' : '') + (om.votes[this.me] === i ? ' mine' : ''), id: 'omen' + i, onclick: () => this.send({ c: 'omen', i }) }, h('b', {}, T.name), h('p', {}, T.text), h('small', {}, pay ? `${pay} gold${ally ? ' each' : ''}` : 'Catch it for the reward'), h('span', { class: 'votes' }, ...s.p.map((p, q) => { if (om.votes[q] !== i || !ally) return null; const v = h('i', {}, p.n); v.style.setProperty('--pc', PLAYER_COLORS[q]); return v; }).filter(Boolean))); })); }
    else { head(`${ally.n} is choosing a perk`, ''); body.replaceChildren(); }
  }
  select(id) { this.sel = id; this.panelKey = ''; if (!id) $('panel').hidden = true; }
  toast(t) { const e = h('div', { class: 'toast' }, t); $('toasts').replaceChildren(e); clearTimeout(this.tt); this.tt = setTimeout(() => e.remove(), 2200); }

  input() {
    const cv = this.world.canvas, at = (e) => { Object.assign(this.mouse, this.world.pick(e.clientX, e.clientY), { cx: e.clientX, cy: e.clientY, in: true }); };
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointermove', (e) => { at(e); if (this.drag && e.buttons & 2) { const n = performance.now(); if (n - this.drag > 110) { this.drag = n; this.send({ c: 'move', x: this.mouse.x, z: this.mouse.z }); } } });
    cv.addEventListener('pointerleave', () => (this.mouse.in = false));
    cv.addEventListener('pointerdown', (e) => {
      if (!this.s || !this.snap) return; at(e); const m = this.mouse; if (document.activeElement) document.activeElement.blur();
      if (e.button === 1 || (e.button === 0 && e.altKey)) { e.preventDefault(); return this.send({ c: 'ping', x: m.x, z: m.z }); }
      if (e.button === 2) { if (this.mode) return this.cancel(); this.drag = performance.now(); this.walked = true; this.reachT = 1.6; this.world.fx.ring(m.x, m.z, 0.8, PLAYER_COLORS[this.me], 0.35); return this.send({ c: 'move', x: m.x, z: m.z }); }
      if (e.button !== 0) return;
      if (this.mode && this.mode.type === 'build') { const k = this.mode.k; if (!this.okHere(m.x, m.z)) { this.audio.play('no'); return this.toast('You cannot build there.'); } if (this.send({ c: 'build', k, x: m.x, z: m.z }) !== false && !e.shiftKey) this.mode = null; return; }
      if (this.mode && this.mode.type === 'aim') return this.fire(this.mode.n);
      const t = this.world.towerAt(m.x, m.z); this.select(t ? t.id : 0); if (t) this.audio.play('click');
    });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); at(e); this.world.wheel(e.deltaY, this.mouse.x, this.mouse.z); }, { passive: false });
    addEventListener('keydown', (e) => {
      if (!this.s || !this.snap || e.repeat || e.ctrlKey || e.metaKey || /^(INPUT|SELECT)$/.test(document.activeElement.tagName)) return;
      const k = e.key.toLowerCase();
      if (!$('intro').hidden) { if (k === 'escape') $('introGo').click(); return; }
      if (k === 'escape') { if (!$('codex').hidden) return this.codex(); if (this.mode) return this.cancel(); if (this.sel) return this.select(0); return this.send({ c: 'pause' }); }
      if (!$('pause').hidden || !$('end').hidden || !$('codex').hidden) { if (k === 'tab') return; if (k === 'c' && !$('codex').hidden) this.codex(); return; }
      if (k >= '1' && k <= '6') return this.pickTower(TOWER_KEYS[k - 1]);
      const i = 'qwe'.indexOf(k); if (i >= 0) return this.aim(i);
      if (k === ' ') { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); if (this.snap.ph === 'build') { if (this.snap.p[this.me].of || this.snap.om) this.toast('Make your choice first.'); this.send({ c: 'ready' }); } else this.send({ c: 'speed' }); }
      else if (k === 'r') this.oath(); else if (k === 'g') this.gift(); else if (k === 'c') this.codex(); else if (k === 'f') this.send({ c: 'ping', x: this.mouse.x, z: this.mouse.z });
      else if (k === 'm') { this.set.mute = !this.set.mute; this.onSettings?.(); this.toast(this.set.mute ? 'Music off' : 'Music on'); }
      else if (k === 'h') this.send({ c: 'emote', i: 0 }); else if (k === 'z' || k === 'x') this.upgrade(k === 'z' ? 0 : 1);
    });
  }
  okHere(x, z) { return canBuild(x, z, this.snap.t.map((t) => ({ x: t[3], z: t[4] }))); }
  upgrade(p) { const t = this.tower(); if (t) this.send({ c: 'up', id: t[0], p }); }
  tower() { return this.snap && this.snap.t.find((t) => t[0] === this.sel); }

  // ---------------------------------------------------------- per snapshot
  apply(s, meta) {
    const first = !this.snap; this.snap = s; this.meta = meta; const me = s.p[this.me], ally = s.p[1 - this.me], T = (id, v) => { const e = $(id); v = String(v); if (e.textContent !== v) e.textContent = v; };
    T('lives', s.l); $('lifebar').style.transform = `scaleX(${s.l / s.ml})`; T('wave', `Wave ${s.ph === 'build' ? s.w + 1 : s.w}`); T('waveOf', `of ${WAVES.length}`);
    T('gold', me.g); $('ally').hidden = !ally; $('gift').hidden = !ally; if (ally) { T('allyName', ally.n); T('allyGold', ally.g); $('ally').style.setProperty('--pc', PLAYER_COLORS[1 - this.me]); }
    $('emotes').hidden = !ally; $('bar').style.setProperty('--pc', PLAYER_COLORS[this.me]);
    const wkey = s.ph + s.w; if (wkey !== this.wkey || first) { this.wkey = wkey; this.preview(s); }
    for (const k of TOWER_KEYS) { const c = this.cost(k), b = $('card-' + k); b.classList.toggle('poor', me.g < c); b.classList.toggle('on', !!(this.mode && this.mode.k === k)); const q = b.querySelector('.price'); if (q.textContent !== String(c)) q.textContent = c; }
    if (!this.skills) { this.skills = HEROES[me.h].skills.map((k, i) => { const b = h('button', { class: 'skill', onclick: () => this.aim(i) }, h('span', { class: 'ic', icon: me.h + i }), h('kbd', {}, 'QWE'[i]), h('span', { class: 'cool' }), h('span', { class: 'sec' })); b.setAttribute('aria-label', k.name); b.style.setProperty('--hc', HEROES[me.h].color); this.hover(b, () => [k.name, `${k.cd} s cooldown`, k.text, i === 2 && this.snap.lv < ULT_LEVEL ? `Unlocks at hero level ${ULT_LEVEL}.` : 'Press the key, then click. Press twice to cast at the cursor.']); return b; }); $('skills').replaceChildren(...this.skills); $('face').src = this.pics.face[me.h]; }
    T('level', `Level ${s.lv}`);
    this.skills.forEach((b, i) => { const cd = HEROES[me.h].skills[i].cd, lock = i === 2 && s.lv < ULT_LEVEL; b.querySelector('.cool').style.transform = `scaleY(${lock ? 1 : me.c[i] / cd})`; const q = b.querySelector('.sec'), v = lock ? 'Lv ' + ULT_LEVEL : me.c[i] > 0 ? String(Math.ceil(me.c[i])) : ''; if (q.textContent !== v) q.textContent = v; b.classList.toggle('on', !!(this.mode && this.mode.type === 'aim' && this.mode.n === i)); b.classList.toggle('up', !lock && me.c[i] <= 0); });
    const rd = $('ready'); rd.disabled = s.ph !== 'build' || !!me.of || !!s.om; rd.classList.toggle('wait', !!me.r);
    T('readyText', s.ph !== 'build' ? 'Wave in progress' : me.of || s.om ? 'Choose first' : me.r ? `Waiting for ${ally ? ally.n : ''}` : ally && ally.r ? `${ally.n} is ready!` : s.w ? 'Next wave' : 'Start wave 1');
    T('speed', `${meta.sp || 1}x`); $('auto').setAttribute('aria-pressed', s.au ? 'true' : 'false');
    this.panel(s); this.coach(s); this.alarm(s); this.choice(s);
    const ob = $('oath'), call = s.p.some((p, i) => p.v && i !== this.me), mine = !!me.v; ob.style.setProperty('--f', s.oa); ob.classList.toggle('full', s.oa >= 100 && !call); ob.classList.toggle('call', call && !mine); T('oathText', call && !mine ? 'NOW' : mine ? '...' : s.oa >= 100 ? 'Oath' : s.oa + '%');
    $('twist').hidden = !s.tw; if (s.tw) T('twist', TWISTS[s.tw].name);
    const pz = meta.pz && s.ph !== 'won' && s.ph !== 'lost'; if ($('pause').hidden === !!pz) { $('pause').hidden = !pz; if (pz) { $('pauseWho').textContent = ally ? `Paused by ${meta.pz}` : 'Paused'; $('resume').focus(); } }
    const over = s.ph === 'won' || s.ph === 'lost'; if (over && $('end').hidden && !this.ending) { this.ending = setTimeout(() => this.end(), s.ph === 'won' ? 2600 : 1200); } if (!over) { clearTimeout(this.ending); this.ending = null; $('end').hidden = true; }
  }
  preview(s) {
    const n = s.ph === 'build' ? s.w : s.w; const w = WAVES[s.ph === 'wave' ? s.w : n]; $('nextLabel').textContent = w ? (s.ph === 'wave' ? 'After this' : 'Coming next') : 'Final wave';
    $('next').replaceChildren(...(w || []).map(([k, c]) => { const b = h('button', { class: 'foe' + (ENEMIES[k].boss ? ' boss' : '') }, h('img', { src: this.pics.enemy[k], alt: ENEMIES[k].name }), h('span', {}, ENEMIES[k].boss ? 'Boss' : '×' + c)); this.hover(b, () => { const E = ENEMIES[k]; return [E.name, [E.pa ? 'Physical armour' : '', E.ma ? 'Magic armour' : '', E.fly ? 'Flying' : ''].filter(Boolean).join(', '), E.text]; }); return b; }));
  }
  panel(s) {
    const t = this.tower(); if (!t) { if (this.sel) this.select(0); return; }
    const k = TOWER_KEYS[t[1]], up = [t[5], t[6]], mine = t[2] === this.me, gold = s.p[this.me].g, st = towerStats(k, ...up), D = TOWERS[k];
    const key = [t[0], up, t[7], t[8], mine, ...[0, 1].map((p) => canUpgrade({ up }, p) && gold >= upgradeCost(k, p, up[p], s.df))].join();
    if (key !== this.panelKey) {
      this.panelKey = key;
      const P = D.paths.map((path, p) => {
        const nx = path.tiers[up[p]], can = canUpgrade({ up }, p), pips = h('span', { class: 'pips p' + p }, ...[0, 1, 2].map((i) => h('i', { class: i < up[p] ? 'on' : '' })));
        const top = h('div', { class: 'ph' }, h('b', {}, path.name), pips);
        if (!nx) return h('div', { class: 'path done' }, top, h('p', {}, 'Mastered: ' + path.tiers[2].text));
        if (!can) return h('div', { class: 'path done' }, top, h('p', {}, 'Locked. This tower follows the other path.'));
        if (!mine) return h('div', { class: 'path done' }, top, h('p', {}, `Next: ${nx.name}`));
        return h('button', { class: 'path', id: 'up' + p, disabled: gold < upgradeCost(k, p, up[p], s.df), onclick: () => this.upgrade(p) }, top, h('strong', {}, nx.name), h('p', {}, nx.text), h('span', { class: 'cost' }, `${upgradeCost(k, p, up[p], s.df)} gold`), h('kbd', {}, p ? 'X' : 'Z'));
      });
      $('panel').replaceChildren(h('div', { class: 'hd' }, h('img', { src: this.pics.tower[k], alt: '' }), h('div', {}, h('h2', {}, D.name), h('p', { id: 'pstats' })), h('button', { class: 'x', icon: 'close', 'aria-label': 'Close', onclick: () => this.select(0) })), ...P,
        mine ? h('div', { class: 'row' }, h('button', { id: 'mode', onclick: () => this.send({ c: 'mode', id: t[0] }) }, 'Aim: ' + MODE_TEXT[MODES[t[7]]]), h('button', { id: 'sell', onclick: () => { this.send({ c: 'sell', id: t[0] }); this.select(0); } }, `Sell for ${Math.floor(t[8] * SELL)}`)) : h('p', { class: 'note' }, `Built by ${s.p[t[2]].n}`));
      $('panel').hidden = false;
    }
    const q = $('pstats'), v = `${Math.round(st.dmg)} damage, ${(1 / st.cd).toFixed(1)} per second. ${t[9].toLocaleString('en')} dealt.${t[10] & 1 ? ' Silenced!' : t[10] & 4 ? ' Blessed.' : ''}`; if (q && q.textContent !== v) q.textContent = v;
  }
  // One hint at a time, each tied to something on screen, and gone as soon as the player has done it.
  coach(s) {
    const me = s.p[this.me], mine = s.t.filter((t) => t[2] === this.me), ids = s.t.map((t) => ({ x: t[3], z: t[4] })), building = this.mode && this.mode.type === 'build', early = s.w < 2 || (s.w === 2 && s.ph === 'wave');
    if (me.c.some((c) => c > 0)) this.castOnce = true;
    const steps = [
      [() => s.w < 3 && !mine.length && !building, 'Towers stop the enemies for you. Pick one of these.', '#cards'],
      [() => s.w < 3 && !mine.length, 'Click one of the marked spots beside the road. The circle shows how far the tower shoots.', '', () => SPOTS.filter(([x, z]) => canBuild(x, z, ids)).slice(0, 4)],
      [() => s.w === 0 && s.ph === 'build' && me.g >= 200 && mine.length < 3, 'Good. It shoots by itself. Spend the rest of your gold: another tower, or click one to upgrade it.', '#cards'],
      [() => s.w < 2 && !this.walked, 'This is your hero. Right-click next to the road to send it there.', '#portrait', () => [[me.x, me.z]]],
      [() => s.w === 0, 'Press Space when you are ready. The enemies come out of the purple portal.', '#ready'],
      [() => early && s.ph === 'wave' && !this.struck, 'Your hero attacks by itself when enemies are inside its circle, even while walking. Bring it closer.', '#portrait'],
      [() => s.ph === 'wave' && early && !this.castOnce, 'Skills are yours to aim. Press Q or W, then click the enemies.', '#skills'],
      [() => s.w < 3 && !this.comboSeen && me.h !== 'knight', { witch: 'Throw oil (W), then hit it with a Fireball (Q).', storm: 'Soak the road (W), then strike it with lightning (Q).', frost: 'Water on the road? An Ice Lance (Q) turns it to ice.' }[me.h] || '', '#skills'],
      [() => s.oa >= 100 && s.ph === 'wave' && !s.p[0].s[5], s.p.length > 1 ? 'The oath is full. Agree on a spot, then both press R.' : 'The oath is full. Point at the thickest crowd and press R.', '#oath'],
    ];
    const st = this.tip === 9 || s.ph === 'won' || s.ph === 'lost' || me.of || s.om || (this.meta && this.meta.pz) ? null : steps.find(([f]) => f()), el = $('tip'), tx = st ? st[1] : ''; el.hidden = !tx;
    if (tx && el.firstElementChild.textContent !== tx) el.firstElementChild.textContent = tx;
    const at = st ? st[2] : ''; if (at !== this.pointed) { if (this.pointed) document.querySelector(this.pointed).classList.remove('look'); if (at) document.querySelector(at).classList.add('look'); this.pointed = at; }
    this.marks = st && st[3] ? st[3]() : [];
  }
  // A boss that gets through ends the battle, so say it while there is still time.
  alarm(s) {
    const b = s.e.find((e) => ENEMIES[ENEMY_KEYS[e[1]]].boss && e[2] > PATH_LEN * 0.75), k = b ? b[0] : 0; if (k && k !== this.alarmed) { this.alarmed = k; this.banner('Stop it now!', `${ENEMIES[ENEMY_KEYS[b[1]]].name} is close to the shrine`); this.audio.play('bell'); }
    $('shrine').classList.toggle('danger', !!k);
  }
  event(e) {
    const [k, ...a] = e, s = this.snap; if (!s) return;
    if (k === 'wave') { const w = WAVES[a[0] - 1], b = w.find((g) => ENEMIES[g[0]].boss); this.banner(`Wave ${a[0]}`, b ? `${ENEMIES[b[0]].name}. If it reaches the shrine, you lose.` : ''); this.audio.play(b ? 'bell' : 'wave'); this.audio.boss = !!b; this.audio.battle = true; }
    if (k === 'clear') { this.audio.play('clear'); this.audio.battle = false; this.toast(`Wave cleared. +${a[1]} gold`); }
    if (k === 'combo') this.comboSeen = true;
    if (k === 'zap' && a[0] === this.me && !this.struck) { this.struck = true; if (s.w < 3 && this.tip !== 9) this.float(s.p[this.me].x, s.p[this.me].z, 'Attacks by itself', '#ffe08a', true); }
    if (k === 'wave' && s.tw === 'fog') for (const t of s.t) this.float(t[3], t[4], 'Range -20%', '#ff9a8a');
    if (k === 'breach') this.fell = ENEMIES[a[0]].name; if (k === 'retry') this.fell = '';
    if (k === 'won' || k === 'lost') { this.audio.battle = false; this.audio.play(k); } if (k === 'retry') { this.banner('Once more', 'The wave begins again when you are ready'); }
    if (k === 'vow' && a[0] !== this.me) { this.banner('Press R!', `${s.p[a[0]].n} calls the oath`); }
    if (k === 'vow' && a[0] === this.me) this.toast(`You call the oath. ${s.p[1 - this.me].n} must press R.`);
    if (k === 'lapse' && a[0] === this.me) this.toast('Too late. The oath is still full, so try again.');
    if (k === 'full') { this.toast('The oath is full. Press R.'); this.oathSeen = true; }
    if (k === 'pact') this.banner(PACTS[a[0]].name, s.p.length > 1 ? 'Cast together' : '');
    if (k === 'twist') this.toast(`The next wave: ${TWISTS[a[0]].name}.`);
    if (k === 'perk' && a[0] !== this.me) this.toast(`${s.p[a[0]].n} chose ${PERKS[a[1]].name}.`);
    if (k === 'gift') { const me = a[0] === this.me; this.toast(me ? `You sent ${a[1]} gold.` : `${s.p[a[0]].n} sent you ${a[1]} gold!`); this.audio.play('coin'); }
    if (k === 'emote') this.bubble(a[0], EMOTES[a[1]]);
    if (k === 'skill' && a[0] === s.p[this.me].h) this.castOnce = true;
  }
  banner(a, b) { $('banner').replaceChildren(h('b', {}, a), b ? h('span', {}, b) : null); $('banner').className = ''; void $('banner').offsetWidth; $('banner').className = 'go'; }
  bubble(pi, t) { const e = h('div', { class: 'bubble' + (t === '♥' ? ' love' : '') }, t); e.style.setProperty('--pc', PLAYER_COLORS[pi]); $('bubbles').append(e); this.floats.push({ e, t: 0, d: 2.2, hero: pi }); this.audio.play('ping'); }
  float(x, z, text, color, big) { if (this.floats.length > 14) return; if (this.floats.some((f) => f.text === text && f.t < 0.5 && Math.hypot(f.x - x, f.z - z) < 4)) return; const e = h('div', { class: 'float' + (big ? ' big' : '') }, text); e.style.color = color; $('bubbles').append(e); this.floats.push({ e, t: 0, d: 1.25, x, z, text }); }
  coin(x, z) { if (Math.random() < 0.5) this.world.fx.burst(x, 0.9, z, 2, { color: '#ffd35c', speed: 1, life: 0.55, size: 0.22, g: 7, up: 3.4, add: 1 }); }

  // ---------------------------------------------------------- per frame
  frame(dt) {
    for (let i = this.floats.length - 1; i >= 0; i--) { const f = this.floats[i]; f.t += dt; if (f.t > f.d) { f.e.remove(); this.floats.splice(i, 1); continue; } let p; if (f.hero !== undefined) { const q = this.world.heroes[f.hero]; if (!q) continue; p = this.world.project(q.x, 3, q.z); } else p = this.world.project(f.x, 1.5 + f.t * 1.5, f.z); f.e.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-50%)`; f.e.style.opacity = Math.min(1, (f.d - f.t) * 3); }
    if (!this.s || !this.snap) return;
    const w = this.world, m = this.mouse, md = this.mode, me = this.snap.p[this.me];
    this.snap.p.forEach((p, i) => { const el = (this.names ||= [])[i] || (this.names[i] = $('names').appendChild(h('div', { class: 'name' }))); if (this.snap.p.length < 2) { el.hidden = true; return; } el.hidden = false; if (el.textContent !== p.n) el.textContent = p.n; el.style.color = PLAYER_COLORS[i]; const q = w.heroes[i]; if (q) { const c = w.project(q.x, 2.25, q.z); el.style.transform = `translate(${c[0]}px,${c[1]}px) translate(-50%,-50%)`; } });
    if (md && md.type === 'build' && m.in) { if (me.g < this.cost(md.k)) this.mode = null; w.showGhost(md.k, m.x, m.z, this.okHere(m.x, m.z)); }
    else { w.showGhost(null); const t = this.tower(); if (t) w.showRange({ x: t[3], z: t[4] }, towerStats(TOWER_KEYS[t[1]], t[5], t[6]).range, true); }
    this.reachT = Math.max(0, (this.reachT || 0) - dt); const learning = this.tip !== 9 && (this.snap.w < 2 || (this.snap.w === 2 && this.snap.ph === 'wave')); w.showReach(learning || this.reachT > 0 ? w.heroes[this.me] : null, HEROES[me.h].attack.range + 0.3, PLAYER_COLORS[this.me]);
    if ((this.markT = (this.markT || 0) - dt) < 0) { this.markT = 0.7; for (const [x, z] of this.marks || []) { w.fx.ring(x, z, 1.4, '#ffe08a', 0.75); for (let i = 0; i < 9; i++) w.fx.p(x, i * 0.28, z, 0, 0.5, 0, { life: 0.9, size: 0.34, c: [1.7, 1.3, 0.5], add: 1, a: 0.8 }); } }
    if (md && md.type === 'aim' && m.in) { let { x, z } = m; const d = Math.hypot(x - me.x, z - me.z); if (d > CAST_RANGE) { x = me.x + ((x - me.x) / d) * CAST_RANGE; z = me.z + ((z - me.z) / d) * CAST_RANGE; } w.showAim(true, x, z, HEROES[me.h].skills[md.n].r, HEROES[me.h].color); if (!(md.type === 'build')) w.showRange(me, CAST_RANGE); } else w.showAim(false);
    w.canvas.style.cursor = md ? 'crosshair' : 'default';
  }
  codex() { const c = $('codex'); c.hidden = !c.hidden; if (!c.hidden) c.querySelector('button').focus(); }
  end() {
    const s = this.snap; if (!s) return; const won = s.ph === 'won';
    $('endTitle').textContent = won ? 'The shrine stands' : 'The shrine has fallen'; $('endText').textContent = won ? `You held all ${WAVES.length} waves with ${s.l} of ${s.ml} shrine health left.` : this.fell ? `${this.fell} reached the shrine in wave ${s.w} of ${WAVES.length}.` : `You reached wave ${s.w} of ${WAVES.length}.`;
    const rows = [['Damage dealt', 0], ['Enemies slain', 1], ['Combos', 2], ...(s.p.length > 1 ? [['Oathbond combos', 3], ['Gold gifted', 4]] : []), ['Joint spells', 5]];
    const left = s.rt; if (!won) $('endText').textContent += left < 0 ? '' : left ? ` ${left === 1 ? 'One retry' : left + ' retries'} left.` : ` ${DIFFICULTY[s.df].name} has no retries${DIFFICULTY[s.df].retries ? ' left' : ''}.`;
    const tb = h('table', {}, h('tr', {}, h('td', {}), ...s.p.map((p, i) => { const c = h('th', {}, p.n); c.style.color = PLAYER_COLORS[i]; return c; })), ...rows.map(([n, i]) => h('tr', {}, h('td', {}, n), ...s.p.map((p) => h('td', {}, p.s[i].toLocaleString('en')))))); $('stats').replaceChildren(tb); $('retry').hidden = won || s.rt === 0; $('end').hidden = false; (won || s.rt === 0 ? $('again') : $('retry')).focus();
  }
}
export function fillCodex(pics) {
  const card = (src, a, b) => h('li', {}, h('img', { src, alt: '' }), h('b', {}, a), h('p', {}, b));
  $('introCards').replaceChildren(card(pics.enemy.husk, 'Enemies walk the road', 'They come from the portal. Each one that reaches the shrine hurts it.'), card(pics.tower.arrow, 'Towers shoot by themselves', 'Buy them with gold and place them beside the road. Defeated enemies give more gold.'), card(pics.hero.knight, 'Your hero does too', 'Right-click to walk it close to the enemies. It keeps attacking on the way. You only aim its skills: Q, W and E.'));
  $('pacts').replaceChildren(...Object.entries(PACTS).filter(([k]) => k !== 'solo').map(([k, p]) => h('li', {}, h('b', {}, p.name), h('p', {}, `${k.split('+').map((q) => HEROES[q].name).join(' and ')}. ${p.text}`))));
  const P = (k) => k;
  $('combos').replaceChildren(...COMBOS.map(([a, b, c, t]) => h('li', {}, h('span', { class: 'el ' + P(a.toLowerCase()) }, a), h('em', {}, '+'), h('span', { class: 'el ' + b.toLowerCase() }, b), h('em', {}, '='), h('b', {}, c), h('p', {}, t))));
  $('foes').replaceChildren(...Object.entries(ENEMIES).map(([k, E]) => h('li', {}, h('img', { src: pics.enemy[k], alt: '' }), h('div', {}, h('b', {}, E.name), h('p', {}, E.text)))));
}
