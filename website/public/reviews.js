// Cycles the App Store reviews one at a time. Pauses while the pointer or
// keyboard focus is on the carousel, and while it's off screen. With reduced
// motion it doesn't advance on its own; the dots still work.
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
      show(i);
      restart();
    });
    dotsEl.append(button);
    return button;
  });

  let active = -1;
  const show = (i) => {
    if (i === active) return;
    active = i;
    items.forEach((li, j) => {
      li.classList.toggle('is-active', j === i);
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

  show(0);
})();
