// Cycles the App Store reviews one at a time. Swipe or drag the card, or use
// the arrows or dots, to move between them. Pauses while the pointer or
// keyboard focus is on the carousel, and while it's off screen. With reduced
// motion it doesn't advance on its own.
(() => {
  const section = document.querySelector('.reviews');
  if (!section) return;

  const items = [...section.querySelectorAll('.reviews-list li')];
  const dotsEl = section.querySelector('.reviews-dots');
  const carousel = section.querySelector('.reviews-carousel');
  if (items.length < 2) return;

  const INTERVAL = 6000;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  section.classList.add('is-live');

  const dots = items.map((li, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `Review ${i + 1} of ${items.length}`);
    button.addEventListener('click', () => {
      show(i, i < active);
      restart();
    });
    dotsEl.append(button);
    return button;
  });

  let active = -1;
  // Moving forward, the old card leaves to the left and the new one comes in
  // from the right; moving back, the other way round.
  const show = (i, back = false) => {
    if (i === active) return;
    active = i;
    items.forEach((li, j) => {
      li.classList.toggle('is-active', j === i);
      li.classList.toggle('is-past', j !== i && !back);
      li.setAttribute('aria-hidden', String(j !== i));
    });
    dots.forEach((dot, j) => dot.setAttribute('aria-current', String(j === i)));
  };

  let timer = null;
  let paused = false;
  let visible = false;
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  const restart = () => {
    stop();
    if (reduceMotion || paused || !visible) return;
    timer = setInterval(() => show((active + 1) % items.length), INTERVAL);
  };

  const pause = (value) => {
    paused = value;
    restart();
  };
  carousel.addEventListener('mouseenter', () => pause(true));
  carousel.addEventListener('mouseleave', () => pause(false));
  carousel.addEventListener('focusin', () => pause(true));
  carousel.addEventListener('focusout', () => pause(false));

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    restart();
  }).observe(section);

  const step = (by) => {
    show((active + by + items.length) % items.length, by < 0);
    restart();
  };
  section.querySelector('.reviews-prev').addEventListener('click', () => step(-1));
  section.querySelector('.reviews-next').addEventListener('click', () => step(1));

  // Swipe (touch) or drag (mouse): the card follows, and past 50px it moves on.
  let drag = null;
  carousel.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, a')) return;
    drag = { x0: e.clientX, y0: e.clientY, dx: 0, id: e.pointerId, horizontal: null };
  });
  carousel.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (drag.horizontal === null && Math.hypot(dx, dy) > 6) {
      drag.horizontal = Math.abs(dx) > Math.abs(dy);
      if (drag.horizontal) {
        carousel.setPointerCapture(e.pointerId);
        carousel.classList.add('is-dragging');
        pause(true);
      }
    }
    if (!drag.horizontal) return;
    drag.dx = dx;
    items[active].style.setProperty('--drag', `${dx * 0.6}px`);
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { dx, horizontal } = drag;
    drag = null;
    if (!horizontal) return;
    carousel.classList.remove('is-dragging');
    items[active].style.removeProperty('--drag');
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
    pause(false);
  };
  carousel.addEventListener('pointerup', release);
  carousel.addEventListener('pointercancel', release);
  // Don't let the browser start a text selection or image drag on the card.
  carousel.addEventListener('dragstart', (e) => e.preventDefault());

  show(0);
})();
