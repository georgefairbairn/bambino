// A live swipe deck in the hero. Same names, numbers and swipe
// physics as the app (constants/swipe.ts, hooks/use-card-animation.ts, via
// ads/src/card-visuals.ts). Until someone touches it, the top card leans
// halfway and springs back as a nudge. After three swipes (with at least one
// like) it plays the match moment, which is where the demo ends.
(() => {
  const screen = document.querySelector('.deck-screen');
  if (!screen) return;
  const deck = screen.querySelector('.deck-deck');
  const count = screen.querySelector('.deck-count');
  const countN = count.querySelector('b');
  const match = screen.querySelector('.deck-match');
  const confetti = screen.querySelector('.deck-confetti');
  const hint = document.querySelector('.hero-hint');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Real rows (ads/src/names.ts SITE_CAST).
  const NAMES = [
    { name: 'Olivia', g: 'f', origin: '🏛️ Latin', rank: 1, ranks: [2, 2, 2, 2, 2, 1, 1, 1, 1, 1],
      meaning: "Derived from the Latin word 'oliva' meaning olive tree. The olive branch is a symbol of peace, giving this name connotations of harmony and beauty." },
    { name: 'Otto', g: 'm', origin: '🇩🇪 Germanic', rank: 282, ranks: [630, 544, 526, 478, 431, 429, 389, 335, 311, 282],
      meaning: "A strong and classic name derived directly from the Old High German element 'aud' or 'od' meaning 'wealth,' 'fortune,' or 'prosperity.'" },
    { name: 'Mia', g: 'f', origin: '🇸🇪 Nordic', rank: 6, ranks: [6, 6, 6, 6, 7, 8, 8, 8, 8, 6],
      meaning: 'A Scandinavian diminutive of Maria, meaning beloved or wished-for child. Mia is short, sweet, and internationally recognized.' },
    { name: 'Theodore', g: 'm', origin: '🇬🇷 Greek', rank: 7, ranks: [126, 99, 83, 61, 44, 36, 23, 10, 10, 7],
      meaning: 'From the Greek name Theodoros meaning gift of God. Theodore Roosevelt made this name synonymous with adventurous leadership.' },
    { name: 'Esme', g: 'f', origin: '🇫🇷 French', rank: 325, ranks: [812, 680, 682, 585, 548, 426, 396, 377, 303, 325], match: true,
      meaning: "Esme comes from the Old French word 'esmé,' meaning 'esteemed' or 'beloved,' and was historically used in Scotland where it was brought by French courtiers." },
  ];

  const THRESHOLD = 120, ROT_RANGE = 200, MAX_ROT = 12, EXIT_X = 493, EXIT_Y = -200;
  const PEEK_SCALE = 0.95, PEEK_Y = 8;
  const lerp = (x, a, b) => {
    if (x <= a[0]) return b[0];
    for (let i = 1; i < a.length; i++)
      if (x <= a[i]) return b[i - 1] + ((x - a[i - 1]) / (a[i] - a[i - 1])) * (b[i] - b[i - 1]);
    return b[b.length - 1];
  };

  const heart = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.1 4.6 2.6 1-1.5 2.5-2.6 4.6-2.6 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/></svg>';
  const broken = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c1.9 0 3.3.9 4.3 2.2L9.5 10l3 2-1.5 3.5L14 11l-3-2 1.7-2.6c1-1.2 2.3-1.9 3.3-1.9 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/></svg>';
  const speaker = '<svg viewBox="0 0 24 24" fill="#2d1b4e"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>';

  const spark = (ranks, color) => {
    const max = Math.max(...ranks), min = Math.min(...ranks);
    const pts = ranks.map((r, i) => `${(i / 9) * 106 + 2},${max === min ? 14 : 2 + ((r - min) / (max - min)) * 24}`);
    return `<svg viewBox="0 0 110 28" fill="none"><polyline points="${pts.join(' ')}" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  };

  const cardEl = (n) => {
    const el = document.createElement('div');
    const color = n.g === 'f' ? '#ff8fb1' : '#60a5fa';
    el.className = 'deck-card';
    el.innerHTML = `
      <div class="deck-wash like"></div><div class="deck-wash nope"></div>
      <div class="deck-stamp like">${heart}LIKE</div>
      <div class="deck-stamp nope">${broken}NOPE</div>
      <div class="deck-body">
        <span class="deck-gender ${n.g}">${n.g === 'f' ? '👧 Girl' : '👦 Boy'}</span>
        <div class="deck-name">${n.name}</div>
        <div class="deck-line" style="background:${color};--w:${Math.min(300, n.name.length * 27 + 10)}"></div>
        <div class="deck-origin"><span>${n.origin}</span><i class="deck-speak">${speaker}</i></div>
        <div class="deck-meaning">${n.meaning}</div>
        <div class="deck-stats">
          <div><b>RANK</b><strong>#${n.rank}</strong></div>
          <div><b>10 YEAR TREND</b>${spark(n.ranks, color)}</div>
        </div>
      </div>`;
    el.parts = {
      body: el.querySelector('.deck-body'),
      washL: el.querySelector('.deck-wash.like'),
      washN: el.querySelector('.deck-wash.nope'),
      stampL: el.querySelector('.deck-stamp.like'),
      stampN: el.querySelector('.deck-stamp.nope'),
    };
    el.data = n;
    return el;
  };

  let cards = [];
  let index = 0;
  let likes = 0;
  const pt = () => deck.offsetWidth / 361;

  const paint = (el, x) => {
    // x in points, as the app measures it
    const p = x / THRESHOLD, a = Math.abs(p), k = pt();
    const y = EXIT_Y * -0.3 * Math.min(1, Math.abs(x) / EXIT_X);
    const rot = lerp(x, [-ROT_RANGE, 0, ROT_RANGE], [MAX_ROT, 0, -MAX_ROT]);
    el.style.transform = `translate(${x * k}px, ${y * k}px) rotate(${rot}deg)`;
    el.style.borderWidth = `${lerp(a, [0, 0.5], [5, 0]) * k}px`;
    el.parts.body.style.opacity = lerp(a, [0, 0.5], [1, 0]);
    el.parts.washL.style.opacity = lerp(p, [0, 0.3, 1], [0, 0.5, 1]);
    el.parts.washN.style.opacity = lerp(-p, [0, 0.3, 1], [0, 0.5, 1]);
    el.parts.stampL.style.opacity = lerp(p, [0, 0.1, 0.25], [0, 0.5, 1]);
    el.parts.stampN.style.opacity = lerp(-p, [0, 0.1, 0.25], [0, 0.5, 1]);
    el.parts.stampL.style.transform = `scale(${lerp(p, [0, 0.2, 0.5, 0.7], [0.6, 0.8, 1.2, 1])}) rotate(${lerp(p, [0, 0.3, 0.6], [0, -8, 0])}deg)`;
    el.parts.stampN.style.transform = `scale(${lerp(-p, [0, 0.2, 0.5, 0.7], [0.6, 0.8, 1.2, 1])}) rotate(${lerp(-p, [0, 0.3, 0.6], [0, 8, 0])}deg)`;
    const next = cards[index + 1];
    if (next) {
      const t = Math.min(1, Math.abs(x) / EXIT_X);
      next.style.transform = `translateY(${PEEK_Y * (1 - t) * k}px) scale(${PEEK_SCALE + (1 - PEEK_SCALE) * t})`;
    }
  };

  const build = () => {
    deck.innerHTML = '';
    cards = NAMES.map(cardEl);
    [...cards].reverse().forEach((c) => deck.append(c));
    index = 0;
    cards.forEach((c, i) => i > 0 && (c.style.transform = `translateY(${PEEK_Y * pt()}px) scale(${PEEK_SCALE})`));
    cards.slice(2).forEach((c) => (c.style.visibility = 'hidden'));
  };

  const tween = (from, to, ms, ease, onStep) =>
    new Promise((resolve) => {
      if (reduce) ms = 1;
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / ms);
        onStep(from + (to - from) * ease(t));
        t < 1 ? requestAnimationFrame(step) : resolve();
      };
      requestAnimationFrame(step);
    });
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const spring = (t) => 1 - Math.cos(t * Math.PI * 2.5) * Math.exp(-t * 6);

  let busy = false;
  let swipes = 0;
  let lastLiked = null;
  let done = false;
  let flying = false;
  const SWIPES_BEFORE_MATCH = 3;

  const fly = async (dir, fromX = 0) => {
    busy = flying = true;
    const el = cards[index];
    await tween(fromX, dir * EXIT_X, 340, easeOut, (x) => paint(el, x));
    el.remove();
    swipes++;
    if (dir > 0) {
      likes++;
      lastLiked = el.data.name;
      countN.textContent = likes;
      count.classList.remove('is-pop');
      void count.offsetWidth;
      count.classList.add('is-pop');
    }
    index++;
    if (cards[index + 1]) cards[index + 1].style.visibility = '';
    // Three swipes with at least one like (or the last card): it's a match.
    if ((swipes >= SWIPES_BEFORE_MATCH && lastLiked) || index >= cards.length) {
      done = true;
      celebrate(lastLiked || el.data.name);
      return;
    }
    busy = flying = false;
  };

  const celebrate = async (name) => {
    match.querySelector('.deck-match-name').textContent = name;
    match.classList.add('is-on');
    if (!reduce) {
      confetti.innerHTML = '';
      const colors = ['#34d399', '#ff8fb1', '#a78bfa', '#fbbf24', '#60a5fa'];
      for (let i = 0; i < 46; i++) {
        const c = document.createElement('i');
        c.style.left = `${Math.random() * 100}%`;
        c.style.background = colors[i % colors.length];
        c.style.setProperty('--dx', `${(Math.random() - 0.5) * 80}px`);
        c.style.setProperty('--r', `${(Math.random() - 0.5) * 720}deg`);
        c.style.animationDelay = `${Math.random() * 0.5}s`;
        confetti.append(c);
      }
    }
    // The demo ends here; the hint becomes a way to carry on in the app.
    hint.classList.add('is-done');
  };

  // Nudge: until someone touches the deck, the top card leans halfway one
  // way, springs back, and next time the other way.
  let touched = false;
  const nudge = async () => {
    let dir = 1;
    while (!touched) {
      await new Promise((r) => setTimeout(r, 2200));
      if (touched || busy || document.hidden) continue;
      const rect = screen.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) continue;
      const el = cards[index];
      busy = true;
      await tween(0, dir * 70, 420, easeInOut, (x) => !touched && paint(el, x));
      if (!touched) await tween(dir * 70, 0, 620, spring, (x) => !touched && paint(el, x));
      if (!touched) paint(el, 0);
      busy = false;
      dir = -dir;
    }
  };

  // Drag
  let drag = null;
  deck.addEventListener('pointerdown', (e) => {
    if (done || flying) return;
    touched = true;
    busy = false;
    drag = { x0: e.clientX, x: 0, id: e.pointerId };
    deck.setPointerCapture(e.pointerId);
  });
  deck.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = (e.clientX - drag.x0) / pt();
    paint(cards[index], drag.x);
  });
  const release = async (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const x = drag.x;
    drag = null;
    if (Math.abs(x) > THRESHOLD) await fly(Math.sign(x), x);
    else {
      busy = true;
      await tween(x, 0, 520, spring, (v) => paint(cards[index], v));
      busy = false;
    }
  };
  deck.addEventListener('pointerup', release);
  deck.addEventListener('pointercancel', release);

  build();
  hint.classList.add('is-live');
  addEventListener('resize', () => cards[index] && paint(cards[index], 0));
  // With reduced motion there's no nudge; dragging still works.
  if (!reduce) nudge();
})();
