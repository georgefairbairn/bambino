// Live swipe decks: the Bambino swipe screen built in HTML, with real names
// (deck-names.js) and the app's swipe physics (constants/swipe.ts and
// hooks/use-card-animation.ts, via ads/src/card-visuals.ts).
//
// BambinoDeck(screen, options) fills a .deck-screen and returns { start, stop }.
// - The hero's deck is interactive: until someone touches it, the top card
//   leans halfway and springs back as a nudge. After three swipes (with at
//   least one like) it plays the match moment, which is where the demo ends.
// - The tour's decks (auto) swipe by themselves through an endless stack.
(() => {
  const ALL = window.BAMBINO_NAMES || [];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const THRESHOLD = 120, ROT_RANGE = 200, MAX_ROT = 12, EXIT_X = 493, EXIT_Y = -200;
  const PEEK_SCALE = 0.95, PEEK_Y = 8;
  const lerp = (x, a, b) => {
    if (x <= a[0]) return b[0];
    for (let i = 1; i < a.length; i++)
      if (x <= a[i]) return b[i - 1] + ((x - a[i - 1]) / (a[i] - a[i - 1])) * (b[i] - b[i - 1]);
    return b[b.length - 1];
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const spring = (t) => 1 - Math.cos(t * Math.PI * 2.5) * Math.exp(-t * 6);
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

  const HEART = '<path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.1 4.6 2.6 1-1.5 2.5-2.6 4.6-2.6 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/>';
  const BROKEN = '<path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c1.9 0 3.3.9 4.3 2.2L9.5 10l3 2-1.5 3.5L14 11l-3-2 1.7-2.6c1-1.2 2.3-1.9 3.3-1.9 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/>';
  const SPEAKER = '<svg viewBox="0 0 24 24" fill="#2d1b4e"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>';

  // The screen around the cards: status bar, header, tab bar, match overlay.
  const CHROME = `
    <span class="deck-status">9:41</span>
    <span class="deck-status-r"><i class="deck-signal"></i><i class="deck-battery"></i></span>
    <div class="deck-head">
      <span class="deck-pill"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M7 12h10M10 17h4"/></svg>Filters</span>
      <span class="deck-pill deck-count"><b>0</b><svg viewBox="0 0 24 24" fill="currentColor">${HEART}</svg></span>
    </div>
    <div class="deck-deck"></div>
    <div class="deck-tabs">
      <span><svg viewBox="0 0 24 24" fill="currentColor"><path d="M10.5 3a7.5 7.5 0 0 1 5.9 12.1l4.8 4.8-1.4 1.4-4.8-4.8A7.5 7.5 0 1 1 10.5 3zm0 2.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/></svg>Explore</span>
      <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h12v18l-6-4-6 4z"/></svg>Shortlist</span>
      <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="3.2"/><circle cx="16" cy="8" r="3.2"/><path d="M2.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M10.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/></svg>Matches</span>
      <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>Settings</span>
    </div>
    <div class="deck-match">
      <div class="deck-confetti"></div>
      <div class="deck-match-inner">
        <span class="deck-match-badge">It's a Match!</span>
        <div class="deck-match-name"></div>
        <div class="deck-match-sub">You and your partner both like this name.</div>
      </div>
    </div>`;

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
      <div class="deck-stamp like"><svg viewBox="0 0 24 24" fill="currentColor">${HEART}</svg>LIKE</div>
      <div class="deck-stamp nope"><svg viewBox="0 0 24 24" fill="currentColor">${BROKEN}</svg>NOPE</div>
      <div class="deck-body">
        <span class="deck-gender ${n.g}">${n.g === 'f' ? '👧 Girl' : '👦 Boy'}</span>
        <div class="deck-name">${n.name}</div>
        <div class="deck-line" style="background:${color};--w:${Math.min(300, n.name.length * 27 + 10)}"></div>
        <div class="deck-origin"><span>${n.origin}</span><i class="deck-speak">${SPEAKER}</i></div>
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

  window.BambinoDeck = (screen, opts = {}) => {
    const pick = (names) => names.map((nm) => ALL.find((n) => n.name === nm)).filter(Boolean);
    const names = pick(opts.names || ALL.map((n) => n.name));
    if (!screen.querySelector('.deck-deck')) screen.insertAdjacentHTML('afterbegin', CHROME);
    const deck = screen.querySelector('.deck-deck');
    const count = screen.querySelector('.deck-count');
    const countN = count.querySelector('b');
    const match = screen.querySelector('.deck-match');
    const confetti = screen.querySelector('.deck-confetti');
    const pt = () => deck.offsetWidth / 361;

    // The stack, top card first. Auto decks never run out: each card that
    // leaves is replaced at the bottom by the next name in the list.
    let stack = [];
    let next = 0;
    let likes = 0;
    const addCard = () => {
      if (!opts.auto && next >= names.length) return;
      const el = cardEl(names[next++ % names.length]);
      deck.prepend(el);
      stack.push(el);
      el.style.transform = `translateY(${PEEK_Y * pt()}px) scale(${PEEK_SCALE})`;
      if (stack.length > 2) el.style.visibility = 'hidden';
    };
    for (let i = 0; i < 3; i++) addCard();
    if (stack[0]) stack[0].style.transform = '';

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
      const behind = stack[1];
      if (behind) {
        const t = Math.min(1, Math.abs(x) / EXIT_X);
        behind.style.transform = `translateY(${PEEK_Y * (1 - t) * k}px) scale(${PEEK_SCALE + (1 - PEEK_SCALE) * t})`;
      }
    };

    let busy = false;
    let flying = false;
    let done = false;
    let swipes = 0;
    let lastLiked = null;

    const celebrate = (name) => {
      match.querySelector('.deck-match-name').textContent = name;
      match.classList.add('is-on');
      if (reduce) return;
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
    };

    const fly = async (dir, fromX = 0) => {
      busy = flying = true;
      const el = stack[0];
      await tween(fromX, dir * EXIT_X, 340, easeOut, (x) => paint(el, x));
      el.remove();
      stack.shift();
      addCard();
      if (stack[1]) stack[1].style.visibility = '';
      swipes++;
      if (dir > 0) {
        likes++;
        lastLiked = el.data.name;
        countN.textContent = likes;
        count.classList.remove('is-pop');
        void count.offsetWidth;
        count.classList.add('is-pop');
      }
      if (opts.onSwipe && opts.onSwipe({ swipes, lastLiked, ended: !stack.length })) {
        done = true;
        celebrate(lastLiked || el.data.name);
        return;
      }
      busy = flying = false;
    };

    // Auto: lean as if deciding, then swipe; mostly likes, some passes.
    let running = false;
    let loopId = 0;
    const autoLoop = async (id) => {
      let n = opts.offset || 0;
      await wait(opts.delay || 500);
      while (running && id === loopId) {
        const el = stack[0];
        const dir = [1, -1, 1, 1, -1, 1, -1][n++ % 7];
        busy = true;
        await tween(0, dir * 60, 380, easeInOut, (x) => paint(el, x));
        if (!running || id !== loopId) {
          paint(el, 0);
          busy = false;
          break;
        }
        await wait(120);
        await fly(dir, dir * 60);
        await wait(700);
      }
    };

    // Nudge: until someone touches the deck, the top card leans halfway one
    // way, springs back, and next time the other way.
    let touched = false;
    const nudgeLoop = async (id) => {
      let dir = 1;
      while (running && !touched && id === loopId) {
        await wait(2200);
        if (!running || touched || busy || id !== loopId) continue;
        const el = stack[0];
        busy = true;
        await tween(0, dir * 70, 420, easeInOut, (x) => !touched && paint(el, x));
        if (!touched) await tween(dir * 70, 0, 620, spring, (x) => !touched && paint(el, x));
        if (!touched) paint(el, 0);
        busy = false;
        dir = -dir;
      }
    };

    if (opts.interactive) {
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
        paint(stack[0], drag.x);
      });
      const release = async (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const x = drag.x;
        drag = null;
        if (Math.abs(x) > THRESHOLD) await fly(Math.sign(x), x);
        else {
          busy = true;
          await tween(x, 0, 520, spring, (v) => paint(stack[0], v));
          busy = false;
        }
      };
      deck.addEventListener('pointerup', release);
      deck.addEventListener('pointercancel', release);
      // Once a drag is clearly sideways, stop the browser treating it as a
      // scroll (iOS Safari would otherwise cancel the drag).
      deck.addEventListener(
        'touchmove',
        (e) => {
          if (drag && Math.abs(drag.x) > 4) e.preventDefault();
        },
        { passive: false },
      );
    }

    addEventListener('resize', () => stack[0] && paint(stack[0], 0));

    return {
      start() {
        if (running || reduce) return;
        running = true;
        loopId++;
        if (opts.auto) autoLoop(loopId);
        else if (opts.interactive) nudgeLoop(loopId);
      },
      stop() {
        running = false;
      },
    };
  };

  // The hero's deck
  const screen = document.querySelector('.hero-phone .deck-screen');
  if (!screen) return;
  const hint = document.querySelector('.hero-hint');
  const SWIPES_BEFORE_MATCH = 3;
  const hero = window.BambinoDeck(screen, {
    interactive: true,
    names: ['Olivia', 'Theodore', 'Esme', 'Mia', 'Otto'],
    onSwipe: ({ swipes, lastLiked, ended }) => {
      const over = (swipes >= SWIPES_BEFORE_MATCH && lastLiked) || ended;
      // The demo ends here; the hint becomes a way to carry on in the app.
      if (over) hint.classList.add('is-done');
      return over;
    },
  });
  hint.classList.add('is-live');
  // Only nudge while the phone is on screen.
  new IntersectionObserver(([e]) => (e.isIntersecting ? hero.start() : hero.stop())).observe(screen);
})();
