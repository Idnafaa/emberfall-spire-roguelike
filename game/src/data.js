// Emberfall Spire — static game data.
//
// This module is pure tables: heroes, the card pool, relics, potions,
// mystery-room events and map node flavours. Nothing here runs logic;
// engine.js reads the effect fields (dmg, block, poison, ...) and applies
// them, render.js turns the same rows into DOM.
//
// Card targeting vocabulary used below:
//   'foe'  -> the player picks one living enemy
//   'all'  -> every living enemy at once
//   'self' -> no target choice, resolves on the hero
// Every card also carries an `up` patch: when the card is upgraded, those
// fields override the base ones and a '+' joins the printed name.

// ---------------------------------------------------------------- potions
const POTIONS = {
  strength: {
    art: '💪',
    name: 'Might Elixir',
    target: 'self',
    text: 'Gain <b>2</b> Strength for this combat.',
  },
  heal: {
    art: '🍶',
    name: 'Healing Draught',
    target: 'self',
    text: 'Restore <b>15</b> HP.',
  },
  swift: {
    art: '💨',
    name: 'Swift Potion',
    target: 'self',
    text: 'Draw <b>3</b> cards right away.',
  },
  poison: {
    art: '☠️',
    name: 'Venom Flask',
    target: 'foe',
    text: 'Splash <b>8</b> Poison onto an enemy.',
  },
  energy: {
    art: '⚡',
    name: 'Spark Potion',
    target: 'self',
    text: 'Gain <b>2</b> Energy this turn.',
  },
  block: {
    art: '🪨',
    name: 'Stone Potion',
    target: 'self',
    text: 'Gain <b>12</b> Block.',
  },
  fire: {
    art: '🧨',
    name: 'Fire Potion',
    target: 'foe',
    text: 'Hurl it: <b>20</b> damage to an enemy.',
  },
};

// ----------------------------------------------------------------- relics
const RELICS = {
  mirror:    { art: '🪞', name: 'Mirror Shard',
               text: 'A random card in your deck is duplicated.' },
  vialbelt:  { art: '🧪', name: 'Alchemist Belt',
               text: 'Elite victories also drop a random potion.' },
  crown:     { art: '👑', name: 'Ember Crown',
               text: '+<b>12</b> Max HP, and heal <b>12</b> right now.' },
  boots:     { art: '🥾', name: 'Seven-League Boots',
               text: 'Resting heals <b>50%</b> more.' },
  magnet:    { art: '🧲', name: 'Lodestone',
               text: 'Enemies begin combat with <b>1</b> Vulnerable.' },
  hourglass: { art: '⌛', name: 'Cracked Hourglass',
               text: 'Every 3rd turn grants <b>2</b> bonus Energy.' },
  anchor:    { art: '⚓', name: 'Sunken Anchor',
               text: 'Begin each combat with <b>10</b> Block.' },
  snakeeye:  { art: '👁️', name: 'Snake Eye',
               text: 'Draw <b>1</b> extra card every turn.' },
  bloodvial: { art: '🩸', name: 'Blood Vial',
               text: 'After each battle, heal <b>3</b> HP.' },
  goldtooth: { art: '🦷', name: 'Gold Tooth',
               text: 'Battles pay <b>50%</b> extra Gold.' },
  ironbark:  { art: '🪵', name: 'Ironbark Charm',
               text: 'Block halves between turns instead of expiring.' },
  whetstone: { art: '🪨', name: 'Whetstone',
               text: 'Begin each combat with <b>1</b> Strength.' },
  lantern:   { art: '🏮', name: 'Soul Lantern',
               text: '<b>1</b> extra Energy every turn.' },
  tidepearl: { art: '🫧', name: 'Tide Pearl',
               text: 'Draw <b>1</b> extra card on your first turn.' },
  thornseed: { art: '🌰', name: 'Thornseed',
               text: 'Combat start: <b>3</b> Poison on ALL enemies.' },
  emberheart:{ art: '❤️‍🔥', name: 'Emberheart',
               text: 'Begin each combat with <b>6</b> Block.' },
};

// ----------------------------------------------------------------- heroes
const HEROES = [
  {
    id: 'knight',
    art: 'knight',
    name: 'Ser Brannock',
    role: 'Ember Knight',
    hp: 78,
    gold: 99,
    relic: 'emberheart',
    blurb: 'Sworn blade of the Ashen Order: honest strikes, a heavy guard, ' +
           'and a temper that can turn Block itself into damage.',
    deck: ['strike', 'strike', 'strike', 'strike',
           'guard', 'guard', 'guard', 'guard', 'bash', 'kindle'],
  },
  {
    id: 'witch',
    art: 'witch',
    name: 'Mirela Thorne',
    role: 'Thorn Witch',
    hp: 66,
    gold: 99,
    relic: 'thornseed',
    blurb: 'She tends a garden of poison and spite, stacking venom and ' +
           'weakening brutes while the thorns finish the job.',
    deck: ['strike', 'strike', 'strike', 'guard', 'guard', 'guard',
           'venomdart', 'venomdart', 'thornlash', 'hex'],
  },
  {
    id: 'oracle',
    art: 'oracle',
    name: 'Yuna of the Tide',
    role: 'Tide Oracle',
    hp: 70,
    gold: 99,
    relic: 'tidepearl',
    blurb: 'She reads a fight three turns before it happens: deep draws, ' +
           'banked Energy, and whole rooms drowned at once.',
    deck: ['strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'guard',
           'wave', 'insight', 'surge'],
  },
];

// ------------------------------------------------------------------ cards
// Starter cards first (the ones heroes begin with), then the draft pool
// in common / uncommon / rare bands.
const CARDS = {
  surge: {
    name: 'Surge', art: '⚡', cost: 0, type: 'skill', rarity: 'starter',
    target: 'self', energy: 1, block: 3,
    text: 'Gain <b>1</b> Energy and <b>3</b> Block.',
    up: { block: 6, text: 'Gain <b>1</b> Energy and <b>6</b> Block.' },
  },
  insight: {
    name: 'Insight', art: '🔮', cost: 0, type: 'skill', rarity: 'starter',
    target: 'self', draw: 2, exhaust: true,
    text: 'Draw <b>2</b> cards. Exhaust.',
    up: { draw: 3, text: 'Draw <b>3</b> cards. Exhaust.' },
  },
  wave: {
    name: 'Tidal Wave', art: '🌊', cost: 1, type: 'attack', rarity: 'starter',
    target: 'all', dmg: 5,
    text: 'Deal <b>5</b> damage to ALL enemies.',
    up: { dmg: 8, text: 'Deal <b>8</b> damage to ALL enemies.' },
  },
  hex: {
    name: 'Withering Hex', art: '🕯️', cost: 1, type: 'skill', rarity: 'starter',
    target: 'foe', weak: 2, vuln: 1,
    text: 'Inflict <b>2</b> Weak and <b>1</b> Vulnerable.',
    up: { weak: 3, vuln: 2, text: 'Inflict <b>3</b> Weak and <b>2</b> Vulnerable.' },
  },
  thornlash: {
    name: 'Thorn Lash', art: '🌿', cost: 1, type: 'attack', rarity: 'starter',
    target: 'foe', dmg: 5, weak: 1,
    text: 'Deal <b>5</b> damage and apply <b>1</b> Weak.',
    up: { dmg: 8, weak: 2, text: 'Deal <b>8</b> damage and apply <b>2</b> Weak.' },
  },
  venomdart: {
    name: 'Venom Dart', art: '🎯', cost: 1, type: 'attack', rarity: 'starter',
    target: 'foe', dmg: 4, poison: 3,
    text: 'Deal <b>4</b> damage and apply <b>3</b> Poison.',
    up: { dmg: 6, poison: 5, text: 'Deal <b>6</b> damage and apply <b>5</b> Poison.' },
  },
  kindle: {
    name: 'Kindle', art: '🔥', cost: 0, type: 'skill', rarity: 'starter',
    target: 'self', energy: 1, exhaust: true,
    text: 'Gain <b>1</b> Energy. Exhaust.',
    up: { draw: 1, text: 'Gain <b>1</b> Energy and draw <b>1</b> card. Exhaust.' },
  },
  bash: {
    name: 'Shield Bash', art: '🔨', cost: 2, type: 'attack', rarity: 'starter',
    target: 'foe', dmg: 8, vuln: 2,
    text: 'Deal <b>8</b> damage and apply <b>2</b> Vulnerable.',
    up: { dmg: 11, vuln: 3, text: 'Deal <b>11</b> damage and apply <b>3</b> Vulnerable.' },
  },
  guard: {
    name: 'Guard', art: '🛡️', cost: 1, type: 'skill', rarity: 'starter',
    target: 'self', block: 5,
    text: 'Gain <b>5</b> Block.',
    up: { block: 8, text: 'Gain <b>8</b> Block.' },
  },
  strike: {
    name: 'Strike', art: '🗡️', cost: 1, type: 'attack', rarity: 'starter',
    target: 'foe', dmg: 6,
    text: 'Deal <b>6</b> damage.',
    up: { dmg: 9, text: 'Deal <b>9</b> damage.' },
  },

  trip: {
    name: 'Tripwire', art: '🪤', cost: 0, type: 'skill', rarity: 'common',
    target: 'foe', weak: 2, exhaust: true,
    text: 'Apply <b>2</b> Weak. Exhaust.',
    up: { weak: 3, draw: 1, text: 'Apply <b>3</b> Weak and draw <b>1</b> card. Exhaust.' },
  },
  heavy: {
    name: 'Overhead Chop', art: '⚔️', cost: 2, type: 'attack', rarity: 'common',
    target: 'foe', dmg: 16,
    text: 'Deal <b>16</b> damage.',
    up: { dmg: 22, text: 'Deal <b>22</b> damage.' },
  },
  rally: {
    name: 'Rally', art: '📯', cost: 1, type: 'skill', rarity: 'common',
    target: 'self', draw: 2, block: 4,
    text: 'Draw <b>2</b> cards and gain <b>4</b> Block.',
    up: { draw: 3, block: 6, text: 'Draw <b>3</b> cards and gain <b>6</b> Block.' },
  },
  poisoncloud: {
    name: 'Poison Cloud', art: '☁️', cost: 2, type: 'skill', rarity: 'common',
    target: 'all', poison: 4,
    text: 'Apply <b>4</b> Poison to ALL enemies.',
    up: { poison: 7, text: 'Apply <b>7</b> Poison to ALL enemies.' },
  },
  drain: {
    name: 'Leech Kiss', art: '🦇', cost: 1, type: 'attack', rarity: 'common',
    target: 'foe', dmg: 6, heal: 3,
    text: 'Deal <b>6</b> damage and heal <b>3</b> HP.',
    up: { dmg: 9, heal: 5, text: 'Deal <b>9</b> damage and heal <b>5</b> HP.' },
  },
  emberbolt: {
    name: 'Ember Bolt', art: '☄️', cost: 1, type: 'attack', rarity: 'common',
    target: 'foe', dmg: 9,
    text: 'Deal <b>9</b> damage.',
    up: { dmg: 13, text: 'Deal <b>13</b> damage.' },
  },
  quickstep: {
    name: 'Quickstep', art: '👢', cost: 0, type: 'skill', rarity: 'common',
    target: 'self', block: 4, draw: 1,
    text: 'Gain <b>4</b> Block and draw <b>1</b> card.',
    up: { block: 7, text: 'Gain <b>7</b> Block and draw <b>1</b> card.' },
  },
  ironwall: {
    name: 'Iron Wall', art: '🧱', cost: 2, type: 'skill', rarity: 'common',
    target: 'self', block: 14,
    text: 'Gain <b>14</b> Block.',
    up: { block: 19, text: 'Gain <b>19</b> Block.' },
  },
  twin: {
    name: 'Twin Fangs', art: '🐍', cost: 1, type: 'attack', rarity: 'common',
    target: 'foe', dmg: 4, hits: 2,
    text: 'Deal <b>4</b> damage twice.',
    up: { dmg: 6, text: 'Deal <b>6</b> damage twice.' },
  },
  cleave: {
    name: 'Cleave', art: '🪓', cost: 1, type: 'attack', rarity: 'common',
    target: 'all', dmg: 7,
    text: 'Deal <b>7</b> damage to ALL enemies.',
    up: { dmg: 10, text: 'Deal <b>10</b> damage to ALL enemies.' },
  },

  aegis: {
    name: 'Aegis of Dawn', art: '🌅', cost: 2, type: 'power', rarity: 'uncommon',
    target: 'self', power: { blockPlus: 4 },
    text: 'At each turn start, gain <b>4</b> Block.',
    up: { power: { blockPlus: 6 }, text: 'At each turn start, gain <b>6</b> Block.' },
  },
  foresight: {
    name: 'Foresight', art: '👁️', cost: 1, type: 'power', rarity: 'uncommon',
    target: 'self', power: { drawPlus: 1 },
    text: 'Draw <b>1</b> extra card each turn.',
    up: { cost: 0, text: 'Draw <b>1</b> extra card each turn.' },
  },
  venomgland: {
    name: 'Venom Gland', art: '🫧', cost: 1, type: 'power', rarity: 'uncommon',
    target: 'self', power: { poisonAura: 2 },
    text: 'At each turn start, apply <b>2</b> Poison to ALL enemies.',
    up: { power: { poisonAura: 3 },
          text: 'At each turn start, apply <b>3</b> Poison to ALL enemies.' },
  },
  thornmail: {
    name: 'Thornmail', art: '🌵', cost: 1, type: 'power', rarity: 'uncommon',
    target: 'self', power: { thorns: 3 },
    text: 'Attackers take <b>3</b> damage back.',
    up: { power: { thorns: 5 }, text: 'Attackers take <b>5</b> damage back.' },
  },
  warcry: {
    name: 'War Cry', art: '🦁', cost: 1, type: 'power', rarity: 'uncommon',
    target: 'self', power: { str: 2 },
    text: 'Gain <b>2</b> Strength for this combat.',
    up: { power: { str: 3 }, text: 'Gain <b>3</b> Strength for this combat.' },
  },
  battletrance: {
    name: 'Battle Trance', art: '🧠', cost: 0, type: 'skill', rarity: 'uncommon',
    target: 'self', draw: 3, exhaust: true,
    text: 'Draw <b>3</b> cards. Exhaust.',
    up: { draw: 4, text: 'Draw <b>4</b> cards. Exhaust.' },
  },
  secondwind: {
    name: 'Second Wind', art: '🍃', cost: 1, type: 'skill', rarity: 'uncommon',
    target: 'self', heal: 7, exhaust: true,
    text: 'Heal <b>7</b> HP. Exhaust.',
    up: { heal: 11, text: 'Heal <b>11</b> HP. Exhaust.' },
  },
  execution: {
    name: 'Execution', art: '🪓', cost: 2, type: 'attack', rarity: 'uncommon',
    target: 'foe', dmg: 12, special: 'execute',
    text: 'Deal <b>12</b> damage, doubled against Vulnerable foes.',
    up: { dmg: 16, text: 'Deal <b>16</b> damage, doubled against Vulnerable foes.' },
  },
  catalyst: {
    name: 'Catalyst', art: '🧪', cost: 1, type: 'skill', rarity: 'uncommon',
    target: 'foe', special: 'doublePoison', exhaust: true,
    text: "Double one enemy's Poison. Exhaust.",
    up: { exhaust: false, text: "Double one enemy's Poison." },
  },
  entrench: {
    name: 'Entrench', art: '⛏️', cost: 1, type: 'skill', rarity: 'uncommon',
    target: 'self', special: 'doubleBlock',
    text: 'Double your current Block.',
    up: { cost: 0, text: 'Double your current Block.' },
  },
  bulwark: {
    name: 'Bulwark Slam', art: '🏰', cost: 1, type: 'attack', rarity: 'uncommon',
    target: 'foe', special: 'blockDmg',
    text: 'Deal damage equal to your Block.',
    up: { special: 'blockDmgPlus',
          text: 'Deal damage equal to your Block <b>+6</b>.' },
  },
  whirlwind: {
    name: 'Whirlwind', art: '🌪️', cost: 2, type: 'attack', rarity: 'uncommon',
    target: 'all', dmg: 9, hits: 2,
    text: 'Deal <b>9</b> damage to ALL enemies, twice.',
    up: { dmg: 12, text: 'Deal <b>12</b> damage to ALL enemies, twice.' },
  },

  phoenix: {
    name: 'Phoenix Heart', art: '🪶', cost: 2, type: 'power', rarity: 'rare',
    target: 'self', power: { regen: 4 },
    text: 'Heal <b>4</b> HP at each turn start.',
    up: { power: { regen: 6 }, text: 'Heal <b>6</b> HP at each turn start.' },
  },
  omnislash: {
    name: 'Omnislash', art: '💫', cost: 3, type: 'attack', rarity: 'rare',
    target: 'all', dmg: 7, hits: 3,
    text: 'Deal <b>7</b> damage to ALL enemies, three times.',
    up: { dmg: 10, text: 'Deal <b>10</b> damage to ALL enemies, three times.' },
  },
  corpseburst: {
    name: 'Corpse Burst', art: '💀', cost: 2, type: 'attack', rarity: 'rare',
    target: 'foe', special: 'poisonBurst',
    text: "Deal <b>twice</b> the target's Poison as damage, then remove it.",
    up: { special: 'poisonBurst3',
          text: "Deal <b>three times</b> the target's Poison as damage, then remove it." },
  },
  demonform: {
    name: 'Ember Form', art: '👹', cost: 3, type: 'power', rarity: 'rare',
    target: 'self', power: { strPerTurn: 2 },
    text: 'Gain <b>2</b> Strength at each turn start.',
    up: { power: { strPerTurn: 3 },
          text: 'Gain <b>3</b> Strength at each turn start.' },
  },
  apotheosis: {
    name: 'Apotheosis', art: '✨', cost: 2, type: 'skill', rarity: 'rare',
    target: 'self', special: 'upgradeHand', exhaust: true,
    text: 'Upgrade ALL cards in your hand for this combat. Exhaust.',
    up: { cost: 1,
          text: 'Upgrade ALL cards in your hand for this combat. Exhaust.' },
  },
  timewarp: {
    name: 'Time Warp', art: '⏳', cost: 2, type: 'skill', rarity: 'rare',
    target: 'self', special: 'extraTurn', exhaust: true,
    text: 'Take another turn after this one. Exhaust.',
    up: { cost: 1, text: 'Take another turn after this one. Exhaust.' },
  },
  dragonsbreath: {
    name: "Dragon's Breath", art: '🐉', cost: 3, type: 'attack', rarity: 'rare',
    target: 'foe', dmg: 30,
    text: 'Deal <b>30</b> damage.',
    up: { dmg: 40, text: 'Deal <b>40</b> damage.' },
  },
  firestorm: {
    name: 'Firestorm', art: '🌋', cost: 3, type: 'attack', rarity: 'rare',
    target: 'all', dmg: 18, vuln: 1,
    text: 'Deal <b>18</b> damage to ALL enemies and apply <b>1</b> Vulnerable.',
    up: { dmg: 24, vuln: 2,
          text: 'Deal <b>24</b> damage to ALL enemies and apply <b>2</b> Vulnerable.' },
  },
};

// ----------------------------------------------------------------- events
// Mystery rooms. `fx` names are dispatched by engine.js eventChoice();
// `needGold` gates a choice on the purse and is deducted up front.
const EVENTS = [
  {
    id: 'altar', art: '🩸', title: 'Altar of Thorns',
    body: 'Thorns have grown through the stone in the shape of an open ' +
          'hand, palm up, patient as winter.',
    choices: [
      { label: 'Give blood', sub: 'Lose 10 HP, gain +6 Max HP', fx: 'eventBlood' },
      { label: 'Pray', sub: 'Heal 12 HP', fx: 'eventPray' },
      { label: 'Leave', sub: 'Nothing happens', fx: 'eventLeave' },
    ],
  },
  {
    id: 'merchant', art: '🧙', title: 'The Masked Peddler',
    body: '"Potions, climber? Fresh from the lower floors. ' +
          'No refunds, and certainly no questions."',
    choices: [
      { label: 'Buy two potions — 40 Gold', sub: 'Fill your potion belt',
        needGold: 40, fx: 'eventPotions' },
      { label: 'Ask about the Spire', sub: 'Heal 6 HP and learn nothing',
        fx: 'eventSmallHeal' },
      { label: 'Leave', sub: 'Nothing happens', fx: 'eventLeave' },
    ],
  },
  {
    id: 'library', art: '📚', title: 'Drowned Library',
    body: 'Books drift in black water, turning their own pages. ' +
          'One of them, unmistakably, is reading you back.',
    choices: [
      { label: 'Read the black book', sub: 'Lose 8 HP, gain a rare card',
        fx: 'eventRareCard' },
      { label: 'Skim the margins', sub: 'Gain an uncommon card',
        fx: 'eventUncommonCard' },
      { label: 'Leave', sub: 'Nothing happens', fx: 'eventLeave' },
    ],
  },
  {
    id: 'forge', art: '⚒️', title: 'Abandoned Forge',
    body: 'The coals are still warm; whoever worked here left in a hurry, ' +
          'or was taken. Your cards hum beside the anvil.',
    choices: [
      { label: 'Reforge two cards', sub: 'Upgrade 2 random cards',
        fx: 'eventUpgrade2' },
      { label: 'Melt a card down', sub: 'Remove a random Strike or Guard',
        fx: 'eventRemoveBasic' },
      { label: 'Leave', sub: 'Nothing happens', fx: 'eventLeave' },
    ],
  },
  {
    id: 'gambler', art: '🎲', title: 'The Hollow Gambler',
    body: 'A figure with dice for eyes rattles a cup at you. ' +
          '"Double or nothing, climber. The Spire loves a wager."',
    choices: [
      { label: 'Bet 60 Gold', sub: '50%: gain 140 Gold · 50%: lose the bet',
        needGold: 60, fx: 'eventGamble' },
      { label: 'Walk away', sub: 'Keep your Gold', fx: 'eventLeave' },
    ],
  },
  {
    id: 'shrine', art: '⛩️', title: 'Shrine of Cinders',
    body: 'A brazier still burns in the ruin, fed by something that never ' +
          'runs out. The offering bowl is black with old coins.',
    choices: [
      { label: 'Offer 50 Gold', sub: 'Gain a random relic',
        needGold: 50, fx: 'eventRelic' },
      { label: 'Drink the ash-water', sub: 'Heal 18 HP', fx: 'eventHeal' },
      { label: 'Leave', sub: 'Nothing happens', fx: 'eventLeave' },
    ],
  },
];

// ------------------------------------------------------------- map legend
const NODE_TYPES = {
  boss:     { art: '👑', label: 'The Warden' },
  treasure: { art: '💎', label: 'Treasure' },
  event:    { art: '❓', label: 'Mystery' },
  shop:     { art: '🛒', label: 'Shop' },
  rest:     { art: '🔥', label: 'Rest' },
  elite:    { art: '💀', label: 'Elite' },
  battle:   { art: '⚔️', label: 'Battle' },
};
