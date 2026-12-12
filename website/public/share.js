// Copy buttons on /share/. data-copy holds the text itself; data-copy-from
// names an element whose paragraphs are copied, separated by blank lines.
document.querySelectorAll('.copy-button').forEach((button) => {
  const label = button.textContent;
  button.addEventListener('click', async () => {
    let text = button.dataset.copy;
    if (!text) {
      const source = document.getElementById(button.dataset.copyFrom);
      const paragraphs = source.matches('p') ? [source] : [...source.querySelectorAll('p')];
      text = paragraphs.map((p) => p.textContent.trim()).join('\n\n');
    }
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select and copy';
    }
    setTimeout(() => (button.textContent = label), 2000);
  });
});
