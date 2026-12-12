// Emberfall Spire — game state and rules.
//
// This file owns the single mutable state object `G` and every rule that
// changes it: run setup, the branching map, turn-based combat, drafting,
// the shop, rest sites and mystery events. It never builds DOM itself;
// after each mutation it calls render() (render.js) and pokes the little
// UI helpers (floating numbers, banners) for feedback.
//
// A run is fully seeded: mulberry32 below drives map layout, encounters,
// drafts and prices, so ?seed=42 always climbs the same Spire.

function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The whole game in one object. Screens read it, rules write it.
const G = {
  screen: 'title',
  overlay: null,
  seed: 1,
  rng: Math.random,
  hero: null,
  hp: 0,
  maxHp: 0,
  gold: 0,
  deck: [],
  relics: [],
  potions: [null, null, null],
  floor: 0,
  map: null,
  curNode: null,
  combat: null,
  reward: null,
  shop: null,
  event: null,
  restPick: null,
  removeCost: 75,
  stats: null,
  log: [],
  message: '',
};

// Inclusive random integer from the run's seeded stream.
function ri(lo, hi) {
  return lo + Math.floor(G.rng() * (hi - lo + 1));
}

function pick(list) {
  return list[Math.floor(G.rng() * list.length)];
}

// In-place Fisher-Yates using the seeded stream.
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(G.rng() * (i + 1));
    const held = list[i];
    list[i] = list[j];
    list[j] = held;
  }
  return list;
}

function hasRelic(id) {
  return G.relics.includes(id);
}

// Resolve a deck instance {id, up} into the printable card definition,
// folding the upgrade patch over the base row when upgraded.
function cardDef(inst) {
  const base = CARDS[inst.id];
  if (!inst.up) {
    return Object.assign({ id: inst.id, up: false }, base);
  }
  return Object.assign(
    { id: inst.id, up: true },
    base,
    base.up,
    { name: base.name + '+' },
  );
}

// Combat log keeps only the freshest handful of lines.
function logLine(text) {
  G.log = [text].concat(G.log).slice(0, 6);
}

function heal(amount) {
  G.hp = Math.min(G.maxHp, G.hp + amount);
}

// ------------------------------------------------------------ loot rolls
// Rarity roll for drafts and shop stock. Elite/boss drafts pass
// rareBoost, which shifts the bands heavily toward rare.
function randomCardId(rareBoost) {
  const roll = G.rng();
  const rareBand = rareBoost ? 0.55 : 0.08;
  const uncommonBand = rareBoost ? 0.9 : 0.38;
  let rarity = 'common';
  if (roll < rareBand) rarity = 'rare';
  else if (roll < uncommonBand) rarity = 'uncommon';
  const pool = Object.keys(CARDS).filter(
    (id) => CARDS[id].rarity === rarity,
  );
  return pick(pool);
}

function randomRelic() {
  const unowned = Object.keys(RELICS).filter((id) => !hasRelic(id));
  return unowned.length ? pick(unowned) : null;
}

// Relics with an immediate effect fire it here, on acquisition.
function gainRelic(id) {
  if (!id || hasRelic(id)) return;
  G.relics.push(id);
  if (id === 'crown') {
    G.maxHp += 12;
    G.hp += 12;
  }
  if (id === 'mirror' && G.deck.length) {
    G.deck.push(Object.assign({}, pick(G.deck)));
  }
  logLine('Relic gained: ' + RELICS[id].name);
}

// Fill the first empty belt slot; false when the belt is full.
function gainPotion(id) {
  const slot = G.potions.indexOf(null);
  if (slot < 0) return false;
  G.potions[slot] = id || pick(Object.keys(POTIONS));
  return true;
}

// ------------------------------------------------------------- run setup
function newRun(heroId, seed) {
  G.seed = (seed >>> 0) || 1;
  G.rng = mulberry32(G.seed);
  const hero = HEROES.find((h) => h.id === heroId) || HEROES[0];

  G.hero = hero;
  G.maxHp = hero.hp;
  G.hp = hero.hp;
  G.gold = hero.gold;
  G.deck = hero.deck.map((id) => ({ id: id, up: false }));
  G.relics = [hero.relic];
  G.potions = [null, null, null];
  G.floor = 0;
  G.curNode = null;
  G.combat = null;
  G.removeCost = 75;
  G.stats = { kills: 0, cards: 0, turns: 0, gold: 0, elites: 0 };
  G.log = [];
  G.overlay = null;
  G.map = genMap();
  G.screen = 'map';
  render();
}

function backToMap() {
  G.combat = null;
  G.screen = 'map';
  render();
}

// ------------------------------------------------------------------- map
// Twelve branching columns of rooms (four lanes each) plus the summit.
// Edges only reach neighbouring lanes, and a repair pass guarantees
// every room can actually be entered from the column before it.
const MAP_COLS = 12;
const MAP_ROWS = 4;

function nodeType(col) {
  if (col === 0) return 'battle';
  if (col === 5) return G.rng() < 0.5 ? 'treasure' : 'rest';
  if (col === 10) return 'rest';
  if (col === 11) return G.rng() < 0.55 ? 'elite' : 'rest';
  const roll = G.rng();
  if (col >= 3 && roll < 0.13) return 'elite';
  if (roll < 0.30) return 'event';
  if (roll < 0.38) return 'shop';
  if (col >= 2 && roll < 0.46) return 'rest';
  return 'battle';
}

function genMap() {
  const columns = [];
  for (let c = 0; c < MAP_COLS; c++) {
    const laneCount = c === 0 ? 3 : ri(3, 4);
    const lanes = shuffle([0, 1, 2, 3].slice())
      .slice(0, laneCount)
      .sort((a, b) => a - b);
    columns.push(lanes.map((r) => ({
      c: c,
      r: r,
      type: nodeType(c),
      next: [],
      done: false,
    })));
  }
  // The summit: a single boss room centred between the middle lanes.
  columns.push([{ c: MAP_COLS, r: 1.5, type: 'boss', next: [], done: false }]);

  for (let c = 0; c < MAP_COLS; c++) {
    for (const node of columns[c]) {
      const reachable = columns[c + 1].filter(
        (n) => Math.abs(n.r - node.r) <= 1.5,
      );
      const exits = shuffle(reachable.slice())
        .slice(0, Math.min(reachable.length, ri(1, 2)));
      node.next = exits.map((n) => n.r);
    }
    // Repair: any room nobody points at gets an edge from its nearest
    // neighbour in the previous column, so no room is decorative.
    for (const target of columns[c + 1]) {
      const hasEntrance = columns[c].some((p) => p.next.includes(target.r));
      if (!hasEntrance) {
        const nearest = columns[c].slice().sort(
          (a, b) => Math.abs(a.r - target.r) - Math.abs(b.r - target.r),
        )[0];
        nearest.next.push(target.r);
      }
    }
  }
  return columns;
}

// Rooms the player may click right now: the first column before the run
// starts moving, afterwards whatever the current room points at.
function availableNodes() {
  if (!G.curNode) return G.map[0];
  const here = G.map[G.curNode.c].find((n) => n.r === G.curNode.r);
  return G.map[G.curNode.c + 1].filter((n) => here.next.includes(n.r));
}

function enterNode(c, r) {
  const node = G.map[c].find((n) => n.r === r);
  if (!node || !availableNodes().includes(node)) return;
  G.curNode = { c: c, r: r };
  G.floor = c + 1;
  node.done = true;
  Sfx.click();

  switch (node.type) {
    case 'battle':
    case 'elite':
    case 'boss':
      startCombat(node.type);
      break;
    case 'shop':
      G.shop = genShop();
      G.screen = 'shop';
      render();
      break;
    case 'rest':
      G.restPick = null;
      G.screen = 'rest';
      render();
      break;
    case 'event':
      G.event = pick(EVENTS);
      G.screen = 'event';
      render();
      break;
    case 'treasure':
      G.reward = {
        gold: ri(30, 60),
        cards: [],
        potion: null,
        relic: randomRelic(),
        from: 'treasure',
      };
      G.screen = 'reward';
      render();
      break;
  }
}

// ------------------------------------------------------- shop/rest/event
function genShop() {
  const cards = [];
  const stocked = new Set();
  while (cards.length < 5) {
    const id = randomCardId(false);
    if (stocked.has(id)) continue;
    stocked.add(id);
    const rarity = CARDS[id].rarity;
    let price;
    if (rarity === 'rare') price = ri(150, 190);
    else if (rarity === 'uncommon') price = ri(75, 105);
    else price = ri(45, 70);
    cards.push({ id: id, price: price, sold: false });
  }
  const potionStock = [pick(Object.keys(POTIONS)), pick(Object.keys(POTIONS))]
    .map((id) => ({ id: id, price: ri(45, 60), sold: false }));
  return {
    cards: cards,
    relic: randomRelic(),
    relicPrice: ri(140, 180),
    relicSold: false,
    potions: potionStock,
    removed: false,
  };
}

function buyCard(index) {
  const item = G.shop.cards[index];
  if (item.sold || G.gold < item.price) return;
  G.gold -= item.price;
  item.sold = true;
  G.deck.push({ id: item.id, up: false });
  Sfx.gold();
  render();
}

function buyRelic() {
  const shop = G.shop;
  if (shop.relicSold || !shop.relic || G.gold < shop.relicPrice) return;
  G.gold -= shop.relicPrice;
  shop.relicSold = true;
  gainRelic(shop.relic);
  Sfx.gold();
  render();
}

function buyPotion(index) {
  const item = G.shop.potions[index];
  if (item.sold || G.gold < item.price || !G.potions.includes(null)) return;
  G.gold -= item.price;
  item.sold = true;
  gainPotion(item.id);
  Sfx.gold();
  render();
}

// Card removal opens the deck picker; payment lands in removeCardAt.
function buyRemove() {
  if (G.shop.removed || G.gold < G.removeCost) return;
  G.overlay = 'remove';
  render();
}

function removeCardAt(deckIndex) {
  if (G.overlay === 'remove') {
    G.gold -= G.removeCost;
    G.removeCost += 25;
    G.shop.removed = true;
  }
  G.deck.splice(deckIndex, 1);
  G.overlay = null;
  Sfx.card();
  render();
}

function restHeal() {
  const fraction = 0.3 * (hasRelic('boots') ? 1.5 : 1);
  heal(Math.round(G.maxHp * fraction));
  Sfx.heal();
  backToMap();
}

function restUpgrade(deckIndex) {
  G.deck[deckIndex].up = true;
  G.restPick = null;
  Sfx.power();
  backToMap();
}

function eventChoice(index) {
  const choice = G.event.choices[index];
  if (choice.needGold && G.gold < choice.needGold) return;
  if (choice.needGold) G.gold -= choice.needGold;

  switch (choice.fx) {
    case 'eventRelic':
      gainRelic(randomRelic());
      break;
    case 'eventHeal':
      heal(18);
      break;
    case 'eventSmallHeal':
      heal(6);
      break;
    case 'eventPray':
      heal(12);
      break;
    case 'eventGamble':
      if (G.rng() < 0.5) {
        G.gold += 140;
        Sfx.gold();
      }
      break;
    case 'eventUpgrade2': {
      const candidates = shuffle(
        G.deck.map((card, i) => i).filter((i) => !G.deck[i].up),
      );
      candidates.slice(0, 2).forEach((i) => { G.deck[i].up = true; });
      break;
    }
    case 'eventRemoveBasic': {
      const basic = G.deck.findIndex(
        (card) => card.id === 'strike' || card.id === 'guard',
      );
      if (basic >= 0) G.deck.splice(basic, 1);
      break;
    }
    case 'eventRareCard': {
      G.hp = Math.max(1, G.hp - 8);
      const rares = Object.keys(CARDS).filter(
        (id) => CARDS[id].rarity === 'rare',
      );
      G.deck.push({ id: pick(rares), up: false });
      break;
    }
    case 'eventUncommonCard': {
      const uncommons = Object.keys(CARDS).filter(
        (id) => CARDS[id].rarity === 'uncommon',
      );
      G.deck.push({ id: pick(uncommons), up: false });
      break;
    }
    case 'eventPotions':
      gainPotion();
      gainPotion();
      break;
    case 'eventBlood':
      G.hp = Math.max(1, G.hp - 10);
      G.maxHp += 6;
      break;
    default:
      break; // eventLeave and friends: deliberately nothing
  }
  Sfx.click();
  G.event = null;
  backToMap();
}

// ---------------------------------------------------------------- combat
// A foe instance scales gently with depth (the Warden does not), then
// cycles its move list; foeMove() advances the cycle and intentOf()
// describes the move that is about to happen.
function makeFoe(id) {
  const def = FOES[id];
  const depth = Math.max(0, Math.min(G.floor, 11) - 1);
  const scale = def.boss ? 1 : 1 + depth * 0.035;
  const hp = Math.round(def.hp * scale * (0.92 + G.rng() * 0.16));
  return {
    id: id,
    name: def.name,
    art: def.art,
    hp: hp,
    maxHp: hp,
    block: 0,
    str: 0,
    vuln: 0,
    weak: 0,
    poison: 0,
    moveIdx: ri(0, def.moves.length - 1),
    move: null,
    dead: false,
  };
}

function foeMove(foe) {
  const cycle = FOES[foe.id].moves;
  foe.move = cycle[foe.moveIdx % cycle.length];
  foe.moveIdx++;
  return foe.move;
}

// The badge over an enemy: icon, headline number, small print, colour.
function intentOf(foe) {
  const move = foe.move;
  if (!move) return { icon: '…', text: '', cls: '', sub: '' };

  if (move.k === 'atk' || move.k === 'drain') {
    const weakened = foe.weak > 0 ? 0.75 : 1;
    const perHit = Math.max(0, Math.floor((move.dmg + foe.str) * weakened));
    let sub = '';
    if (move.poisonYou) sub = ' + poison';
    else if (move.k === 'drain') sub = ' + drains';
    return {
      icon: '⚔️',
      text: perHit + (move.hits > 1 ? ' × ' + move.hits : ''),
      cls: '',
      sub: sub,
    };
  }
  if (move.k === 'def') {
    return { icon: '🛡️', text: '+' + move.block + ' Block', cls: 'def', sub: '' };
  }
  if (move.k === 'rally') {
    return {
      icon: '🛡️',
      text: '+' + move.block + ' Block, +' + move.str + ' Str',
      cls: 'def',
      sub: '',
    };
  }
  if (move.k === 'buff') {
    return { icon: '⬆️', text: '+' + move.str + ' Strength', cls: 'buff', sub: '' };
  }
  if (move.k === 'hex') {
    const parts = [];
    if (move.weak) parts.push(move.weak + ' Weak');
    if (move.vuln) parts.push(move.vuln + ' Vuln');
    return { icon: '🌀', text: 'Hex', cls: 'buff', sub: parts.join(', ') };
  }
  return { icon: '…', text: '', cls: '', sub: '' };
}

function startCombat(type) {
  const foeIds = pickEncounter(G.rng, G.floor, type);
  const combat = {
    type: type,
    foes: foeIds.map(makeFoe),
    turn: 0,
    busy: false,
    over: false,
    hand: [],
    drawPile: shuffle(G.deck.map((card) => Object.assign({}, card))),
    discard: [],
    exhaustPile: [],
    energy: 0,
    maxEnergy: 3 + (hasRelic('lantern') ? 1 : 0),
    block: 0,
    str: hasRelic('whetstone') ? 1 : 0,
    vuln: 0,
    weak: 0,
    poison: 0,
    powers: {
      thorns: 0,
      poisonAura: 0,
      drawPlus: 0,
      blockPlus: 0,
      regen: 0,
      strPerTurn: 0,
    },
    extraTurn: false,
    selected: -1,
    potionSel: -1,
  };
  G.combat = combat;

  // Opening relic effects, applied before the first draw.
  if (hasRelic('emberheart')) combat.block += 6;
  if (hasRelic('anchor')) combat.block += 10;
  for (const foe of combat.foes) {
    if (hasRelic('thornseed')) foe.poison += 3;
    if (hasRelic('magnet')) foe.vuln += 1;
    foeMove(foe);
  }

  G.screen = 'combat';
  G.log = [];
  if (type === 'boss') logLine('Vesskar, the Ember Warden, bars the summit!');
  else if (type === 'elite') logLine('An elite guardian blocks the way!');
  else logLine('Enemies approach!');

  startPlayerTurn(true);
  UI.banner(type === 'boss' ? '👑 THE WARDEN' : '⚔️ BATTLE');
}

// Draw up to the hand limit, reshuffling the discard when the pile runs
// dry mid-draw (a staple of the genre, and quietly generous).
function drawCards(count) {
  const combat = G.combat;
  for (let drawn = 0; drawn < count; drawn++) {
    if (combat.hand.length >= 10) return;
    if (!combat.drawPile.length) {
      if (!combat.discard.length) return;
      combat.drawPile = shuffle(combat.discard);
      combat.discard = [];
    }
    combat.hand.push(combat.drawPile.pop());
  }
}

function startPlayerTurn(first) {
  const combat = G.combat;
  if (!combat || combat.over) return;
  combat.turn++;
  G.stats.turns++;

  if (!first) {
    // Block expires (Ironbark keeps half); debuffs tick down; poison
    // ticks through Block and can end the run before you act.
    combat.block = hasRelic('ironbark') ? Math.floor(combat.block / 2) : 0;
    if (combat.vuln > 0) combat.vuln--;
    if (combat.weak > 0) combat.weak--;
    if (combat.poison > 0) {
      hurtPlayer(combat.poison, true);
      combat.poison--;
      if (checkDefeat()) return;
    }
  }

  combat.energy = combat.maxEnergy +
    (hasRelic('hourglass') && combat.turn % 3 === 0 ? 2 : 0);
  combat.str += combat.powers.strPerTurn;
  if (combat.powers.blockPlus) combat.block += combat.powers.blockPlus;
  if (combat.powers.regen) heal(combat.powers.regen);
  if (combat.powers.poisonAura) {
    for (const foe of combat.foes) {
      if (!foe.dead) foe.poison += combat.powers.poisonAura;
    }
  }

  let drawCount = 5 + combat.powers.drawPlus + (hasRelic('snakeeye') ? 1 : 0);
  if (first && hasRelic('tidepearl')) drawCount += 1;
  drawCards(drawCount);

  combat.selected = -1;
  combat.potionSel = -1;
  combat.busy = false;
  render();
}

// Damage into the hero, Block first unless told to ignore it (poison).
function hurtPlayer(raw, ignoreBlock) {
  const combat = G.combat;
  let remaining = raw;
  if (!ignoreBlock && combat.block > 0) {
    const absorbed = Math.min(combat.block, remaining);
    combat.block -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) {
      Sfx.block();
      UI.floatAt('#hero-fighter', '🛡️ ' + absorbed, '#bfe3ff');
    }
  }
  if (remaining > 0) {
    G.hp -= remaining;
    Sfx.hurt();
    UI.floatAt('#hero-fighter', '-' + remaining, '#ff8a7a');
    UI.shake('#hero-fighter');
  }
  return remaining;
}

function checkDefeat() {
  if (G.hp > 0) return false;
  G.hp = 0;
  G.combat.over = true;
  G.screen = 'defeat';
  Sfx.defeat();
  render();
  return true;
}

// Damage into one foe, with its Block soaking first; handles the kill.
function damageFoe(foe, raw, index) {
  if (foe.dead) return;
  let remaining = Math.max(0, raw);
  if (foe.block > 0) {
    const absorbed = Math.min(foe.block, remaining);
    foe.block -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) {
      UI.floatAt('#foe-' + index, '🛡️ ' + absorbed, '#bfe3ff');
    }
  }
  foe.hp -= remaining;
  if (remaining > 0) {
    UI.floatAt(
      '#foe-' + index,
      '-' + remaining,
      remaining >= 18 ? '#ffd23e' : '#fff3d6',
    );
    UI.shake('#foe-' + index);
  }
  if (foe.hp <= 0 && !foe.dead) {
    foe.hp = 0;
    foe.dead = true;
    G.stats.kills++;
    Sfx.death();
    logLine(foe.name + ' is destroyed!');
    UI.floatAt('#foe-' + index, '💀', '#ffb3b5');
  }
}

// The hero's damage formula: Strength adds, Weak shaves a quarter,
// Vulnerable on the target adds half. Order matters, keep it so.
function playerHitDamage(base, foe) {
  let dmg = base + G.combat.str;
  if (G.combat.weak > 0) dmg = Math.floor(dmg * 0.75);
  if (foe.vuln > 0) dmg = Math.floor(dmg * 1.5);
  return Math.max(0, dmg);
}

// Play the hand card at `handIdx`. Targeted cards called without a
// living target simply arm the targeting cursor instead of resolving.
async function playCard(handIdx, targetIdx) {
  const combat = G.combat;
  if (!combat || combat.busy || combat.over) return;
  const inst = combat.hand[handIdx];
  if (!inst) return;
  const def = cardDef(inst);

  if (def.cost > combat.energy) {
    UI.floatAt('#energy', 'Not enough Energy!', '#ffb3b5');
    return;
  }
  const needsTarget = def.target === 'foe';
  const targetAlive = targetIdx != null &&
    combat.foes[targetIdx] && !combat.foes[targetIdx].dead;
  if (needsTarget && !targetAlive) {
    combat.selected = handIdx;
    combat.potionSel = -1;
    render();
    return;
  }

  combat.busy = true;
  combat.selected = -1;
  combat.energy -= def.cost;
  G.stats.cards++;
  combat.hand.splice(handIdx, 1);
  Sfx.card();
  UI.lunge('#hero-fighter');
  logLine('You play ' + def.name + '.');
  render();
  await sleep(190);

  // Self-side effects resolve before anything hits an enemy, so e.g.
  // Entrench doubles Block before a Bulwark Slam in the same hand reads it.
  if (def.special === 'doubleBlock') combat.block *= 2;
  if (def.special === 'extraTurn') combat.extraTurn = true;
  if (def.special === 'upgradeHand') {
    for (const card of combat.hand) card.up = true;
  }
  if (def.block) combat.block += def.block;
  if (def.energy) combat.energy += def.energy;
  if (def.heal) {
    heal(def.heal);
    Sfx.heal();
    UI.floatAt('#hero-fighter', '+' + def.heal + ' HP', '#9fe8bb');
  }
  if (def.power) {
    for (const [key, value] of Object.entries(def.power)) {
      if (key === 'str') combat.str += value;
      else combat.powers[key] = (combat.powers[key] || 0) + value;
    }
    Sfx.power();
  }
  if (def.draw) drawCards(def.draw);

  let targetIndexes = [];
  if (def.target === 'all') {
    targetIndexes = combat.foes
      .map((foe, i) => i)
      .filter((i) => !combat.foes[i].dead);
  } else if (def.target === 'foe') {
    targetIndexes = [targetIdx];
  }

  for (const ti of targetIndexes) {
    const foe = combat.foes[ti];

    if (def.special === 'doublePoison') {
      foe.poison *= 2;
      Sfx.poison();
      UI.floatAt('#foe-' + ti, '☠️ ×2', '#b6f09a');
    }
    if (def.special === 'poisonBurst' || def.special === 'poisonBurst3') {
      const multiplier = def.special === 'poisonBurst3' ? 3 : 2;
      const burst = foe.poison * multiplier;
      foe.poison = 0;
      Sfx.bigHit();
      damageFoe(foe, burst, ti);
    }

    const strikes = def.dmg || def.special === 'blockDmg' ||
      def.special === 'blockDmgPlus';
    if (strikes) {
      const hitCount = def.hits || 1;
      for (let hit = 0; hit < hitCount; hit++) {
        let base = def.dmg || 0;
        if (def.special === 'blockDmg') base = combat.block;
        if (def.special === 'blockDmgPlus') base = combat.block + 6;
        if (def.special === 'execute' && foe.vuln > 0) base *= 2;
        const dmg = playerHitDamage(base, foe);
        if (dmg >= 18) Sfx.bigHit();
        else Sfx.hit();
        damageFoe(foe, dmg, ti);
        render();
        await sleep(170);
        if (foe.dead) break;
      }
    }

    if (!foe.dead) {
      if (def.poison) {
        foe.poison += def.poison;
        Sfx.poison();
        UI.floatAt('#foe-' + ti, '☠️ +' + def.poison, '#b6f09a');
      }
      if (def.vuln) foe.vuln += def.vuln;
      if (def.weak) foe.weak += def.weak;
    }
  }

  // Powers and exhaust cards leave the deck for the rest of the fight.
  if (def.type === 'power' || def.exhaust) combat.exhaustPile.push(inst);
  else combat.discard.push(inst);

  combat.busy = false;
  render();
  checkCombatWin();
}

// When the last foe falls, roll the spoils: gold, a 1-of-3 draft, maybe
// a potion, and a relic from elites (or the Warden, for the victory lap).
function checkCombatWin() {
  const combat = G.combat;
  if (!combat || combat.over) return false;
  if (combat.foes.some((foe) => !foe.dead)) return false;
  combat.over = true;

  const isElite = combat.type === 'elite';
  const isBoss = combat.type === 'boss';
  if (isElite) G.stats.elites++;
  if (hasRelic('bloodvial')) heal(3);
  if (isElite && hasRelic('vialbelt')) gainPotion();

  let gold = isBoss ? 0 : ri(14, 26) + G.floor * 2 + (isElite ? 35 : 0);
  if (hasRelic('goldtooth')) gold = Math.round(gold * 1.5);

  const draft = [];
  const offered = new Set();
  while (draft.length < 3) {
    const id = randomCardId(isElite || isBoss);
    if (!offered.has(id)) {
      offered.add(id);
      draft.push(id);
    }
  }

  G.reward = {
    gold: gold,
    cards: draft,
    potion: (!isBoss && G.rng() < 0.42) ? pick(Object.keys(POTIONS)) : null,
    relic: (isElite || isBoss) ? randomRelic() : null,
    from: combat.type,
  };
  Sfx.victory();
  setTimeout(() => {
    G.screen = isBoss ? 'victory' : 'reward';
    render();
  }, 650);
  render();
  return true;
}

// Take the spoils (and the drafted card, unless skipped) and climb on.
function claimReward(cardId) {
  const reward = G.reward;
  if (!reward) return;
  if (reward.gold) {
    G.gold += reward.gold;
    G.stats.gold += reward.gold;
    Sfx.gold();
  }
  if (reward.relic) gainRelic(reward.relic);
  if (reward.potion) gainPotion(reward.potion);
  if (cardId) G.deck.push({ id: cardId, up: false });
  G.reward = null;
  backToMap();
}

// Potions are free actions; foe-targeted ones arm the cursor first,
// exactly like targeted cards.
async function usePotion(slot, targetIdx) {
  const combat = G.combat;
  if (!combat || combat.busy || combat.over) return;
  const id = G.potions[slot];
  if (!id) return;
  const def = POTIONS[id];

  const targetAlive = targetIdx != null &&
    combat.foes[targetIdx] && !combat.foes[targetIdx].dead;
  if (def.target === 'foe' && !targetAlive) {
    combat.potionSel = slot;
    combat.selected = -1;
    render();
    return;
  }

  G.potions[slot] = null;
  combat.potionSel = -1;
  combat.busy = true;
  logLine('You use ' + def.name + '.');
  Sfx.power();
  render();
  await sleep(200);

  switch (id) {
    case 'fire':
      Sfx.bigHit();
      damageFoe(combat.foes[targetIdx], 20, targetIdx);
      break;
    case 'poison':
      combat.foes[targetIdx].poison += 8;
      Sfx.poison();
      break;
    case 'block':
      combat.block += 12;
      break;
    case 'energy':
      combat.energy += 2;
      break;
    case 'swift':
      drawCards(3);
      break;
    case 'heal':
      heal(15);
      Sfx.heal();
      break;
    case 'strength':
      combat.str += 2;
      break;
  }

  combat.busy = false;
  render();
  checkCombatWin();
}

// End the hero's turn: hand goes to the discard, then each living foe
// takes its telegraphed move in order (poison first, through Block),
// and finally a fresh hero turn begins. Time Warp skips the enemy phase.
async function endTurn() {
  const combat = G.combat;
  if (!combat || combat.busy || combat.over) return;
  combat.busy = true;
  combat.selected = -1;
  combat.potionSel = -1;
  combat.discard.push(...combat.hand);
  combat.hand = [];
  render();

  if (combat.extraTurn) {
    combat.extraTurn = false;
    UI.banner('⏳ TIME WARP');
    Sfx.turn();
    await sleep(500);
    startPlayerTurn(false);
    return;
  }

  UI.banner('🌙 ENEMY TURN');
  await sleep(560);

  for (let i = 0; i < combat.foes.length; i++) {
    const foe = combat.foes[i];
    if (foe.dead) continue;
    foe.block = 0;

    // Poison ticks before the foe acts, and ignores Block entirely.
    if (foe.poison > 0) {
      foe.hp -= foe.poison;
      Sfx.poison();
      UI.floatAt('#foe-' + i, '☠️ -' + foe.poison, '#b6f09a');
      foe.poison--;
      render();
      await sleep(380);
      if (foe.hp <= 0) {
        foe.hp = 0;
        foe.dead = true;
        G.stats.kills++;
        Sfx.death();
        logLine(foe.name + ' succumbs to poison!');
        render();
        if (checkCombatWin()) return;
        continue;
      }
    }

    const move = foe.move;
    UI.lunge('#foe-' + i);
    await sleep(240);

    if (move.k === 'atk' || move.k === 'drain') {
      const hitCount = move.hits || 1;
      for (let hit = 0; hit < hitCount; hit++) {
        let dmg = move.dmg + foe.str;
        if (foe.weak > 0) dmg = Math.floor(dmg * 0.75);
        if (combat.vuln > 0) dmg = Math.floor(dmg * 1.5);
        Sfx.hit();
        hurtPlayer(Math.max(0, dmg));
        if (combat.powers.thorns > 0) {
          damageFoe(foe, combat.powers.thorns, i);
        }
        render();
        await sleep(300);
        if (checkDefeat()) return;
        if (foe.dead) break;
      }
      if (!foe.dead && move.poisonYou) {
        combat.poison += move.poisonYou;
        logLine('You are poisoned (' + move.poisonYou + ')!');
      }
      if (!foe.dead && move.k === 'drain') {
        foe.hp = Math.min(foe.maxHp, foe.hp + move.heal);
        UI.floatAt('#foe-' + i, '+' + move.heal, '#9fe8bb');
      }
    } else if (move.k === 'def') {
      foe.block += move.block;
      Sfx.block();
    } else if (move.k === 'rally') {
      foe.block += move.block;
      foe.str += move.str;
      Sfx.power();
    } else if (move.k === 'buff') {
      foe.str += move.str;
      Sfx.power();
      UI.floatAt('#foe-' + i, '⬆️ +Str', '#e2d8ff');
    } else if (move.k === 'hex') {
      if (move.weak) combat.weak += move.weak;
      if (move.vuln) combat.vuln += move.vuln;
      Sfx.poison();
      UI.floatAt('#hero-fighter', '🌀 Hexed!', '#e2d8ff');
      logLine(foe.name + ' hexes you!');
    }

    if (foe.vuln > 0) foe.vuln--;
    if (foe.weak > 0) foe.weak--;
    foeMove(foe);
    render();
    if (checkCombatWin()) return;
    await sleep(260);
  }

  UI.banner('☀️ YOUR TURN');
  Sfx.turn();
  await sleep(420);
  startPlayerTurn(false);
}
