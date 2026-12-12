// Emberfall Spire — rendering.
//
// The view layer is deliberately dumb: every screen is a function from
// the state object `G` to an HTML string, and render() swaps the whole
// stage contents in one innerHTML write. Clicks are handled centrally
// in main.js via data-act attributes, so re-rendering never loses
// listeners. The only imperative bits are the UI helpers below —
// floating damage numbers, hit shakes and the turn banner — which
// decorate the DOM that render() just produced.

const screenEl = () => document.getElementById('screen');

// Attribute-safe quoting for tooltip text.
const esc = (value) => String(value).replace(/"/g, '&quot;');

// Card/relic copy carries <b> highlights; tooltips want it plain.
const stripTags = (value) => String(value).replace(/<[^>]+>/g, '');

const UI = {
  // The stage is a fixed 1280x720 canvas scaled to fit the window;
  // pointer geometry has to be divided back into stage coordinates.
  stageScale() {
    const rect = document.getElementById('stage').getBoundingClientRect();
    return rect.width / 1280;
  },

  // A rising number over a fighter (damage, healing, Block absorbed).
  floatAt(selector, text, color) {
    const anchor = document.querySelector(selector);
    if (!anchor) return;
    const stage = document.getElementById('stage');
    const stageRect = stage.getBoundingClientRect();
    const rect = anchor.getBoundingClientRect();
    const scale = UI.stageScale();
    const bubble = document.createElement('div');
    bubble.className = 'floatnum';
    bubble.textContent = text;
    bubble.style.color = color || '#fff3d6';
    const centreX = (rect.left - stageRect.left) / scale + rect.width / scale / 2;
    bubble.style.left = (centreX - 30 + (Math.random() * 36 - 18)) + 'px';
    bubble.style.top = ((rect.top - stageRect.top) / scale + 26) + 'px';
    stage.appendChild(bubble);
    setTimeout(() => bubble.remove(), 1050);
  },

  // Restart a CSS animation on an element by removing/adding its class
  // across a forced reflow.
  replayClass(selector, className) {
    const el = document.querySelector(selector);
    if (!el) return;
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
  },
  shake(selector) {
    UI.replayClass(selector, 'hit');
  },
  lunge(selector) {
    UI.replayClass(selector, 'lunge');
  },

  banner(text) {
    const stage = document.getElementById('stage');
    let bannerEl = document.getElementById('turnbanner');
    if (!bannerEl) {
      bannerEl = document.createElement('div');
      bannerEl.id = 'turnbanner';
      stage.appendChild(bannerEl);
    }
    bannerEl.textContent = text;
    bannerEl.classList.remove('show');
    void bannerEl.offsetWidth;
    bannerEl.classList.add('show');
  },
};

// The painted backdrop: dusk sky, moon, mountain silhouettes and the
// Spire itself with lit windows, all one inline SVG behind the stage.
function paintBackground() {
  const stars = Array.from({ length: 70 }, (_, i) => {
    const x = (i * 173) % 1280;
    const y = (i * 97) % 330;
    const radius = i % 3 === 0 ? 2 : 1.2;
    const opacity = 0.35 + (i % 5) * 0.13;
    return `<circle cx="${x}" cy="${y}" r="${radius}" fill="#ffe9c4" opacity="${opacity}"/>`;
  }).join('');
  const windows = [180, 250, 320, 390]
    .map((y) => `<rect x="632" y="${y}" width="16" height="24" rx="7" fill="#ffb347" opacity=".9"/>`)
    .join('');

  document.getElementById('bg').innerHTML = `
  <svg width="1280" height="720" viewBox="0 0 1280 720" preserveAspectRatio="none">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1b1038"/>
        <stop offset="45%" stop-color="#3a1c4e"/>
        <stop offset="72%" stop-color="#7a2f3a"/>
        <stop offset="100%" stop-color="#2a1220"/>
      </linearGradient>
      <radialGradient id="moon" cx="50%" cy="50%">
        <stop offset="0%" stop-color="#fff6da"/>
        <stop offset="70%" stop-color="#f2d492"/>
        <stop offset="100%" stop-color="#f2d492" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1280" height="720" fill="url(#sky)"/>
    ${stars}
    <circle cx="1052" cy="128" r="96" fill="url(#moon)"/>
    <circle cx="1052" cy="128" r="52" fill="#fdf0cd"/>
    <circle cx="1034" cy="112" r="9" fill="#e8d29a"/>
    <circle cx="1072" cy="146" r="6" fill="#e8d29a"/>
    <path d="M0 470 L170 330 L300 440 L470 300 L640 450 L820 320 L980 440 L1130 340 L1280 440 L1280 720 L0 720Z" fill="#241233" opacity=".85"/>
    <path d="M596 452 L622 210 L640 120 L658 210 L684 452Z" fill="#160a26"/>
    <path d="M640 120 L626 66 L640 40 L654 66Z" fill="#160a26"/>
    <circle cx="640" cy="34" r="22" fill="#ff7a3c" opacity=".3"/>
    <circle cx="640" cy="34" r="10" fill="#ff7a3c"/>
    ${windows}
    <path d="M0 560 Q320 505 640 545 Q960 585 1280 535 L1280 720 L0 720Z" fill="#170b28"/>
    <path d="M0 640 Q420 590 840 628 Q1100 650 1280 625 L1280 720 L0 720Z" fill="#0e0619"/>
    <ellipse cx="640" cy="512" rx="560" ry="46" fill="#ff7a3c" opacity=".07"/>
  </svg>`;
}

// ---------------------------------------------------------- shared pieces
// The persistent HUD: hero, HP, gold, floor, relic tray, icon buttons.
// Absent on the title screen and before a hero exists.
function topBar() {
  if (!G.hero || G.screen === 'title') return '';
  const heroGlyph = G.hero.art === 'knight' ? '🛡️'
    : G.hero.art === 'witch' ? '🌿' : '🌊';
  const relicTray = G.relics.map((id) =>
    `<div class="relic" data-tip="<b>${RELICS[id].name}</b><br>${stripTags(RELICS[id].text)}">${RELICS[id].art}</div>`,
  ).join('');
  return `
  <div id="topbar">
    <span class="who">${heroGlyph} ${G.hero.name}</span>
    <span class="pill hp">❤️ ${G.hp} / ${G.maxHp}</span>
    <span class="pill gold">🪙 ${G.gold}</span>
    <span class="pill floor">🗼 Floor ${Math.max(1, G.floor)} / 13</span>
    <div id="relics">${relicTray}</div>
    <span class="sp"></span>
    <button class="iconbtn" data-act="deck"
      data-tip="<b>Your deck</b> — ${G.deck.length} cards (D)">🂠</button>
    <button class="iconbtn" data-act="help"
      data-tip="<b>How to play</b> (H)">?</button>
    <button class="iconbtn" data-act="mute"
      data-tip="<b>Sound</b> on/off">${Sfx.muted ? '🔇' : '🔊'}</button>
  </div>`;
}

// One card face. opts: cant (unaffordable), selected, static (display
// only, no hand fan), key (hotkey badge), style, attrs (data-act...).
function cardHtml(inst, opts) {
  const options = opts || {};
  const def = cardDef(inst);
  const classes = ['card', def.type, def.rarity];
  if (options.cant) classes.push('cant');
  if (options.selected) classes.push('sel');
  if (options.static) classes.push('static');
  const styleAttr = options.style ? ` style="${options.style}"` : '';
  const tip = `<b>${esc(def.name)}</b> · ${def.rarity} ${def.type}<br>` +
    esc(stripTags(def.text));
  return `
  <div class="${classes.join(' ')}"${styleAttr} ${options.attrs || ''}
      data-tip="${tip}">
    <div class="cost">${def.cost}</div>
    <div class="cname">${def.name}</div>
    <div class="cart">${def.art}</div>
    <div class="ctype">${def.type}${def.exhaust ? ' · exhaust' : ''}</div>
    <div class="ctext">${def.text}</div>
    ${options.key ? `<div class="key">${options.key}</div>` : ''}
  </div>`;
}

// Status chips under a fighter; falsy entries are skipped so callers can
// build the list with `condition && [label, cls, tip]` expressions.
function statusChips(list) {
  const chips = list.filter(Boolean).map(([label, cls, tip]) =>
    `<span class="st ${cls}" data-tip="${esc(tip)}">${label}</span>`,
  ).join('');
  return `<div class="statuses">${chips}</div>`;
}

function hpBar(hp, maxHp, cls, block) {
  const percent = Math.max(0, Math.round(hp / maxHp * 100));
  const blockChip = block > 0
    ? `<div class="blockchip" data-tip="<b>Block</b> absorbs damage before HP">🛡️ ${block}</div>`
    : '';
  return `
  <div style="position:relative;width:190px;margin:0 auto">
    ${blockChip}
    <div class="hpbar ${cls}">
      <div class="hpfill" style="width:${percent}%"></div>
      <div class="hptext">❤️ ${hp} / ${maxHp}</div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- screens
function titleScreen() {
  const heroCards = HEROES.map((hero) => `
    <div class="hero" data-act="hero" data-id="${hero.id}">
      <div class="art">${creatureArt(hero.art, 158)}</div>
      <h2>${hero.name}</h2>
      <div class="role">${hero.role}</div>
      <p>${hero.blurb}</p>
      <div class="kit">
        <span>❤️ ${hero.hp} HP</span>
        <span>🂠 ${hero.deck.length}-card deck</span>
        <span>${RELICS[hero.relic].art} ${RELICS[hero.relic].name}</span>
      </div>
    </div>`).join('');
  return `
  <div class="titlewrap">
    <h1 class="logo">EMBERFALL SPIRE</h1>
    <div class="tagline">A roguelike deckbuilder · 13 floors · one Warden</div>
    <div class="heroes">${heroCards}</div>
    <div class="titlefoot">
      <span>Choose your climber to begin the ascent</span>
      <button class="btn ghost" data-act="help">How to play</button>
    </div>
  </div>`;
}

// Map geometry: columns march right, lanes stack down.
const mapX = (col) => 96 + col * 88;
const mapY = (row) => 196 + row * 104;

function mapScreen() {
  const reachable = availableNodes();

  // Curved edges between columns; the exits from where you stand glow.
  let edges = '';
  for (const column of G.map) {
    for (const node of column) {
      for (const nextRow of node.next) {
        const x1 = mapX(node.c);
        const y1 = mapY(node.r);
        const x2 = mapX(node.c + 1);
        const y2 = mapY(nextRow);
        const lit = G.curNode && node.c === G.curNode.c && node.r === G.curNode.r;
        edges += `<path d="M${x1} ${y1} C ${x1 + 44} ${y1}, ${x2 - 44} ${y2}, ${x2} ${y2}"
          fill="none" stroke="${lit ? '#f2b64b' : 'rgba(201,180,138,.4)'}"
          stroke-width="${lit ? 4 : 2.5}" stroke-dasharray="${lit ? '0' : '7 7'}"/>`;
      }
    }
  }

  let nodes = '';
  for (const column of G.map) {
    for (const node of column) {
      const flavour = NODE_TYPES[node.type];
      const isReachable = reachable.includes(node);
      const isHere = G.curNode && node.c === G.curNode.c && node.r === G.curNode.r;
      const classes = ['node'];
      if (node.type === 'boss') classes.push('boss');
      if (node.done && !isHere) classes.push('done');
      if (isReachable) classes.push('avail');
      const hereStyle = isHere
        ? 'border-color:#39c2a5;box-shadow:0 0 0 4px rgba(57,194,165,.5)'
        : '';
      const clickAttrs = isReachable
        ? `data-act="node" data-c="${node.c}" data-r="${node.r}"`
        : '';
      nodes += `
      <div class="${classes.join(' ')}"
        style="left:${mapX(node.c)}px;top:${mapY(node.r)}px;${hereStyle}"
        ${clickAttrs} data-tip="<b>${flavour.label}</b> · Floor ${node.c + 1}">
        ${flavour.art}
        <div class="nlab">${isHere ? 'You are here' : flavour.label}</div>
      </div>`;
    }
  }

  const heading = G.curNode
    ? 'Choose your next room — every path climbs toward the Warden.'
    : 'Pick a starting room on Floor 1. The Warden waits at the summit.';
  return `
  ${topBar()}
  <div class="maphead">
    <h2>🗼 The Ascent</h2>
    <p>${heading}</p>
  </div>
  <svg id="mapsvg" width="1280" height="720">${edges}</svg>
  ${nodes}
  <div class="legend" style="left:50%;transform:translateX(-50%);display:flex;gap:18px;white-space:nowrap">
    <span>⚔️ Battle</span><span>💀 Elite = relic</span><span>❓ Mystery</span>
    <span>🛒 Shop</span><span>🔥 Rest / upgrade</span><span>💎 Treasure</span>
    <span>👑 Boss ends the run</span>
  </div>`;
}

function combatScreen() {
  const combat = G.combat;
  const foeCentres = combat.foes.length === 1 ? [880]
    : combat.foes.length === 2 ? [745, 985]
    : [620, 845, 1070];
  const aiming = combat.selected >= 0 || combat.potionSel >= 0;

  const foeHtml = combat.foes.map((foe, i) => {
    if (foe.dead) return '';
    const intent = intentOf(foe);
    const intentSub = intent.sub ? ` <small>${intent.sub}</small>` : '';
    return `
    <div class="fighter ${aiming ? 'targetable' : ''}" id="foe-${i}"
        style="left:${foeCentres[i] - 115}px" data-act="foe" data-i="${i}">
      <div class="art">
        <div class="intent ${intent.cls}"
          data-tip="<b>Intent:</b> what this enemy will do on its turn">
          ${intent.icon} ${intent.text}${intentSub}
        </div>
        ${creatureArt(foe.art, foe.id === 'warden' ? 252 : 218)}
      </div>
      <div class="shadow"></div>
      <div class="fname">${foe.name}</div>
      ${hpBar(foe.hp, foe.maxHp, '', foe.block)}
      ${statusChips([
        foe.poison > 0 && [`☠️ Poison ${foe.poison}`, 'poison',
          'Poison: takes this much damage each turn, then decreases'],
        foe.vuln > 0 && [`💥 Vulnerable ${foe.vuln}`, 'bad',
          'Vulnerable: takes 50% more attack damage'],
        foe.weak > 0 && [`🌀 Weak ${foe.weak}`, 'bad',
          'Weak: attacks deal 25% less damage'],
        foe.str > 0 && [`💪 Strength ${foe.str}`, 'good',
          'Strength: attacks deal this much extra damage'],
      ])}
    </div>`;
  }).join('');

  const powers = combat.powers;
  const heroStatuses = statusChips([
    combat.str > 0 && [`💪 Strength ${combat.str}`, 'good',
      'Strength: your attacks deal this much extra damage'],
    combat.poison > 0 && [`☠️ Poison ${combat.poison}`, 'poison',
      'Poison: you take this much damage each turn'],
    combat.vuln > 0 && [`💥 Vulnerable ${combat.vuln}`, 'bad',
      'Vulnerable: you take 50% more attack damage'],
    combat.weak > 0 && [`🌀 Weak ${combat.weak}`, 'bad',
      'Weak: your attacks deal 25% less damage'],
    powers.thorns > 0 && [`🌵 Thorns ${powers.thorns}`, 'good',
      'Attackers take damage back'],
    powers.regen > 0 && [`🪶 Regen ${powers.regen}`, 'good',
      'Heal at the start of your turn'],
    powers.poisonAura > 0 && [`🫧 Venom Aura ${powers.poisonAura}`, 'poison',
      'Poisons all enemies each turn'],
    powers.drawPlus > 0 && [`👁️ Foresight +${powers.drawPlus}`, 'good',
      'Draw extra cards each turn'],
    powers.blockPlus > 0 && [`🌅 Aegis +${powers.blockPlus}`, 'good',
      'Gain Block each turn'],
    powers.strPerTurn > 0 && [`👹 Ember Form +${powers.strPerTurn}`, 'good',
      'Gain Strength each turn'],
  ]);

  // The hand fans out: outer cards tilt and dip a little.
  const handSize = combat.hand.length;
  const handHtml = combat.hand.map((inst, i) => {
    const def = cardDef(inst);
    const offset = i - (handSize - 1) / 2;
    return cardHtml(inst, {
      cant: def.cost > combat.energy,
      selected: combat.selected === i,
      key: i + 1,
      style: `transform:rotate(${offset * 3.2}deg) ` +
        `translateY(${Math.abs(offset) * 5}px);z-index:${i}`,
      attrs: `data-act="card" data-i="${i}"`,
    });
  }).join('');

  const orbCount = Math.max(combat.energy, combat.maxEnergy);
  const orbs = Array.from({ length: orbCount }, (_, i) =>
    `<div class="orb ${i < combat.energy ? '' : 'spent'}"></div>`,
  ).join('');

  const potionHtml = G.potions.map((id, i) => {
    if (!id) {
      return '<div class="potion empty" data-tip="Empty potion slot">🧪</div>';
    }
    return `<div class="potion full" data-act="potion" data-i="${i}"
      data-tip="<b>${POTIONS[id].name}</b><br>${stripTags(POTIONS[id].text)}">${POTIONS[id].art}</div>`;
  }).join('');

  const logHtml = G.log.map((line) => `<div>${line}</div>`).join('');
  const emptyHand = '<div style="color:var(--dim);font-size:17px;' +
    'padding-bottom:70px">No cards in hand — end your turn.</div>';
  const aimHint = aiming
    ? '<div class="hintbar" style="bottom:238px;font-size:17px;' +
      'color:#ffd98a;font-weight:700">🎯 Choose a target enemy ' +
      '(Esc to cancel)</div>'
    : '';

  return `
  ${topBar()}
  <div id="combatlog">${logHtml}</div>
  <div id="arena">
    <div class="fighter" id="hero-fighter" style="left:120px">
      <div class="art">${creatureArt(G.hero.art, 228)}</div>
      <div class="shadow"></div>
      <div class="fname">${G.hero.name}</div>
      ${hpBar(G.hp, G.maxHp, 'player', combat.block)}
      ${heroStatuses}
    </div>
    ${foeHtml}
  </div>
  <div id="handbar">
    <div class="pile" id="drawpile">
      <div class="stack">🂠<div class="cnt">${combat.drawPile.length}</div></div>
      <label>Draw pile</label>
    </div>
    <div id="energy">
      <div class="orbs">${orbs}</div>
      <div class="enum">${combat.energy} / ${combat.maxEnergy}</div>
      <label>Energy</label>
    </div>
    <div id="hand">${handHtml || emptyHand}</div>
    <div id="potions">${potionHtml}</div>
    <button class="btn" id="endturn" data-act="endturn"
      ${combat.busy ? 'disabled' : ''}>End Turn ⏭️</button>
    <div class="pile" id="discardpile">
      <div class="stack">🗑️<div class="cnt">${combat.discard.length}</div></div>
      <label>Discard</label>
    </div>
  </div>
  ${aimHint}`;
}

function rewardScreen() {
  const reward = G.reward;
  const title = reward.from === 'treasure' ? '💎 Treasure!'
    : reward.from === 'elite' ? '💀 Elite Slain!'
    : '🏆 Victory!';

  const lootLines = [];
  if (reward.gold) {
    lootLines.push(`<div class="lootline">🪙 <b>${reward.gold}</b> Gold</div>`);
  }
  if (reward.relic) {
    const relic = RELICS[reward.relic];
    lootLines.push(
      `<div class="lootline">${relic.art} Relic: <b>${relic.name}</b> — ` +
      `${stripTags(relic.text)}</div>`,
    );
  }
  if (reward.potion) {
    const potion = POTIONS[reward.potion];
    lootLines.push(
      `<div class="lootline">${potion.art} Potion: <b>${potion.name}</b></div>`,
    );
  }

  const draftHtml = reward.cards.map((id) => `
    <div class="choice" data-act="reward-card" data-id="${id}">
      ${cardHtml({ id: id, up: false }, { static: true })}
    </div>`).join('');
  const draftBlock = reward.cards.length ? `
    <div class="sub" style="margin:16px 0 12px">Add one card to your deck:</div>
    <div class="choices">${draftHtml}</div>` : '';

  return `
  ${topBar()}
  <div class="panelwrap"><div class="panel">
    <h2>${title}</h2>
    <div class="sub">Floor ${G.floor} cleared · ❤️ ${G.hp}/${G.maxHp} ·
      🂠 Deck of ${G.deck.length}</div>
    ${lootLines.join('')}
    ${draftBlock}
    <div style="margin-top:20px">
      <button class="btn ${reward.cards.length ? 'ghost' : ''}"
        data-act="reward-skip">
        ${reward.cards.length ? 'Skip card — take loot & climb'
                              : 'Take loot & climb ⬆️'}
      </button>
    </div>
  </div></div>`;
}

function shopScreen() {
  const shop = G.shop;

  const cardHtmlList = shop.cards.map((item, i) => {
    const unaffordable = item.sold || G.gold < item.price;
    return `
    <div class="choice ${unaffordable ? 'cant' : ''}"
        data-act="buy-card" data-i="${i}">
      ${cardHtml({ id: item.id, up: false },
                 { static: true, style: '--cardw:132px;--cardh:188px' })}
      <div class="price">${item.sold ? 'SOLD' : '🪙 ' + item.price}</div>
    </div>`;
  }).join('');

  const potionButtons = shop.potions.map((item, i) => {
    const potion = POTIONS[item.id];
    const disabled = item.sold || G.gold < item.price;
    return `
    <button class="bigchoice" data-act="buy-potion" data-i="${i}"
      ${disabled ? 'disabled style="width:230px;opacity:.45"'
                 : 'style="width:230px"'}>
      <h3>${potion.art} ${potion.name}</h3>
      ${stripTags(potion.text)}
      <div class="price" style="color:#ffd98a;font-weight:800;margin-top:6px">
        ${item.sold ? 'SOLD' : '🪙 ' + item.price}
      </div>
    </button>`;
  }).join('');

  let relicButton = '';
  if (shop.relic) {
    const relic = RELICS[shop.relic];
    const disabled = shop.relicSold || G.gold < shop.relicPrice;
    relicButton = `
    <button class="bigchoice" data-act="buy-relic"
      ${disabled ? 'disabled style="width:300px;opacity:.45"'
                 : 'style="width:300px"'}>
      <h3>${relic.art} ${relic.name}</h3>
      ${stripTags(relic.text)}
      <div style="color:#ffd98a;font-weight:800;margin-top:6px">
        ${shop.relicSold ? 'SOLD' : '🪙 ' + shop.relicPrice}
      </div>
    </button>`;
  }

  const removeDisabled = shop.removed || G.gold < G.removeCost;
  return `
  ${topBar()}
  <div class="panelwrap"><div class="panel" style="padding:20px 28px">
    <h2>🛒 The Peddler's Stall</h2>
    <div class="sub">You have 🪙 <b>${G.gold}</b> Gold ·
      deck of ${G.deck.length} cards</div>
    <div class="choices" style="gap:14px">${cardHtmlList}</div>
    <div class="choices" style="margin-top:16px;gap:14px">
      ${relicButton}
      ${potionButtons}
      <button class="bigchoice" data-act="buy-remove"
        ${removeDisabled ? 'disabled style="width:230px;opacity:.45"'
                         : 'style="width:230px"'}>
        <h3>✂️ Card Removal</h3>
        Remove one card from your deck forever.
        <div style="color:#ffd98a;font-weight:800;margin-top:6px">
          ${shop.removed ? 'DONE' : '🪙 ' + G.removeCost}
        </div>
      </button>
    </div>
    <div style="margin-top:16px">
      <button class="btn" data-act="leave">Leave & climb ⬆️</button>
    </div>
  </div></div>`;
}

function restScreen() {
  const healAmount = Math.round(G.maxHp * 0.3 * (hasRelic('boots') ? 1.5 : 1));
  const bootsNote = hasRelic('boots') ? ', boosted by your boots' : '';
  return `
  ${topBar()}
  <div class="panelwrap"><div class="panel">
    <h2>🔥 A Quiet Landing</h2>
    <div class="sub">The Spire holds its breath. ❤️ ${G.hp} / ${G.maxHp} HP ·
      Floor ${G.floor}</div>
    <div class="choices">
      <button class="bigchoice" data-act="rest-heal">
        <h3>🛌 Rest</h3>
        Sleep by the brazier and heal <b>${healAmount} HP</b>
        (30% of max${bootsNote}).
      </button>
      <button class="bigchoice" data-act="rest-upgrade">
        <h3>⚒️ Smith</h3>
        Upgrade one card in your deck permanently — bigger numbers,
        same cost.
      </button>
    </div>
  </div></div>`;
}

function eventScreen() {
  const event = G.event;
  const choiceButtons = event.choices.map((choice, i) => {
    const tooPoor = choice.needGold && G.gold < choice.needGold;
    return `
    <button class="bigchoice" data-act="event" data-i="${i}"
      ${tooPoor ? 'disabled style="opacity:.45"' : ''}>
      <h3>${choice.label}</h3>
      ${choice.sub}${tooPoor ? ' (not enough Gold)' : ''}
    </button>`;
  }).join('');
  return `
  ${topBar()}
  <div class="panelwrap"><div class="panel" style="max-width:900px">
    <div style="font-size:64px">${event.art}</div>
    <h2>${event.title}</h2>
    <div class="sub" style="max-width:680px;margin-left:auto;
      margin-right:auto;line-height:1.55">${event.body}</div>
    <div class="choices" style="flex-wrap:wrap">${choiceButtons}</div>
  </div></div>`;
}

function endScreen(won) {
  const stats = G.stats;
  const story = won
    ? `${G.hero.name} stands over Vesskar's cooling crown as dawn breaks ` +
      `over Emberfall. The deck that did it had ${G.deck.length} cards ` +
      `and ${G.relics.length} relics.`
    : `${G.hero.name} fell on Floor ${G.floor} of 13. The Spire keeps ` +
      'the deck — shuffle up and climb again.';
  const statCells = [
    [G.floor, 'Floor reached'],
    [stats.kills, 'Enemies slain'],
    [stats.elites, 'Elites felled'],
    [stats.cards, 'Cards played'],
    [G.deck.length, 'Deck size'],
    [G.relics.length, 'Relics'],
  ].map(([value, label]) =>
    `<div><b>${value}</b><span>${label}</span></div>`,
  ).join('');
  return `
  ${topBar()}
  <div class="panelwrap"><div class="panel" style="min-width:760px">
    <div style="font-size:70px">${won ? '👑' : '💀'}</div>
    <h2>${won ? 'The Spire Falls Silent' : 'The Climb Ends'}</h2>
    <div class="sub" style="max-width:620px;margin-left:auto;
      margin-right:auto;line-height:1.55">${story}</div>
    <div class="stats">${statCells}</div>
    <div style="display:flex;gap:14px;justify-content:center">
      <button class="btn" data-act="again">↻ Climb again</button>
      <button class="btn ghost" data-act="title">Choose another hero</button>
    </div>
  </div></div>`;
}

// Overlays float above whichever screen is current: the help card, the
// deck viewer, and the two deck pickers (shop removal, rest upgrade).
function overlayHtml() {
  if (!G.overlay) return '';

  if (G.overlay === 'help') {
    return `
    <div class="panelwrap" style="z-index:70">
      <div class="panel" style="max-width:820px;text-align:left">
        <h2 style="text-align:center">How to play</h2>
        <div style="font-size:16px;line-height:1.65">
          🗼 <b>Climb 13 floors.</b> Pick a glowing room on the map; every
          path ends at the 👑 Warden. Beat him to win — hit 0 HP and the
          run ends.<br>
          🂠 <b>Build your deck.</b> After each battle, draft 1 of 3 cards
          (or skip). Elites and treasure grant relics; shops sell cards,
          potions and card removal; rest sites heal or upgrade a card.<br>
          ⚡ <b>Combat.</b> Each turn you draw 5 cards and refill Energy.
          Click a card (or press 1–9); attack cards then ask for a target —
          click an enemy. Press <b>E</b> or End Turn when done.<br>
          ⚔️ <b>Intents.</b> The badge over each enemy shows exactly what
          it will do next: damage, Block, buffs or hexes. Plan your Block
          around it.<br>
          🛡️ <b>Block</b> absorbs damage and expires next turn.
          💥 <b>Vulnerable</b> = +50% damage taken.
          🌀 <b>Weak</b> = −25% damage dealt.
          ☠️ <b>Poison</b> ticks every turn through Block.<br>
          🧪 <b>Potions</b> are free to use — click one any time on your
          turn. Keys: <b>D</b> deck · <b>H</b> help · <b>Esc</b> close.
        </div>
        <div style="text-align:center;margin-top:18px">
          <button class="btn" data-act="close-overlay">Back to the climb</button>
        </div>
      </div>
    </div>`;
  }

  const picking = G.overlay === 'remove' || G.overlay === 'upgrade';
  let title;
  if (G.overlay === 'remove') title = '✂️ Remove a card forever';
  else if (G.overlay === 'upgrade') title = '⚒️ Choose a card to upgrade';
  else title = `🂠 Your Deck — ${G.deck.length} cards`;

  // Sort a copy by cost then name, but keep the real deck index around
  // so a pick still hits the right instance.
  const ordered = G.deck
    .map((inst, i) => ({ inst: inst, i: i }))
    .sort((a, b) =>
      cardDef(a.inst).cost - cardDef(b.inst).cost ||
      a.inst.id.localeCompare(b.inst.id));
  const grid = ordered.map(({ inst, i }) => {
    const alreadyUpgraded = G.overlay === 'upgrade' && inst.up;
    const clickAttrs = picking && !alreadyUpgraded
      ? `data-act="deck-pick" data-i="${i}"` : '';
    return `
    <div class="choice ${alreadyUpgraded ? 'cant' : ''}" ${clickAttrs}>
      ${cardHtml(inst, { static: true })}
      ${alreadyUpgraded ? '<div class="price">Already upgraded</div>' : ''}
    </div>`;
  }).join('');

  const typeCounts = ['attack', 'skill', 'power']
    .map((type) =>
      `${G.deck.filter((card) => CARDS[card.id].type === type).length} ${type}s`)
    .join(' · ');
  const relicSummary = G.relics.length
    ? ' · Relics: ' +
      G.relics.map((id) => RELICS[id].art + ' ' + RELICS[id].name).join(', ')
    : '';

  return `
  <div class="panelwrap" style="z-index:70">
    <div class="panel" style="width:1120px">
      <h2>${title}</h2>
      <div class="sub">${typeCounts}${relicSummary}</div>
      <div class="deckgrid">${grid}</div>
      <div style="margin-top:14px">
        <button class="btn ghost" data-act="close-overlay">
          ${picking ? 'Cancel' : 'Close'}
        </button>
      </div>
    </div>
  </div>`;
}

// The one entry point the engine calls after every state change.
function render() {
  const screens = {
    title: titleScreen,
    map: mapScreen,
    combat: combatScreen,
    reward: rewardScreen,
    shop: shopScreen,
    rest: restScreen,
    event: eventScreen,
    victory: () => endScreen(true),
    defeat: () => endScreen(false),
  };
  const draw = screens[G.screen] || titleScreen;
  screenEl().innerHTML = draw() + overlayHtml();
}
