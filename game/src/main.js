// Emberfall Spire — boot and input.
//
// Wires the static page to the engine: stage scaling, the drifting ember
// particles, one delegated click handler for every data-act control the
// renderer emits, keyboard shortcuts, hover tooltips, and the staged
// screenshot scenes (?shot=combat|map|reward|boss&seed=42) which reach
// their poses through the game's own functions rather than mock markup.

// The stage is authored at 1280x720 and scaled to fit any window.
function fitStage() {
  const stage = document.getElementById('stage');
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  stage.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);

// Slow embers (and the odd cold mote) rising over the backdrop.
function emberBackdrop() {
  const canvas = document.getElementById('embers');
  const ctx = canvas.getContext('2d');
  const motes = Array.from({ length: 90 }, () => ({
    x: Math.random() * 1280,
    y: Math.random() * 720,
    radius: 0.8 + Math.random() * 2.4,
    rise: 0.25 + Math.random() * 0.8,
    swayPhase: Math.random() * Math.PI * 2,
    warm: Math.random() < 0.75,
  }));

  function tick() {
    ctx.clearRect(0, 0, 1280, 720);
    for (const mote of motes) {
      mote.y -= mote.rise;
      mote.swayPhase += 0.012;
      mote.x += Math.sin(mote.swayPhase) * 0.45;
      if (mote.y < -6) {
        mote.y = 726;
        mote.x = Math.random() * 1280;
      }
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
      ctx.fillStyle = mote.warm
        ? 'rgba(255,150,70,.75)'
        : 'rgba(190,220,255,.6)';
      ctx.shadowColor = mote.warm ? '#ff7a3c' : '#9ad0ff';
      ctx.shadowBlur = 8;
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    requestAnimationFrame(tick);
  }
  tick();
}

// ------------------------------------------------------------ mouse input
// Every interactive element carries data-act; one delegated listener
// routes them all, so full re-renders never orphan handlers.
const clickActions = {
  hero(el) {
    newRun(el.dataset.id, (Date.now() % 1000000000) || 7);
  },
  node(el) {
    enterNode(+el.dataset.c, +el.dataset.r);
  },
  card(el) {
    const index = +el.dataset.i;
    const combat = G.combat;
    if (combat && combat.selected === index) {
      combat.selected = -1;
      render();
    } else {
      playCard(index, null);
    }
  },
  foe(el) {
    const index = +el.dataset.i;
    const combat = G.combat;
    if (!combat) return;
    if (combat.potionSel >= 0) usePotion(combat.potionSel, index);
    else if (combat.selected >= 0) playCard(combat.selected, index);
  },
  potion(el) {
    usePotion(+el.dataset.i, null);
  },
  endturn() {
    endTurn();
  },
  'reward-card'(el) {
    claimReward(el.dataset.id);
  },
  'reward-skip'() {
    claimReward(null);
  },
  'buy-card'(el) {
    buyCard(+el.dataset.i);
  },
  'buy-relic'() {
    buyRelic();
  },
  'buy-potion'(el) {
    buyPotion(+el.dataset.i);
  },
  'buy-remove'() {
    buyRemove();
  },
  leave() {
    backToMap();
  },
  'rest-heal'() {
    restHeal();
  },
  'rest-upgrade'() {
    G.overlay = 'upgrade';
    render();
  },
  event(el) {
    eventChoice(+el.dataset.i);
  },
  deck() {
    G.overlay = 'deck';
    render();
  },
  help() {
    G.overlay = 'help';
    render();
  },
  'close-overlay'() {
    G.overlay = null;
    render();
  },
  'deck-pick'(el) {
    const index = +el.dataset.i;
    if (G.overlay === 'remove') {
      removeCardAt(index);
    } else if (G.overlay === 'upgrade') {
      G.overlay = null;
      restUpgrade(index);
    }
  },
  mute() {
    Sfx.toggleMute();
    render();
  },
  again() {
    newRun(G.hero.id, (Date.now() % 1000000000) || 11);
  },
  title() {
    G.screen = 'title';
    G.hero = null;
    G.overlay = null;
    render();
  },
};

document.addEventListener('click', (event) => {
  Sfx.unlock(); // first gesture is what lets WebAudio start at all
  const el = event.target.closest('[data-act]');
  if (!el) return;
  const action = clickActions[el.dataset.act];
  if (action) action(el);
});

// --------------------------------------------------------- keyboard input
// 1-9 play hand cards, E/space ends the turn, D deck, H help, Esc backs
// out of overlays and targeting.
document.addEventListener('keydown', (event) => {
  const combat = G.combat;

  if (event.key === 'Escape') {
    if (G.overlay) {
      G.overlay = null;
      render();
    } else if (combat && (combat.selected >= 0 || combat.potionSel >= 0)) {
      combat.selected = -1;
      combat.potionSel = -1;
      render();
    }
    return;
  }
  if (G.overlay) return;

  const key = event.key.toLowerCase();
  if (key === 'd') {
    if (G.hero) {
      G.overlay = 'deck';
      render();
    }
    return;
  }
  if (key === 'h') {
    G.overlay = 'help';
    render();
    return;
  }

  if (G.screen !== 'combat' || !combat || combat.busy) return;
  if (event.key >= '1' && event.key <= '9') {
    const index = +event.key - 1;
    if (index < combat.hand.length) playCard(index, null);
  } else if (key === 'e' || event.key === ' ') {
    event.preventDefault();
    endTurn();
  } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    const anyAlive = combat.foes.some((foe) => !foe.dead);
    if (!anyAlive) return;
    if (combat.selected < 0 && combat.hand.length) combat.selected = 0;
    render();
  }
});

// Hover tooltips follow the pointer, clamped inside the scaled stage.
document.addEventListener('mousemove', (event) => {
  const tip = document.getElementById('tooltip');
  const el = event.target.closest('[data-tip]');
  if (!el) {
    tip.style.display = 'none';
    return;
  }
  const stageRect = document.getElementById('stage').getBoundingClientRect();
  const scale = stageRect.width / 1280;
  tip.innerHTML = el.dataset.tip;
  tip.style.display = 'block';
  const x = Math.min((event.clientX - stageRect.left) / scale + 16, 1280 - 316);
  const y = Math.min((event.clientY - stageRect.top) / scale + 18, 720 - 110);
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
});

// ------------------------------------------------------ screenshot scenes
// ?shot=combat|map|reward|boss&seed=42 poses a believable mid-run state
// for the entry screenshots. Everything is arranged through the real
// run/combat functions, then a few fields are nudged so the frame reads
// well: a stocked belt, extra relics, a hand worth looking at.
function stageShot(kind, seed) {
  if (kind === 'title') {
    G.screen = 'title';
    render();
    return;
  }

  newRun(kind === 'boss' ? 'witch' : 'knight', seed);
  G.gold = 187;
  ['lantern', 'whetstone', 'bloodvial'].forEach(gainRelic);
  gainPotion('fire');
  gainPotion('heal');
  ['cleave', 'twin', 'ironwall', 'warcry', 'emberbolt'].forEach((id) => {
    G.deck.push({ id: id, up: id === 'cleave' });
  });

  if (kind === 'map') {
    for (let c = 0; c < 5; c++) G.map[c][0].done = true;
    G.curNode = { c: 4, r: G.map[4][0].r };
    G.floor = 5;
    G.hp = 61;
    G.screen = 'map';
    render();
    return;
  }

  if (kind === 'reward') {
    G.floor = 6;
    G.hp = 54;
    G.reward = {
      gold: 64,
      cards: ['firestorm', 'warcry', 'catalyst'],
      potion: 'strength',
      relic: 'snakeeye',
      from: 'elite',
    };
    G.screen = 'reward';
    render();
    return;
  }

  const isBoss = kind === 'boss';
  G.floor = isBoss ? 13 : 7;
  G.hp = isBoss ? 47 : 63;
  startCombat(isBoss ? 'boss' : 'battle');
  const combat = G.combat;

  if (!isBoss) {
    combat.foes = [makeFoe('cultist'), makeFoe('spider')];
    combat.foes[0].hp = 24;
    combat.foes[0].str = 2;
    combat.foes[0].vuln = 2;
    foeMove(combat.foes[0]);
    combat.foes[1].hp = 19;
    combat.foes[1].poison = 4;
    combat.foes[1].block = 7;
    foeMove(combat.foes[1]);
    combat.hand = [
      { id: 'cleave', up: true },
      { id: 'bash', up: false },
      { id: 'ironwall', up: false },
      { id: 'twin', up: false },
      { id: 'kindle', up: false },
      { id: 'warcry', up: false },
    ];
    combat.block = 9;
    combat.str = 2;
    combat.energy = 3;
    G.log = [
      'Cinder Cultist gains 2 Strength!',
      'You play Cleave+.',
      'Widow Spider is poisoned (4).',
    ];
  } else {
    const warden = combat.foes[0];
    warden.hp = 112;
    warden.poison = 9;
    warden.vuln = 1;
    warden.str = 3;
    foeMove(warden);
    combat.hand = [
      { id: 'corpseburst', up: false },
      { id: 'venomdart', up: true },
      { id: 'poisoncloud', up: false },
      { id: 'guard', up: true },
      { id: 'hex', up: false },
      { id: 'battletrance', up: false },
    ];
    combat.block = 12;
    combat.energy = 4;
    G.log = [
      'Vesskar, the Ember Warden, bars the summit!',
      'Poison eats at the Warden (9).',
    ];
  }

  combat.discard = [
    { id: 'strike', up: false },
    { id: 'guard', up: false },
    { id: 'strike', up: false },
  ];
  render();
}

// ------------------------------------------------------------------- boot
(function boot() {
  paintBackground();
  fitStage();
  emberBackdrop();
  const params = new URLSearchParams(location.search);
  const seed = parseInt(params.get('seed') || '42', 10) || 42;
  if (params.get('shot')) {
    stageShot(params.get('shot'), seed);
  } else {
    G.screen = 'title';
    render();
  }
})();
