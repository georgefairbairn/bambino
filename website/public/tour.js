// The tour: the phones pin while the section scrolls past. Scrolling picks the
// step. The first step is two live decks (deck.js) that swipe by themselves
// through an endless stack; the other steps' clips play on a loop by
// themselves (a short hold on the last frame, which dissolves into the start). Changing step crossfades to the next clip, slides the
// partner's phone out or in (steps marked data-duo) and swaps the caption,
// each on a short CSS transition so it stays snappy whatever the scroll does.
(() => {
  const tour = document.querySelector('.tour');
  if (!tour) return;
  const phones = tour.querySelector('.tour-phones');
  const bar = tour.querySelector('.tour-bar span');
  const yours = [...tour.querySelectorAll('.tour-you .tour-clip')];
  const partners = [...tour.querySelectorAll('.tour-partner .tour-clip')];
  const steps = [...tour.querySelectorAll('.tour-steps li')];
  const duo = steps.map((li) => li.hasAttribute('data-duo'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const n = steps.length;
  const HOLD = 900; // ms on a clip's last frame before it plays again

  tour.style.setProperty('--steps', n);
  tour.classList.add('is-live');
  // Each clip is a video or a live deck; both get play() and pause().
  const isVideo = (el) => el.tagName === 'VIDEO';
  const decks = new Map();
  const youNames = ['Hazel', 'Felix', 'Ivy', 'Silas', 'Nora', 'Ezra', 'Violet', 'Leo', 'Isla', 'Milo', 'Aurora', 'Jasper'];
  const partnerNames = ['Clara', 'Finn', 'Iris', 'Hugo', 'Margot', 'Juniper', 'Elodie', 'Esme', 'Mia', 'Theodore', 'Olivia', 'Otto'];
  if (window.BambinoDeck) {
    [...yours, ...partners]
      .filter((el) => !isVideo(el))
      .forEach((el) => {
        const partner = partners.includes(el);
        decks.set(
          el,
          window.BambinoDeck(el, {
            auto: true,
            names: partner ? partnerNames : youNames,
            offset: partner ? 3 : 0,
            delay: partner ? 1100 : 400,
          }),
        );
      });
  }
  const play = (el) => {
    if (isVideo(el)) {
      el.currentTime = 0;
      el.play().catch(() => {});
    } else decks.get(el)?.start();
  };
  const pause = (el) => (isVideo(el) ? el.pause() : decks.get(el)?.stop());
  [...yours, ...partners].forEach((el) => {
    if (isVideo(el)) el.loop = false;
    pause(el);
  });

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);

  let active = -1;
  let onScreen = false;
  let holdTimer = 0;

  const playActive = () => {
    clearTimeout(holdTimer);
    if (reduce || !onScreen || active < 0) return;
    [yours[active], partners[active]].filter(Boolean).forEach(play);
  };

  // Looping back to the start would jump, so each phone has a canvas that
  // holds a copy of the last frame over the restarted clip and fades it out:
  // the end dissolves into the beginning.
  const covers = [...tour.querySelectorAll('.tour-phones .phone')].map((phone) => {
    const c = document.createElement('canvas');
    c.className = 'tour-loop';
    phone.insertBefore(c, phone.querySelector('.island'));
    return c;
  });
  const coverFor = (v) => covers[yours.includes(v) ? 0 : 1];

  const loopActive = () => {
    const pair = [yours[active], partners[active]].filter((v) => v && isVideo(v));
    pair.forEach((v) => {
      const c = coverFor(v);
      try {
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0);
        c.classList.remove('is-fading');
        c.classList.add('is-on');
      } catch {
        return;
      }
      v.addEventListener(
        'playing',
        () => {
          // Let the first new frame paint, then dissolve.
          requestAnimationFrame(() => {
            c.classList.add('is-fading');
            c.classList.remove('is-on');
          });
        },
        { once: true },
      );
    });
    playActive();
  };

  // Loop: when your clip ends, hold its last frame, then play both again.
  yours.forEach((v, i) =>
    isVideo(v) && v.addEventListener('ended', () => {
      if (i !== active) return;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(loopActive, HOLD);
    }),
  );

  // The incoming clip fades in on top of the outgoing one, which stays fully
  // visible underneath until it's covered, so the screen never dims.
  const swap = (list, i) => {
    list.forEach((v, j) => {
      v.classList.toggle('is-prev', v.classList.contains('is-on') && j !== i);
      v.classList.toggle('is-on', j === i);
    });
  };

  let swapTimer = 0;
  const setStep = (i) => {
    if (i === active) return;
    active = i;
    covers.forEach((c) => c.classList.remove('is-on', 'is-fading'));
    swap(yours, i);
    // The partner's phone keeps its last clip on screen while it slides away.
    if (partners[i]) swap(partners, i);
    phones.classList.toggle('is-duo', duo[i]);
    steps.forEach((li, j) => {
      li.classList.toggle('is-on', j === i);
      li.classList.toggle('is-past', j < i);
    });
    clearTimeout(swapTimer);
    swapTimer = setTimeout(() => {
      [...yours, ...partners].forEach((v) => {
        v.classList.remove('is-prev');
        if (v !== yours[active] && v !== partners[active]) pause(v);
      });
    }, 350);
    playActive();
  };

  // Size the pair so the two phones fill the stage's width, never larger than
  // a single phone.
  const fit = () => {
    const stage = phones.parentElement;
    const cs = getComputedStyle(stage);
    const width = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const phone = phones.querySelector('.phone').offsetWidth;
    const gap = parseFloat(getComputedStyle(phones).getPropertyValue('--gap')) || 8;
    phones.style.setProperty('--s', Math.min(0.94, (width - gap * 2) / (2 * phone)).toFixed(3));
  };
  fit();
  addEventListener('resize', fit);

  let running = false;

  const frame = () => {
    const rect = tour.getBoundingClientRect();
    const vh = innerHeight;
    const pos = clamp(-rect.top / (vh * 0.75), 0, n - 0.0001);
    setStep(Math.floor(pos));

    // The phones stand up as the section arrives.
    const enter = reduce ? 1 : smooth(clamp((vh - rect.top) / vh));
    phones.style.setProperty('--e', enter.toFixed(4));

    bar.style.transform = `scaleX(${clamp(pos / n)})`;

    if (running) requestAnimationFrame(frame);
  };

  // Only animate and play while the tour is on screen.
  new IntersectionObserver(([entry]) => {
    const was = running;
    running = onScreen = entry.isIntersecting;
    if (running && !was) {
      requestAnimationFrame(frame);
      playActive();
    }
    if (!running) {
      clearTimeout(holdTimer);
      [...yours, ...partners].forEach(pause);
    }
  }).observe(tour);

  frame();
})();
