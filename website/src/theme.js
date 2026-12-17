// Sun/moon switch in the header. The head script sets data-theme before paint
// (saved choice, else the device setting); this flips it and remembers the choice.
(function () {
  var root = document.documentElement;
  var btn = document.querySelector('.theme-btn');
  if (!btn) return;
  function label() {
    btn.setAttribute(
      'aria-label',
      root.dataset.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
    );
  }
  label();
  btn.addEventListener('click', function () {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch (e) {}
    label();
    if (window.bambinoTrack) window.bambinoTrack('theme_switch', { theme: root.dataset.theme });
  });
})();
