// Scroll-scrubbed tour. Scroll position sets a target time on the
// app video; the shown frame glides towards it, so the motion follows your
// finger forwards and backwards and eases to a stop instead of freezing.
(() => {
  const tour = document.querySelector('.tour');
  if (!tour) return;
  const you = tour.querySelector('.tour-you video');
  const partner = tour.querySelector('.tour-partner video');
  const offset = Number(partner.dataset.offset);
  const phones = tour.querySelector('.tour-phones');
  const bar = tour.querySelector('.tour-bar span');
  const steps = [...tour.querySelectorAll('.tour-steps li')];
  const ranges = steps.map((li) => [Number(li.dataset.start), Number(li.dataset.end)]);
  const duo = steps.map((li) => li.hasAttribute('data-duo'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wide = matchMedia('(min-width: 900px)');
  const n = steps.length;
  tour.style.setProperty('--steps', n);
  tour.classList.add('is-live');
  you.removeAttribute('autoplay');
  you.loop = false;
  you.pause();

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);

  // iPhone Safari won't load or draw a video's frames until it has played
  // once, so play each one for an instant (muted inline play is allowed),
  // and again on the first touch in case Low Power Mode blocked it.
  const prime = (v) => {
    if (v.dataset.primed) return;
    const p = v.play();
    if (p) p.then(() => { v.pause(); v.dataset.primed = '1'; }).catch(() => {});
  };
  [you, partner].forEach((v) => { v.muted = true; v.load(); prime(v); });
  const primeAll = () => [you, partner].forEach(prime);
  addEventListener('touchstart', primeAll, { passive: true, once: true });
  addEventListener('scroll', primeAll, { passive: true, once: true });

  let cur = 0;
  let d = 0;

  const frame = () => {
    const rect = tour.getBoundingClientRect();
    const vh = innerHeight;
    const stepLen = vh * 0.9;
    const pos = clamp(-rect.top / stepLen, 0, n - 0.0001);
    const i = Math.floor(pos);
    const local = pos - i;

    // Each step's clip plays over the first half of its stretch, then holds.
    const [start, end] = ranges[i];
    const target = reduce ? end - 0.05 : start + (end - 0.05 - start) * smooth(clamp(local / 0.5));
    cur = reduce ? target : cur + (target - cur) * 0.16;
    if (Math.abs(target - cur) < 0.004) cur = target;
    if (you.readyState >= 2 && !you.seeking && Math.abs(you.currentTime - cur) > 0.02) {
      you.currentTime = cur;
    }
    const pt = clamp(cur - offset, 0, (partner.duration || 6) - 0.05);
    if (partner.readyState >= 2 && !partner.seeking && Math.abs(partner.currentTime - pt) > 0.02) {
      partner.currentTime = pt;
    }

    // Partner's phone slides out for the partner steps, then tucks back in.
    const dt = duo[i] ? 1 : 0;
    d = reduce ? dt : d + (dt - d) * 0.1;
    phones.style.setProperty('--d', d.toFixed(4));

    // Phone stands up as the section arrives.
    const enter = reduce ? 1 : smooth(clamp((vh - rect.top) / vh));
    phones.style.setProperty('--e', enter.toFixed(4));

    bar.style.transform = `scaleX(${clamp(pos / n)})`;

    // Captions: on phones they slide through under the phone with the scroll;
    // beside the phone they scroll naturally and the current one brightens.
    steps.forEach((li, j) => {
      // The first and last captions stay put at the ends of the tour.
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

  // Only animate while the tour is on screen.
  let running = false;
  new IntersectionObserver(([entry]) => {
    const was = running;
    running = entry.isIntersecting;
    if (running && !was) requestAnimationFrame(frame);
  }).observe(tour);
})();
