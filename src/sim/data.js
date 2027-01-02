// Every balance number in the game lives here. Run `npm run balance` after changing one.
export const PROTOCOL = 5;
export const TICK = 1 / 30;
export const SELL = 0.75;
export const MAX_LEVEL = 10;
// Every copy of a tower you own makes the next one dearer, so variety pays.
export const COPY_COST = 0.1;
const round5 = (n) => Math.round(n / 5) * 5;
export const towerCost = (k, owned, diff = 'classic') => round5(TOWERS[k].cost * (1 + COPY_COST * owned) * DIFFICULTY[diff].cost);
export const upgradeCost = (k, path, tier, diff = 'classic') => round5(TOWERS[k].paths[path].tiers[tier].cost * DIFFICULTY[diff].cost);
export const PLATE = 4.5;
export const MODES = ['first', 'last', 'strong', 'close'];

export const DIFFICULTY = {
  // As in Bloons TD: difficulty changes lives, prices and speed. Enemy health stays the same.
  // retries: how often a lost wave can be tried again. -1 means always.
  story: { name: 'Story', lives: 200, cost: 0.85, speed: 0.9, retries: -1, text: 'Cheaper towers, slower enemies. Retry as often as you like.' },
  classic: { name: 'Classic', lives: 150, cost: 1, speed: 1, retries: 3, text: 'Mix your towers and use combos. Three retries.' },
  heroic: { name: 'Heroic', lives: 100, cost: 1.08, speed: 1.06, retries: 0, text: 'Dearer towers, faster enemies. No retries.' },
};

export const ECONOMY = {
  startSolo: 650, startCoop: 420, // per player
  coopIncome: 1.25,               // total income in co-op compared with solo, split in two
  coopHp: 1.57,                   // two heroes and more gold, so enemies are tougher
  clearBase: 90, clearStep: 9,
};

// leak = lives lost if it reaches the shrine unhurt. A wounded enemy costs proportionally less.
// pa = physical armour, ma = magic armour. Magic armour blocks every status effect until it breaks.
export const ENEMIES = {
  husk:    { name: 'Husk',          hp: 24,  speed: 2.5, pa: 0,   ma: 0,   gold: 8,  leak: 1,  size: 1,    text: 'The risen dead. No defences.' },
  imp:     { name: 'Cinder Imp',    hp: 15,  speed: 4.5, pa: 0,   ma: 0,   gold: 6,  leak: 1,  size: 0.8,  res: { fire: 0.5 }, text: 'Very fast. Takes half damage from fire.' },
  bone:    { name: 'Bone Knight',   hp: 30,  speed: 2.2, pa: 95,  ma: 0,   gold: 12, leak: 2,  size: 1.15, text: 'Physical armour shrugs off light hits like arrows. Use magic.' },
  hex:     { name: 'Hexbound',      hp: 32,  speed: 2.4, pa: 0,   ma: 90,  gold: 12, leak: 2,  size: 1.1,  text: 'Magic armour blocks burns, slows and stuns. Use physical damage.' },
  garg:    { name: 'Gargoyle',      hp: 42,  speed: 3.0, pa: 0,   ma: 0,   gold: 13, leak: 2,  size: 1.1,  fly: true, text: 'Flies over surfaces. Stonewardens cannot reach it.' },
  brood:   { name: 'Broodmother',   hp: 105, speed: 1.9, pa: 0,   ma: 0,   gold: 16, leak: 5,  size: 1.45, split: ['spawn', 4], text: 'Bursts into four broodlings.' },
  spawn:   { name: 'Broodling',     hp: 12,  speed: 3.6, pa: 0,   ma: 0,   gold: 2,  leak: 1,  size: 0.6,  text: 'Small and quick.' },
  shaman:  { name: 'Grave Shaman',  hp: 62,  speed: 2.2, pa: 0,   ma: 70,  gold: 18, leak: 3,  size: 1.15, heal: 0.05, text: 'Heals everyone around it. Kill it first.' },
  ogre:    { name: 'Barrow Ogre',   hp: 260, speed: 1.55, pa: 260, ma: 0,   gold: 38, leak: 10, size: 1.8,  text: 'Huge, slow and armoured.' },
  gilded:  { name: 'Gilded Imp',    hp: 120, speed: 4.6, pa: 0,   ma: 0,   gold: 100, leak: 0, size: 1.05, model: 'imp', text: 'Runs off with a purse of gold. Harmless, but worth catching.' },
  bell:    { name: 'The Bellwarden', hp: 800, speed: 1.35, pa: 900, ma: 0, gold: 180, size: 2.3, boss: true, text: 'Heavy physical armour. Its bell silences nearby towers. If it reaches the shrine, you lose.' },
  king:    { name: 'The Hollow King', hp: 1050, speed: 1.15, pa: 1250, ma: 0, gold: 0, size: 2.8, boss: true, text: 'Swaps physical armour for magic armour as he weakens. If he reaches the shrine, you lose.' },
};
export const ENEMY_KEYS = Object.keys(ENEMIES);

// Waves: [enemy, count, seconds between, delay before the group starts]
// Health grows quickly until wave 10, then slowly while the waves themselves get bigger.
// Tied to this road: a longer road gives towers more time, so enemies need more health.
export const MAP_HP = 1.2;
export const hpScale = (w) => 1.15 ** Math.min(w - 1, 9) * 1.055 ** Math.max(0, w - 10);
export const WAVES = [
  [['husk', 10, 1.1, 0]],
  [['husk', 14, 0.85, 0]],
  [['imp', 10, 0.7, 0], ['husk', 8, 0.9, 5]],
  [['bone', 6, 1.5, 0], ['husk', 10, 0.8, 4]],
  [['hex', 7, 1.4, 0], ['imp', 10, 0.5, 6]],
  [['husk', 30, 0.4, 0]],
  [['garg', 9, 1.1, 0], ['bone', 7, 1.2, 5]],
  [['brood', 4, 2.8, 0], ['hex', 8, 1.1, 4]],
  [['imp', 36, 0.25, 0], ['garg', 6, 1, 5]],
  [['bell', 1, 1, 2], ['husk', 16, 0.9, 0]],
  [['shaman', 3, 3, 2], ['bone', 14, 0.8, 0]],
  [['ogre', 4, 3.5, 0], ['imp', 20, 0.35, 5]],
  [['garg', 16, 0.75, 0], ['hex', 8, 1.1, 4]],
  [['brood', 8, 1.9, 0], ['shaman', 3, 3, 4]],
  [['husk', 34, 0.26, 0], ['bone', 14, 0.7, 4]],
  [['ogre', 5, 3, 0], ['hex', 14, 0.8, 4]],
  [['imp', 44, 0.2, 0], ['garg', 14, 0.7, 5]],
  [['shaman', 6, 2, 2], ['ogre', 5, 2.6, 0], ['bone', 14, 0.7, 6]],
  [['brood', 12, 1.3, 0], ['garg', 16, 0.6, 6], ['hex', 14, 0.7, 10]],
  [['king', 1, 1, 6], ['bone', 12, 1.2, 0], ['hex', 12, 1.2, 2], ['ogre', 4, 4, 14]],
];

// Two paths of three tiers. Once one path reaches tier 2, the other stops at tier 1.
// Upgrades: add = {stat: +n}, mul = {stat: x n}, set = {stat: value}
const up = (name, cost, text, mods) => ({ name, cost, text, ...mods });
export const TOWERS = {
  arrow: {
    name: 'Arrow Spire', cost: 200, element: 'phys', text: 'Cheap, quick, single target. Physical damage.',
    base: { dmg: 8.5, cd: 0.78, range: 6.2, shots: 1 },
    paths: [
      { name: 'Volley', tiers: [
        up('Quick Hands', 150, 'Shoots 33% faster.', { mul: { cd: 0.75 } }),
        up('Twin Strings', 360, 'Hits two enemies at once.', { set: { shots: 2 } }),
        up('Arrow Tempest', 1600, 'Hits four enemies at once, 30% faster.', { set: { shots: 4 }, mul: { cd: 0.77 } })] },
      { name: 'Kingslayer', tiers: [
        up('Heartwood Bow', 140, 'More range and +4 damage.', { add: { range: 1.3, dmg: 4 } }),
        up('Bodkin Tips', 380, '80% more damage. A quarter of it ignores armour.', { mul: { dmg: 1.8 }, set: { pierce: 0.25 } }),
        up('Kingslayer', 1400, 'Double damage, and 30% more against bosses and ogres.', { mul: { dmg: 2 }, set: { big: 1.3 } })] }],
  },
  pyre: {
    name: 'Pyre Shrine', cost: 350, element: 'fire', text: 'Fire splash. Ignites oil and detonates poison.',
    base: { dmg: 13, cd: 1.55, range: 5.4, splash: 1.6 },
    paths: [
      { name: 'Wildfire', tiers: [
        up('Lingering Flame', 240, 'Leaves burning ground.', { set: { flame: 9 } }),
        up('White Heat', 480, 'Ground burns twice as hot, and longer.', { set: { flame: 19, flameT: 4 } }),
        up('Phoenix Altar', 1650, 'Every shot leaves an inferno.', { set: { flame: 42, flameT: 5 }, add: { splash: 0.6 } })] },
      { name: 'Meteor', tiers: [
        up('Wide Burst', 200, 'Bigger explosions.', { add: { splash: 0.55 } }),
        up('Molten Core', 520, 'Double damage.', { mul: { dmg: 2.1 } }),
        up('Falling Star', 1750, '3.5 times the damage and a short stun.', { mul: { dmg: 3.5 }, set: { stun: 0.4 } })] }],
  },
  tide: {
    name: 'Tide Font', cost: 250, element: 'water', text: 'Floods the road. Water conducts lightning and freezes, but puts out fire.',
    base: { dmg: 7, cd: 3.2, range: 5.6, splash: 2.4, ttl: 6 },
    paths: [
      { name: 'Winter', tiers: [
        up('Cold Spring', 190, 'Slows everything it hits.', { set: { slow: 0.72 } }),
        up('Frozen Heart', 520, 'Lays ice instead of water. More damage.', { set: { ice: 1, slow: 0.6 }, mul: { dmg: 2.2 } }),
        up("Winter's Maw", 1600, 'Each pulse freezes enemies solid for a moment.', { set: { stun: 0.9 }, mul: { dmg: 2.6, cd: 0.85 } })] },
      { name: 'Blessing', tiers: [
        up('Deep Well', 180, 'Wider floods that last longer.', { add: { splash: 0.8, ttl: 3 } }),
        up('Sacred Water', 500, 'Towers nearby attack 15% faster.', { set: { aura: 0.15 } }),
        up('Moonwell', 1500, 'Towers nearby attack 32% faster.', { set: { aura: 0.32 }, add: { range: 1 } })] }],
  },
  storm: {
    name: 'Storm Obelisk', cost: 450, element: 'shock', text: 'Lightning jumps between enemies and electrifies water.',
    base: { dmg: 14.5, cd: 1.35, range: 5.8, jumps: 3 },
    paths: [
      { name: 'Tempest', tiers: [
        up('Forked Bolt', 290, 'Two more jumps.', { add: { jumps: 2 } }),
        up('Gathering Storm', 620, 'Strikes 40% faster.', { mul: { cd: 0.71 } }),
        up('Tempest Crown', 2000, 'Ten jumps and double damage.', { set: { jumps: 10 }, mul: { dmg: 1.9 } })] },
      { name: 'Judgement', tiers: [
        up('Overcharge', 280, '+8 damage.', { add: { dmg: 8 } }),
        up('Thunderclap', 640, 'Bolts stun briefly.', { set: { stun: 0.35 }, mul: { dmg: 1.25 } }),
        up('Judgement', 2050, '3.5 times the damage. Tears through magic armour.', { mul: { dmg: 3.5 }, set: { shred: 2 } })] }],
  },
  cauldron: {
    name: 'Venom Cauldron', cost: 300, element: 'poison', text: 'Poison puddles. Fire makes them explode.',
    base: { dmg: 9, cd: 2.9, range: 5.4, splash: 1.5, ttl: 5, volatile: 1 },
    paths: [
      { name: 'Tar', tiers: [
        up('Black Tar', 220, 'Every second throw is oil: it slows, and fire turns it into an inferno.', { set: { oil: 1 } }),
        up('Wide Ladle', 460, 'Larger puddles that last longer.', { add: { splash: 0.9, ttl: 3 } }),
        up('Hellmouth', 1600, 'Oil catches fire by itself. Throws twice as often.', { set: { oil: 2 }, mul: { cd: 0.5, dmg: 1.5 } })] },
      { name: 'Plague', tiers: [
        up('Strong Brew', 190, 'Poison is 60% stronger.', { mul: { dmg: 1.6 } }),
        up('Volatile Mix', 500, 'Explosions deal double damage. Stronger poison.', { set: { volatile: 2 }, mul: { dmg: 1.35 } }),
        up('Plaguebearer', 1600, 'Poison is three times stronger and throws are faster.', { mul: { dmg: 3, cd: 0.75 } })] }],
  },
  golem: {
    name: 'Stonewarden', cost: 480, element: 'phys', text: 'Slams everything close by. Place it in a bend. Cannot hit flyers.',
    base: { dmg: 24, cd: 1.75, range: 3.5 },
    paths: [
      { name: 'Mountain', tiers: [
        up('Heavy Fists', 300, '+11 damage.', { add: { dmg: 11 } }),
        up('Shatter', 680, 'Double damage to slowed, frozen or stunned enemies.', { set: { shatter: 2 }, mul: { dmg: 1.25 } }),
        up('Mountain King', 2100, 'Huge damage and a stun.', { mul: { dmg: 3.2 }, set: { stun: 0.5 } })] },
      { name: 'Aftershock', tiers: [
        up('Long Reach', 240, 'Wider slam.', { add: { range: 0.7 } }),
        up('Restless Stone', 600, 'Slams 45% faster.', { mul: { cd: 0.69 } }),
        up('Aftershock', 1950, 'Nearly constant slams.', { mul: { cd: 0.5, dmg: 1.8 }, add: { range: 0.5 } })] }],
  },
};
export const TOWER_KEYS = Object.keys(TOWERS);

export function towerStats(kind, a, b) {
  const s = { ...TOWERS[kind].base };
  [a, b].forEach((n, p) => {
    for (let i = 0; i < n; i++) {
      const u = TOWERS[kind].paths[p].tiers[i];
      for (const k in u.add) s[k] = (s[k] || 0) + u.add[k];
      for (const k in u.mul) s[k] = s[k] * u.mul[k];
      for (const k in u.set) s[k] = Math.max(u.set[k], k === 'slow' ? 0 : s[k] || 0);
      if (u.set && u.set.slow) s.slow = u.set.slow;
    }
  });
  return s;
}
export function canUpgrade(t, p) {
  const mine = t.up[p], other = t.up[1 - p];
  return mine < 3 && !(mine >= 1 && other >= 2);
}

export const HEROES = {
  witch: { name: 'Ember Witch', color: '#f0743a', text: 'Spills oil, then sets it alight.',
    attack: { dmg: 7, cd: 0.9, range: 4.6, type: 'fire' },
    skills: [
      { name: 'Fireball', cd: 6, r: 2, text: 'Fire explosion. Ignites oil and detonates poison.' },
      { name: 'Oil Flask', cd: 11, r: 2.5, text: 'A slick of oil that slows and burns.' },
      { name: 'Meteor', cd: 55, r: 3.4, text: 'A huge impact that leaves the ground burning.' }] },
  storm: { name: 'Stormcaller', color: '#8fb6ff', text: 'Brings the rain, then the lightning.',
    attack: { dmg: 7, cd: 0.9, range: 4.6, type: 'shock' },
    skills: [
      { name: 'Chain Bolt', cd: 6, r: 2, text: 'Lightning that jumps to five enemies.' },
      { name: 'Downpour', cd: 11, r: 3.2, text: 'Soaks the road. Puts out fire.' },
      { name: 'Thunderhead', cd: 55, r: 4.5, text: 'A storm that strikes for five seconds.' }] },
  frost: { name: 'Frostbinder', color: '#8fe6e0', text: 'Slows the horde and freezes water.',
    attack: { dmg: 7, cd: 0.9, range: 4.6, type: 'frost' },
    skills: [
      { name: 'Ice Lance', cd: 6, r: 1.5, text: 'Heavy frost damage and a strong slow. Freezes water.' },
      { name: 'Glacier', cd: 11, r: 2.5, text: 'Covers the road in ice.' },
      { name: 'Deep Winter', cd: 60, r: 5.5, text: 'Breaks magic armour and freezes everything nearby.' }] },
  knight: { name: 'Oathblade', color: '#e0c27a', text: 'Breaks armour and inspires towers.',
    attack: { dmg: 16, cd: 0.8, range: 2.8, type: 'phys' },
    skills: [
      { name: 'Shield Slam', cd: 6, r: 2.1, text: 'Physical burst. Good against magic armour.' },
      { name: 'Rally', cd: 15, r: 5, text: 'Towers in the circle attack 40% faster for 6 seconds.' },
      { name: 'Earthbreaker', cd: 55, r: 4.2, text: 'Massive physical damage and a stun.' }] },
};
export const HERO_KEYS = Object.keys(HEROES);
export const ULT_LEVEL = 3;
export const heroPower = (lvl) => 1 + 0.16 * (lvl - 1);
export const CAST_RANGE = 9;

export const SURFACES = {
  o: { name: 'Oil' }, f: { name: 'Fire' }, i: { name: 'Inferno' }, w: { name: 'Water' },
  e: { name: 'Electrified' }, c: { name: 'Ice' }, p: { name: 'Poison' },
};
export const COMBOS = [
  ['Oil', 'Fire', 'Inferno', 'The whole slick burns, far hotter than plain fire.'],
  ['Poison', 'Fire', 'Detonation', 'The whole puddle explodes at once.'],
  ['Water', 'Lightning', 'Electrified', 'Shocks and stuns anything standing in it.'],
  ['Water', 'Frost', 'Ice', 'Enemies crawl. Stonewardens can Shatter them.'],
  ['Water', 'Fire', 'Steam', 'They cancel out. Keep them apart!'],
];

// ---------------------------------------------------------------- hero perks
// After these waves each player picks one of three random perks. hero: null means anyone can get it.
export const PERK_WAVES = [2, 6, 10, 14, 18];
const perk = (hero, name, text) => ({ hero, name, text });
export const PERKS = {
  might: perk(null, 'Might', 'Your hero deals 20% more damage.'),
  mind: perk(null, 'Quick Mind', 'Your skills recharge 15% faster.'),
  feet: perk(null, 'Fleet Foot', 'You move and strike 30% faster.'),
  banner: perk(null, 'War Banner', 'Towers close to you attack 15% faster.'),
  tithe: perk(null, 'Tithe', 'You gain 40 gold after every wave.'),
  vow: perk(null, 'Sworn Vow', 'Your combos fill the oath 60% faster.'),
  scorch: perk('witch', 'Scorched Earth', 'Fireball leaves burning ground.'),
  flask: perk('witch', 'Deep Flasks', 'Oil Flask is larger and recharges 35% faster.'),
  twin: perk('witch', 'Twin Fire', 'Fireball explodes a second time.'),
  starfall: perk('witch', 'Starfall', 'Meteor recharges 35% faster.'),
  volatile: perk('witch', 'Volatile', 'Infernos and detonations you cause are 40% stronger.'),
  fork: perk('storm', 'Forked Sky', 'Chain Bolt jumps to four more enemies.'),
  flood: perk('storm', 'Flood', 'Downpour is larger and slows enemies.'),
  static: perk('storm', 'Static Field', 'Ground you electrify stays charged two seconds longer.'),
  longstorm: perk('storm', 'Long Storm', 'Thunderhead lasts three seconds longer and follows enemies.'),
  arc: perk('storm', 'Arcing Hands', 'Your basic attack jumps to two more enemies.'),
  pierce: perk('frost', 'Piercing Cold', 'Ice Lance hits a wider area, 25% harder.'),
  perma: perk('frost', 'Permafrost', 'Glacier lasts four seconds longer and is larger.'),
  brittle: perk('frost', 'Brittle', 'Slowed and frozen enemies take 12% more damage from everything.'),
  winter: perk('frost', 'Endless Winter', 'Deep Winter recharges 35% faster.'),
  bite: perk('frost', 'Frostbite', 'Your basic attack slows.'),
  crush: perk('knight', 'Crushing Blow', 'Shield Slam tears off armour.'),
  hymn: perk('knight', 'Battle Hymn', 'Rally reaches farther and lasts four seconds longer.'),
  quake: perk('knight', 'Aftershock', 'Earthbreaker strikes a second time.'),
  sweep: perk('knight', 'Wide Sweep', 'Your basic attack hits everything around the target.'),
  execute: perk('knight', 'Executioner', 'You deal 60% more damage to enemies below half health.'),
};

// ---------------------------------------------------------------- wave twists
// Before these waves the players choose between an easier and a harder twist. gold is the total reward.
export const TWIST_WAVES = [5, 9, 13, 17];
export const FOG = 0.8; // how far towers see in Grave Fog
export const TWISTS = {
  swarm: { name: 'Swarm', text: 'Half again as many enemies, each a quarter weaker.', gold: 50 },
  swift: { name: 'Restless Dead', text: 'Enemies are 15% faster.', gold: 50 },
  gilded: { name: 'Gilded Imp', text: 'A thief runs through with 100 gold. Catch it.', gold: 0 },
  plate: { name: 'Ironbound', text: 'Every enemy wears extra physical armour.', gold: 150, hard: true },
  ward: { name: 'Spellward', text: 'Every enemy wears extra magic armour.', gold: 150, hard: true },
  fog: { name: 'Grave Fog', text: 'Towers see 20% less far.', gold: 160, hard: true },
  blood: { name: 'Blood Moon', text: 'Enemies have 30% more health.', gold: 160, hard: true },
  champion: { name: 'Champion', text: 'A giant ogre champion leads the wave.', gold: 150, hard: true },
};

// ---------------------------------------------------------------- joint spells
// Cleared waves and combos fill the oath. Combos count once per `gap` seconds, so no tower fills it alone.
// An Oathbond is worth more and has its own, shorter gap. When it is full, both players call it within two seconds.
export const OATH = { wave: 12, combo: 1.5, gap: 1, bond: 5, bondGap: 0.5, window: 2 };
export const PACTS = {
  'storm+witch': { name: 'Firestorm', r: 5, text: 'Burning lightning rains for six seconds.' },
  'frost+witch': { name: 'Shatterheat', r: 5.5, text: 'Fire and ice at once: armour breaks, and everything is stunned.' },
  'knight+witch': { name: "Dragon's Oath", r: 4, text: 'A wave of fire runs along the road.' },
  'frost+storm': { name: 'Blizzard', r: 6.5, text: 'Freezes the target area and slows every enemy on the map.' },
  'knight+storm': { name: 'Hammer of Thunder', r: 5.5, text: 'One enormous blow that stuns and charges the ground.' },
  'frost+knight': { name: 'Wall of the Oath', r: 3, text: 'An ice wall holds the road for six seconds, and all towers rally.' },
  solo: { name: 'Last Stand', r: 4.5, text: 'A heavy blow, and all towers rally.' },
};
export const pactOf = (heroes) => PACTS[[...heroes].sort().join('+')] ? [...heroes].sort().join('+') : 'solo';
