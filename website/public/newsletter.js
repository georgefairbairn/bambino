// Weekly name-ideas signup (website/newsletter/site.mjs). Sends the form
// without leaving the page and shows "check your inbox" in its place. Without
// JavaScript the form still posts and lands on /newsletter/check-email/.
(function () {
  if (window.__bambinoNewsletter) return;
  window.__bambinoNewsletter = true;

  // The confirm page: copy the token from the link into the form.
  var confirm = document.querySelector('.nl-confirm');
  if (confirm) {
    confirm.t.value = new URLSearchParams(location.search).get('t') || '';
    return;
  }

  document.querySelectorAll('.nl-form').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var button = form.querySelector('.nl-button');
      var done = form.querySelector('.nl-done');
      var email = form.email.value.trim();
      button.disabled = true;
      fetch(form.action, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new URLSearchParams(new FormData(form)),
      })
        .then(function (res) {
          return res.json().then(function (body) {
            return { ok: res.ok, body: body };
          });
        })
        .then(function (r) {
          if (!r.ok) throw new Error(r.body && r.body.error);
          form.querySelector('.nl-row').hidden = true;
          form.querySelector('.nl-label').hidden = true;
          form.querySelector('.nl-small').hidden = true;
          done.textContent = form.dataset.done
            ? form.dataset.done.replace('{email}', email)
            : 'Nearly done. We’ve sent a link to ' +
              email +
              '. Tap it to confirm and your first name ideas arrive on Friday.';
          done.hidden = false;
        })
        .catch(function (err) {
          button.disabled = false;
          done.textContent =
            err && err.message === 'email'
              ? 'That email address doesn’t look right. Could you check it?'
              : 'Something went wrong on our side. Please try again in a minute.';
          done.hidden = false;
        });
    });
  });
})();
