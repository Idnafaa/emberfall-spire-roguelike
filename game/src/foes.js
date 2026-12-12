// Emberfall Spire — the bestiary.
//
// Each foe is a name, a health pool, an art archetype (drawn below as
// inline SVG, so the game ships zero image files) and a move cycle.
// The engine walks the cycle in order and telegraphs the upcoming move
// as the intent badge, which is what makes combat a planning puzzle
// instead of a dice roll.
//
// Move vocabulary:
//   atk    damage (optionally several hits, optionally poisonYou)
//   drain  damage that also heals the attacker
//   def    gain Block
//   rally  gain Block and Strength together
//   buff   gain Strength
//   hex    inflict Weak / Vulnerable on the hero

const FOES = {
  warden: {
    name: 'Vesskar, the Ember Warden',
    hp: 165,
    art: 'warden',
    hue: '#ff7a3c',
    boss: true,
    moves: [
      { k: 'atk', dmg: 14, hits: 2 },
      { k: 'hex', weak: 2, vuln: 2 },
      { k: 'def', block: 20 },
      { k: 'atk', dmg: 24 },
      { k: 'buff', str: 3 },
      { k: 'atk', dmg: 9, hits: 3 },
    ],
  },
  mushroom: {
    name: 'Sporecap Brute',
    hp: 36,
    art: 'mushroom',
    hue: '#ff9ecb',
    moves: [
      { k: 'atk', dmg: 9 },
      { k: 'hex', weak: 2 },
      { k: 'atk', dmg: 13 },
    ],
  },
  knight: {
    name: 'Hollow Knight',
    hp: 40,
    art: 'darkknight',
    hue: '#c9b48a',
    moves: [
      { k: 'atk', dmg: 10 },
      { k: 'def', block: 12 },
      { k: 'atk', dmg: 7, hits: 2 },
      { k: 'buff', str: 2 },
    ],
  },
  serpent: {
    name: 'Thorn Serpent',
    hp: 48,
    art: 'serpent',
    hue: '#7be3a8',
    elite: true,
    moves: [
      { k: 'atk', dmg: 8, poisonYou: 3 },
      { k: 'atk', dmg: 15 },
      { k: 'def', block: 12 },
      { k: 'buff', str: 3 },
    ],
  },
  wraith: {
    name: 'Mirror Wraith',
    hp: 44,
    art: 'wraith',
    hue: '#bfe3ff',
    elite: true,
    moves: [
      { k: 'hex', weak: 2, vuln: 1 },
      { k: 'atk', dmg: 12 },
      { k: 'drain', dmg: 9, heal: 7 },
      { k: 'atk', dmg: 6, hits: 3 },
    ],
  },
  golem: {
    name: 'Basalt Golem',
    hp: 52,
    art: 'golem',
    hue: '#8fa3bf',
    elite: true,
    moves: [
      { k: 'atk', dmg: 14 },
      { k: 'def', block: 16 },
      { k: 'rally', block: 10, str: 2 },
      { k: 'atk', dmg: 9, hits: 2 },
    ],
  },
  cultist: {
    name: 'Cinder Cultist',
    hp: 32,
    art: 'cultist',
    hue: '#f2b64b',
    moves: [
      { k: 'buff', str: 2 },
      { k: 'atk', dmg: 9 },
      { k: 'atk', dmg: 7, hits: 2 },
    ],
  },
  spider: {
    name: 'Widow Spider',
    hp: 28,
    art: 'spider',
    hue: '#5ad0c8',
    moves: [
      { k: 'atk', dmg: 7, poisonYou: 2 },
      { k: 'atk', dmg: 10 },
      { k: 'def', block: 7 },
    ],
  },
  bat: {
    name: 'Gloom Bat',
    hp: 20,
    art: 'bat',
    hue: '#9a7bff',
    moves: [
      { k: 'drain', dmg: 6, heal: 4 },
      { k: 'atk', dmg: 4, hits: 3 },
      { k: 'hex', vuln: 1 },
    ],
  },
  skeleton: {
    name: 'Lantern Skeleton',
    hp: 30,
    art: 'skeleton',
    hue: '#e8dcc0',
    moves: [
      { k: 'atk', dmg: 8 },
      { k: 'def', block: 10 },
      { k: 'atk', dmg: 11 },
    ],
  },
  imp: {
    name: 'Ash Imp',
    hp: 22,
    art: 'imp',
    hue: '#e5484d',
    moves: [
      { k: 'atk', dmg: 6, hits: 2 },
      { k: 'hex', weak: 1 },
      { k: 'atk', dmg: 9 },
    ],
  },
  slime: {
    name: 'Cinder Slime',
    hp: 26,
    art: 'slime',
    hue: '#ff8a4d',
    moves: [
      { k: 'atk', dmg: 7 },
      { k: 'atk', dmg: 5, hits: 2 },
      { k: 'def', block: 8 },
    ],
  },
};

// Weighted encounter tables per depth band. Each row is
// [ [foeId, ...group], weight ]; bigger weight, more likely room.
const ENCOUNTERS = {
  elite: [
    [['golem'], 1],
    [['wraith'], 1],
    [['serpent'], 1],
  ],
  late: [
    [['knight', 'cultist'], 3],
    [['knight', 'knight'], 2],
    [['spider', 'cultist'], 2],
    [['mushroom', 'mushroom', 'imp'], 2],
    [['skeleton', 'knight'], 3],
  ],
  mid: [
    [['cultist', 'imp'], 3],
    [['spider', 'bat'], 2],
    [['skeleton', 'skeleton'], 2],
    [['knight'], 3],
    [['mushroom', 'slime'], 2],
    [['cultist', 'cultist'], 2],
    [['spider', 'spider'], 2],
  ],
  early: [
    [['slime'], 3],
    [['imp', 'imp'], 2],
    [['skeleton'], 3],
    [['bat', 'bat'], 2],
    [['slime', 'imp'], 2],
    [['mushroom'], 2],
  ],
};

// Roll one encounter group for a floor. The boss room is always Vesskar;
// elite rooms draw from the elite table whatever the depth.
function pickEncounter(rng, floor, type) {
  if (type === 'boss') {
    return ['warden'];
  }
  let table;
  if (type === 'elite') table = ENCOUNTERS.elite;
  else if (floor <= 4) table = ENCOUNTERS.early;
  else if (floor <= 8) table = ENCOUNTERS.mid;
  else table = ENCOUNTERS.late;

  const totalWeight = table.reduce((sum, row) => sum + row[1], 0);
  let roll = rng() * totalWeight;
  for (const [group, weight] of table) {
    roll -= weight;
    if (roll <= 0) {
      return group.slice();
    }
  }
  return table[0][0].slice();
}

// ------------------------------------------------------- procedural art
// Every creature (heroes included) is a little stack of SVG shapes on a
// 200x210 canvas, assembled here at runtime. Gradient ids need a unique
// suffix per render, otherwise two fighters on screen would share defs.
let artSerial = 0;

function creatureArt(kind, size) {
  const uid = 'g' + ++artSerial;

  // Shared paint: a soft top-left highlight and a bottom shade.
  const paint = [
    '<defs>',
    `<radialGradient id="${uid}a" cx="38%" cy="30%">`,
    '<stop offset="0%" stop-color="#ffffff" stop-opacity=".55"/>',
    '<stop offset="55%" stop-color="#ffffff" stop-opacity="0"/>',
    '</radialGradient>',
    `<linearGradient id="${uid}b" x1="0" y1="0" x2="0" y2="1">`,
    '<stop offset="0%" stop-color="#000" stop-opacity="0"/>',
    '<stop offset="100%" stop-color="#000" stop-opacity=".45"/>',
    '</linearGradient>',
    '</defs>',
  ].join('');

  // A pair of glowing eyes: bright core plus a translucent halo.
  const eyePair = (leftX, rightX, y, radius, colour) => [
    `<circle cx="${leftX}" cy="${y}" r="${radius * 2.1}" fill="${colour}" opacity=".22"/>`,
    `<circle cx="${rightX}" cy="${y}" r="${radius * 2.1}" fill="${colour}" opacity=".22"/>`,
    `<circle cx="${leftX}" cy="${y}" r="${radius}" fill="${colour}"/>`,
    `<circle cx="${rightX}" cy="${y}" r="${radius}" fill="${colour}"/>`,
  ].join('');

  const shapes = {
    slime: [
      '<path d="M30 168 Q26 84 100 62 Q174 84 170 168 Q100 186 30 168Z" fill="#e06428"/>',
      `<path d="M30 168 Q26 84 100 62 Q174 84 170 168 Q100 186 30 168Z" fill="url(#${uid}a)"/>`,
      '<circle cx="66" cy="128" r="10" fill="#ffb066" opacity=".8"/>',
      '<circle cx="138" cy="146" r="7" fill="#ffb066" opacity=".7"/>',
      '<path d="M100 62 Q92 34 112 22 Q118 44 108 60Z" fill="#ff8a4d"/>',
      eyePair(76, 124, 112, 7, '#fff3c4'),
      '<path d="M82 140 Q100 152 118 140" stroke="#7a2c08" stroke-width="5" fill="none" stroke-linecap="round"/>',
    ],
    imp: [
      '<path d="M58 78 L26 34 L74 52Z" fill="#8c2430"/>',
      '<path d="M142 78 L174 34 L126 52Z" fill="#8c2430"/>',
      '<ellipse cx="100" cy="118" rx="52" ry="62" fill="#c2333f"/>',
      `<ellipse cx="100" cy="118" rx="52" ry="62" fill="url(#${uid}a)"/>`,
      '<path d="M52 150 Q14 168 30 196 Q52 182 62 164Z" fill="#8c2430"/>',
      '<path d="M148 150 Q186 168 170 196 Q148 182 138 164Z" fill="#8c2430"/>',
      eyePair(80, 120, 104, 7, '#ffe27a'),
      '<path d="M74 140 Q100 158 126 140 L118 154 L108 144 L100 156 L92 144 L82 154Z" fill="#fff"/>',
      '<path d="M84 66 Q100 44 116 66 L108 78 L100 62 L92 78Z" fill="#ff7a3c"/>',
    ],
    skeleton: [
      '<path d="M62 176 L70 118 L130 118 L138 176Z" fill="#3a3350"/>',
      '<rect x="78" y="128" width="44" height="7" rx="3" fill="#e8dcc0"/>',
      '<rect x="78" y="144" width="44" height="7" rx="3" fill="#e8dcc0"/>',
      '<ellipse cx="100" cy="78" rx="42" ry="46" fill="#efe3c8"/>',
      `<ellipse cx="100" cy="78" rx="42" ry="46" fill="url(#${uid}b)"/>`,
      '<rect x="82" y="112" width="36" height="20" rx="7" fill="#e2d2ae"/>',
      eyePair(82, 118, 80, 8, '#39c2a5'),
      '<path d="M100 90 L94 104 L106 104Z" fill="#8a7a55"/>',
      '<path d="M86 120 v10 M96 122 v10 M106 122 v10 M116 120 v10" stroke="#8a7a55" stroke-width="3"/>',
      '<path d="M140 130 L168 92" stroke="#c9b48a" stroke-width="6" stroke-linecap="round"/>',
      '<rect x="156" y="62" width="26" height="34" rx="5" fill="#2c2140" stroke="#f2b64b" stroke-width="3"/>',
      '<circle cx="169" cy="79" r="8" fill="#ffd98a"/>',
    ],
    bat: [
      '<path d="M96 96 Q40 40 8 74 Q34 84 30 108 Q58 104 62 128 Q84 116 96 122Z" fill="#4a2f7a"/>',
      '<path d="M104 96 Q160 40 192 74 Q166 84 170 108 Q142 104 138 128 Q116 116 104 122Z" fill="#4a2f7a"/>',
      '<ellipse cx="100" cy="122" rx="38" ry="46" fill="#6b4bb0"/>',
      `<ellipse cx="100" cy="122" rx="38" ry="46" fill="url(#${uid}a)"/>`,
      '<path d="M74 88 L66 56 L92 74Z" fill="#4a2f7a"/>',
      '<path d="M126 88 L134 56 L108 74Z" fill="#4a2f7a"/>',
      eyePair(86, 114, 112, 6, '#ff5a6e'),
      '<path d="M88 136 L94 152 L100 138 L106 152 L112 136Z" fill="#fff"/>',
    ],
    spider: [
      '<path d="M64 108 Q20 84 10 44 M58 128 Q12 122 2 92 M60 148 Q18 158 8 190 M70 162 Q40 190 44 204" stroke="#23404a" stroke-width="9" fill="none" stroke-linecap="round"/>',
      '<path d="M136 108 Q180 84 190 44 M142 128 Q188 122 198 92 M140 148 Q182 158 192 190 M130 162 Q160 190 156 204" stroke="#23404a" stroke-width="9" fill="none" stroke-linecap="round"/>',
      '<ellipse cx="100" cy="140" rx="54" ry="48" fill="#2e5a66"/>',
      `<ellipse cx="100" cy="140" rx="54" ry="48" fill="url(#${uid}a)"/>`,
      '<circle cx="100" cy="92" r="34" fill="#37707e"/>',
      '<path d="M74 150 Q100 128 126 150 Q100 172 74 150Z" fill="#5ad0c8" opacity=".75"/>',
      eyePair(86, 114, 88, 6, '#c8fff4'),
      '<circle cx="74" cy="100" r="4" fill="#c8fff4"/>',
      '<circle cx="126" cy="100" r="4" fill="#c8fff4"/>',
      '<path d="M86 112 L92 130 L100 114 L108 130 L114 112Z" fill="#eafffa"/>',
    ],
    cultist: [
      '<path d="M100 26 Q146 60 142 118 L156 188 L44 188 L58 118 Q54 60 100 26Z" fill="#7a3b16"/>',
      `<path d="M100 26 Q146 60 142 118 L156 188 L44 188 L58 118 Q54 60 100 26Z" fill="url(#${uid}b)"/>`,
      '<ellipse cx="100" cy="86" rx="30" ry="36" fill="#1c0f08"/>',
      eyePair(88, 112, 84, 5, '#ffb347'),
      '<path d="M100 118 L100 176" stroke="#f2b64b" stroke-width="4"/>',
      '<circle cx="100" cy="140" r="11" fill="none" stroke="#f2b64b" stroke-width="4"/>',
      '<path d="M58 140 Q26 150 34 176 M142 140 Q174 150 166 176" stroke="#7a3b16" stroke-width="15" fill="none" stroke-linecap="round"/>',
      '<circle cx="34" cy="172" r="12" fill="#ff8a4d"/>',
      '<circle cx="166" cy="172" r="12" fill="#ff8a4d"/>',
    ],
    golem: [
      '<path d="M44 188 L52 96 L78 62 L122 62 L148 96 L156 188Z" fill="#5d718c"/>',
      `<path d="M44 188 L52 96 L78 62 L122 62 L148 96 L156 188Z" fill="url(#${uid}b)"/>`,
      '<path d="M52 100 L14 140 L34 188 L58 150Z" fill="#4a5c74"/>',
      '<path d="M148 100 L186 140 L166 188 L142 150Z" fill="#4a5c74"/>',
      '<path d="M70 62 L84 34 L104 50 L122 30 L132 62Z" fill="#7186a3"/>',
      '<path d="M64 120 L92 108 L104 134 L80 150Z" fill="#7e94b2"/>',
      '<path d="M118 158 L146 146 L150 176 L124 182Z" fill="#7e94b2"/>',
      eyePair(84, 116, 88, 6, '#8fe3ff'),
      '<path d="M82 108 L118 108" stroke="#2c3a4c" stroke-width="6" stroke-linecap="round"/>',
      '<circle cx="100" cy="140" r="22" fill="#39c2a5" opacity=".25"/>',
      '<circle cx="100" cy="140" r="13" fill="#39c2a5"/>',
    ],
    wraith: [
      '<path d="M100 22 Q152 58 148 128 L158 196 L128 172 L104 198 L82 170 L54 196 L56 124 Q50 56 100 22Z" fill="#a8cdea" opacity=".92"/>',
      `<path d="M100 22 Q152 58 148 128 L158 196 L128 172 L104 198 L82 170 L54 196 L56 124 Q50 56 100 22Z" fill="url(#${uid}b)"/>`,
      '<ellipse cx="100" cy="82" rx="30" ry="38" fill="#dceffb"/>',
      eyePair(87, 113, 78, 6, '#28418c'),
      '<ellipse cx="100" cy="108" rx="9" ry="15" fill="#28418c"/>',
      '<path d="M60 130 Q24 138 30 166 M140 130 Q176 138 170 166" stroke="#a8cdea" stroke-width="13" fill="none" stroke-linecap="round"/>',
    ],
    serpent: [
      '<path d="M40 192 Q30 140 84 138 Q150 136 138 96 Q128 62 96 58" stroke="#2e8a5c" stroke-width="34" fill="none" stroke-linecap="round"/>',
      '<path d="M40 192 Q30 140 84 138 Q150 136 138 96 Q128 62 96 58" stroke="#57c98a" stroke-width="20" fill="none" stroke-linecap="round" stroke-dasharray="4 14"/>',
      '<path d="M64 52 Q100 18 138 46 Q146 78 116 92 L78 92 Q52 78 64 52Z" fill="#37a56c"/>',
      '<path d="M70 40 L58 12 L88 30Z M132 40 L144 12 L114 30Z" fill="#1e6b42"/>',
      eyePair(84, 118, 58, 6, '#ffe27a'),
      '<path d="M92 84 Q100 98 108 84 L104 104 L100 94 L96 104Z" fill="#ff5a6e"/>',
      '<path d="M78 76 L84 90 L90 78 M112 78 L118 90 L124 76" stroke="#fff" stroke-width="4" fill="none"/>',
    ],
    darkknight: [
      '<path d="M64 188 L70 116 L130 116 L136 188Z" fill="#2c2c3e"/>',
      '<path d="M58 122 L30 168 L52 180 L68 140Z" fill="#3a3a52"/>',
      '<path d="M142 122 L168 88 L182 98 L152 140Z" fill="#3a3a52"/>',
      '<path d="M168 88 L196 30" stroke="#c9d4e8" stroke-width="8" stroke-linecap="round"/>',
      '<path d="M70 116 Q64 52 100 44 Q136 52 130 116Z" fill="#45455e"/>',
      '<path d="M100 44 Q92 14 66 8 Q84 30 86 46Z" fill="#e5484d"/>',
      '<rect x="78" y="76" width="44" height="9" rx="4" fill="#14141f"/>',
      eyePair(88, 112, 80, 4, '#ff8a5a'),
      '<path d="M84 100 h32 M88 108 h24" stroke="#14141f" stroke-width="4"/>',
      '<circle cx="100" cy="140" r="12" fill="none" stroke="#f2b64b" stroke-width="4"/>',
    ],
    mushroom: [
      '<path d="M70 188 L76 122 L124 122 L130 188Z" fill="#e8d9c0"/>',
      `<path d="M70 188 L76 122 L124 122 L130 188Z" fill="url(#${uid}b)"/>`,
      '<path d="M22 122 Q26 48 100 44 Q174 48 178 122 Q100 142 22 122Z" fill="#c94f86"/>',
      `<path d="M22 122 Q26 48 100 44 Q174 48 178 122 Q100 142 22 122Z" fill="url(#${uid}a)"/>`,
      '<circle cx="66" cy="82" r="13" fill="#ffd9ea"/>',
      '<circle cx="128" cy="70" r="10" fill="#ffd9ea"/>',
      '<circle cx="102" cy="98" r="8" fill="#ffd9ea"/>',
      eyePair(86, 114, 146, 6, '#3a1430'),
      '<path d="M84 168 Q100 158 116 168" stroke="#3a1430" stroke-width="5" fill="none" stroke-linecap="round"/>',
      '<path d="M74 150 Q40 156 36 182 M126 150 Q160 156 164 182" stroke="#d9c6a4" stroke-width="15" fill="none" stroke-linecap="round"/>',
    ],
    warden: [
      '<path d="M36 196 Q30 96 78 66 L122 66 Q170 96 164 196Z" fill="#571f14"/>',
      `<path d="M36 196 Q30 96 78 66 L122 66 Q170 96 164 196Z" fill="url(#${uid}b)"/>`,
      '<path d="M52 92 Q6 66 4 16 Q44 34 66 66Z" fill="#8c3a1e"/>',
      '<path d="M148 92 Q194 66 196 16 Q156 34 134 66Z" fill="#8c3a1e"/>',
      '<path d="M64 70 Q58 26 100 20 Q142 26 136 70 L128 104 L72 104Z" fill="#a84a24"/>',
      '<path d="M72 34 L54 6 L86 22Z M128 34 L146 6 L114 22Z" fill="#3a1408"/>',
      eyePair(84, 116, 66, 7, '#ffd23e'),
      '<path d="M76 92 L88 106 L98 94 L108 106 L124 92 L116 112 L84 112Z" fill="#fff3d6"/>',
      '<circle cx="100" cy="148" r="34" fill="#ff7a3c" opacity=".28"/>',
      '<circle cx="100" cy="148" r="20" fill="#ff7a3c"/>',
      '<path d="M100 128 Q86 148 100 168 Q114 148 100 128Z" fill="#ffd23e"/>',
      '<path d="M48 130 Q12 150 22 188 M152 130 Q188 150 178 188" stroke="#571f14" stroke-width="20" fill="none" stroke-linecap="round"/>',
    ],
    knight: [
      '<path d="M62 196 L70 122 L130 122 L138 196Z" fill="#7a4a22"/>',
      '<path d="M70 122 L130 122 L126 160 L74 160Z" fill="#b8c4d8"/>',
      '<path d="M56 128 Q26 140 34 184 L66 184 Q62 152 70 138Z" fill="#8c3a1e"/>',
      '<path d="M40 140 L60 140 L58 176 L42 176Z" fill="#f2b64b"/>',
      '<path d="M140 128 L172 74" stroke="#dfe8f5" stroke-width="9" stroke-linecap="round"/>',
      '<path d="M172 74 L186 44 L176 78Z" fill="#dfe8f5"/>',
      '<path d="M72 118 Q66 52 100 44 Q134 52 128 118Z" fill="#c9d4e8"/>',
      '<path d="M100 44 Q96 8 64 2 Q86 26 88 46Z" fill="#ff7a3c"/>',
      '<rect x="80" y="78" width="40" height="8" rx="4" fill="#2c3444"/>',
      eyePair(89, 111, 82, 3.5, '#ffd98a'),
      '<circle cx="100" cy="140" r="11" fill="#ff7a3c"/>',
    ],
    witch: [
      '<path d="M58 196 Q66 128 100 122 Q134 128 142 196Z" fill="#2e5a3c"/>',
      `<path d="M58 196 Q66 128 100 122 Q134 128 142 196Z" fill="url(#${uid}b)"/>`,
      '<circle cx="100" cy="92" r="30" fill="#f2c9a0"/>',
      '<path d="M70 88 Q66 130 82 142 L86 104Z M130 88 Q134 130 118 142 L114 104Z" fill="#3a5a2e"/>',
      '<path d="M44 74 Q100 52 156 74 Q104 88 44 74Z" fill="#23402c"/>',
      '<path d="M76 66 Q84 16 128 4 Q112 34 118 62Z" fill="#2e5a3c"/>',
      '<circle cx="126" cy="10" r="7" fill="#7be3a8"/>',
      eyePair(89, 111, 92, 4, '#1e6b42'),
      '<path d="M90 108 Q100 114 110 106" stroke="#a85a3c" stroke-width="4" fill="none" stroke-linecap="round"/>',
      '<path d="M138 196 L152 96" stroke="#6b4a26" stroke-width="7" stroke-linecap="round"/>',
      '<circle cx="154" cy="86" r="22" fill="#7be3a8" opacity=".3"/>',
      '<circle cx="154" cy="86" r="13" fill="#b6f09a"/>',
    ],
    oracle: [
      '<path d="M56 196 Q62 124 100 118 Q138 124 144 196Z" fill="#1e4a6b"/>',
      `<path d="M56 196 Q62 124 100 118 Q138 124 144 196Z" fill="url(#${uid}b)"/>`,
      '<path d="M70 150 Q100 132 130 150 Q100 168 70 150Z" fill="#39c2a5" opacity=".8"/>',
      '<circle cx="100" cy="88" r="30" fill="#f2c9a0"/>',
      '<path d="M68 84 Q70 44 100 42 Q130 44 132 84 Q124 62 100 60 Q76 62 68 84Z" fill="#28418c"/>',
      '<path d="M68 84 Q62 128 76 146 L84 100Z M132 84 Q138 128 124 146 L116 100Z" fill="#28418c"/>',
      '<circle cx="100" cy="52" r="8" fill="#bfe3ff"/>',
      eyePair(89, 111, 90, 4, '#1e4a6b'),
      '<path d="M91 106 Q100 112 109 106" stroke="#a85a3c" stroke-width="4" fill="none" stroke-linecap="round"/>',
      '<circle cx="150" cy="118" r="27" fill="#39c2a5" opacity=".25"/>',
      '<circle cx="150" cy="118" r="17" fill="#39c2a5" opacity=".9"/>',
      '<path d="M140 110 Q150 100 160 110 Q150 120 140 110Z" fill="#eafffa"/>',
    ],
  };

  const parts = shapes[kind] || shapes.slime;
  return '<svg width="' + size + '" height="' + size + '" ' +
    'viewBox="0 0 200 210" aria-hidden="true">' +
    paint + parts.join('') + '</svg>';
}
