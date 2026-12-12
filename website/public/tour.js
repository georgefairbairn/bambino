// The tour: the phones pin while the section scrolls past. Scrolling picks the
// step; each step's clip plays on a loop by itself (a short hold on its last
// frame, then again), and changing step crossfades to the next clip. The
// partner's phone slides out for the steps marked data-duo, and the captions
// move with the scroll.
(() => {
  const tour = document.querySelector('.tour');
  if (!tour) return;
  const phones = tour.querySelector('.tour-phones');
  const bar = tour.querySelector('.tour-bar span');
  const yours = [...tour.querySelectorAll('.tour-you video')];
  const partners = [...tour.querySelectorAll('.tour-partner video')];
  const steps = [...tour.querySelectorAll('.tour-steps li')];
  const duo = steps.map((li) => li.hasAttribute('data-duo'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wide = matchMedia('(min-width: 900px)');
  const n = steps.length;
  const HOLD = 1200; // ms on a clip's last frame before it plays again

  tour.style.setProperty('--steps', n);
  tour.classList.add('is-live');
  yours[0].removeAttribute('autoplay');
  [...yours, ...partners].forEach((v) => {
    v.loop = false;
    v.pause();
  });

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);

  let active = -1;
  let onScreen = false;
  let holdTimer = 0;

  const playActive = () => {
    clearTimeout(holdTimer);
    if (reduce || !onScreen || active < 0) return;
    const pair = [yours[active], partners[active]].filter(Boolean);
    pair.forEach((v) => {
      v.currentTime = 0;
      v.play().catch(() => {});
    });
  };

  // Loop: when your clip ends, hold its last frame, then play both again.
  yours.forEach((v, i) =>
    v.addEventListener('ended', () => {
      if (i !== active) return;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(playActive, HOLD);
    }),
  );

  const setStep = (i) => {
    if (i === active) return;
    active = i;
    yours.forEach((v, j) => v.classList.toggle('is-on', j === i));
    // The partner's phone keeps its last clip on screen while it slides away.
    if (partners[i]) partners.forEach((v, j) => v.classList.toggle('is-on', j === i));
    // Let the outgoing clips finish fading before they stop.
    setTimeout(() => {
      [...yours, ...partners].forEach((v) => {
        if (v !== yours[active] && v !== partners[active]) v.pause();
      });
    }, 500);
    playActive();
  };

  let d = 0;
  let running = false;

  const frame = () => {
    const rect = tour.getBoundingClientRect();
    const vh = innerHeight;
    const pos = clamp(-rect.top / (vh * 0.9), 0, n - 0.0001);
    setStep(Math.floor(pos));

    // Partner's phone slides out for the partner steps, then tucks back in.
    const dt = duo[active] ? 1 : 0;
    d = reduce ? dt : d + (dt - d) * 0.1;
    phones.style.setProperty('--d', d.toFixed(4));

    // The phones stand up as the section arrives.
    const enter = reduce ? 1 : smooth(clamp((vh - rect.top) / vh));
    phones.style.setProperty('--e', enter.toFixed(4));

    bar.style.transform = `scaleX(${clamp(pos / n)})`;

    // Captions: on phones they slide through under the phones with the scroll;
    // beside the phones they scroll naturally and the current one brightens.
    // The first and last stay put at the ends of the tour.
    steps.forEach((li, j) => {
      let dist = pos - (j + 0.5);
      if ((j === 0 && dist < 0) || (j === n - 1 && dist > 0)) dist = 0;
      if (wide.matches) {
        li.style.opacity = (0.25 + 0.75 * clamp(1 - Math.abs(dist) * 1.6)).toFixed(3);
        li.style.transform = '';
      } else {
        li.style.opacity = clamp(1 - Math.abs(dist) * 2.4).toFixed(3);
        li.style.transform = reduce ? '' : `translateY(${(-dist * 36).toFixed(1)}px)`;
      }
    });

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
      [...yours, ...partners].forEach((v) => v.pause());
    }
  }).observe(tour);

  frame();
})();
