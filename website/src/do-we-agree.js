// "Do we agree?" (/do-we-agree/): a baby name game for two.
//
// One partner swipes through 20 names and sends a link. The other swipes the
// same 20 and both see the names they each liked. Nothing is stored anywhere:
// the deck and the picks travel in the link's #fragment, which browsers never
// send to a server. Names come from /do-we-agree/pool-v1.json (built by
// kit/game/make-pool.mjs); links hold positions in that list, so a published
// pool never changes.
(function () {
  'use strict';
  var POOL_VERSION = 1;
  var DECK_SIZE = 20;
  var root = document.getElementById('dwa');
  if (!root) return;
  var track = function (event, props) {
    if (window.bambinoTrack) window.bambinoTrack(event, props || {});
  };

  // ---- Small helpers -------------------------------------------------------

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // mulberry32: a tiny seeded random generator, so both partners get the same deck.
  function rng(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function cleanName(s) {
    return String(s || '')
      .replace(/[^\p{L}\p{M}' -]/gu, '')
      .trim()
      .slice(0, 20);
  }

  var DECKS = { g: 'girl', b: 'boy', x: 'both' };

  // Picks are a 20-bit mask, scrambled with the seed so a link doesn't show
  // them at a glance.
  function scramble(mask, seed) {
    return (mask ^ (Math.floor(rng(seed ^ 0x5bd1e995)() * 0x100000) & 0xfffff)) >>> 0;
  }

  // Link fragment: v.deck.seed.maskA[.maskB]~nameA[~nameB]
  function encode(game) {
    var parts = [
      POOL_VERSION,
      game.deck,
      game.seed.toString(36),
      scramble(game.picks[0], game.seed).toString(36),
    ];
    if (game.picks[1] != null) parts.push(scramble(game.picks[1], game.seed).toString(36));
    var names = [game.names[0] || ''];
    if (game.picks[1] != null) names.push(game.names[1] || '');
    return parts.join('.') + '~' + names.map(encodeURIComponent).join('~');
  }

  function decode(hash) {
    var m = /^#?(\d+)\.([gbx])\.([0-9a-z]+)\.([0-9a-z]+)(?:\.([0-9a-z]+))?~([^~]*)(?:~(.*))?$/.exec(
      hash,
    );
    if (!m || +m[1] !== POOL_VERSION) return null;
    var seed = parseInt(m[3], 36);
    var picks = [scramble(parseInt(m[4], 36), seed)];
    if (m[5]) picks.push(scramble(parseInt(m[5], 36), seed));
    var names = [cleanName(safeDecode(m[6]))];
    if (m[5]) names.push(cleanName(safeDecode(m[7] || '')));
    return { deck: m[2], seed: seed, picks: picks, names: names };
  }

  function safeDecode(s) {
    try {
      return decodeURIComponent(s);
    } catch (e) {
      return '';
    }
  }

  function dealDeck(pool, deck, seed) {
    var rand = rng(seed);
    function draw(sex, n) {
      var bucket = pool.filter(function (p) {
        return p[2] === sex;
      });
      for (var i = bucket.length - 1; i > 0; i--) {
        var j = Math.floor(rand() * (i + 1));
        var t = bucket[i];
        bucket[i] = bucket[j];
        bucket[j] = t;
      }
      return bucket.slice(0, n);
    }
    if (deck === 'g') return draw('F', DECK_SIZE);
    if (deck === 'b') return draw('M', DECK_SIZE);
    var girls = draw('F', DECK_SIZE / 2);
    var boys = draw('M', DECK_SIZE / 2);
    var out = [];
    for (var i = 0; i < DECK_SIZE / 2; i++)
      out.push(i % 2 ? boys[i] : girls[i], i % 2 ? girls[i] : boys[i]);
    return out;
  }

  function count(mask) {
    var n = 0;
    for (; mask; mask &= mask - 1) n++;
    return n;
  }

  function linkFor(game) {
    return location.origin + '/do-we-agree/#' + encode(game);
  }

  function rankLine(card) {
    var bits = [];
    if (card[5] && card[5] <= 1000) bits.push('#' + card[5] + ' in the US');
    if (card[6] && card[6] <= 1000) bits.push('#' + card[6] + ' in the UK');
    return bits.join(' · ');
  }

  // The better of the US and UK ranks, for the match list.
  function bestRank(card) {
    var us = card[5] && card[5] <= 1000 ? card[5] : null;
    var uk = card[6] && card[6] <= 1000 ? card[6] : null;
    if (us && (!uk || us <= uk)) return '#' + us + ' in the US';
    return uk ? '#' + uk + ' in the UK' : '';
  }

  function shareOrCopy(data, onDone) {
    if (navigator.share) {
      navigator.share(data).then(
        function () {
          onDone('share');
        },
        function () {},
      );
      return;
    }
    copy(data.url, onDone);
  }

  function copy(text, onDone) {
    var done = function () {
      onDone('copy');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {
        window.prompt('Copy this link', text);
      });
    } else {
      window.prompt('Copy this link', text);
    }
  }

  function flash(button, text) {
    var old = button.textContent;
    button.textContent = text;
    setTimeout(function () {
      button.textContent = old;
    }, 2000);
  }

  // ---- Screens -------------------------------------------------------------

  var pool = null;
  var state = { deckChoice: 'x' };

  function render(html) {
    root.innerHTML = html;
    if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' });
  }

  function deckWords(deck) {
    return deck === 'x' ? 'baby names' : DECKS[deck] + ' names';
  }

  function startScreen() {
    render(
      '<div class="dwa-pad">' +
        '<h1 class="dwa-title">Do we agree?</h1>' +
        '<p class="dwa-lede">A baby name game for two. Swipe through 20 names, send your partner a link, and see which names you both like.</p>' +
        deckPicker() +
        '<label class="dwa-label" for="dwa-name">Your first name</label>' +
        '<input class="dwa-field" id="dwa-name" autocomplete="given-name" maxlength="20" placeholder="So your partner knows who sent it">' +
        '<button class="dwa-btn" id="dwa-go">Start swiping</button>' +
        '<p class="dwa-small">Takes about two minutes. No sign-up.</p>' +
        '</div>',
    );
    bindDeckPicker();
    document.getElementById('dwa-go').onclick = function () {
      var me = cleanName(document.getElementById('dwa-name').value);
      var seed = Math.floor(Math.random() * 2176782335) + 1;
      var game = { deck: state.deckChoice, seed: seed, picks: [], names: [me] };
      track('game_start', { role: 'first', deck: DECKS[game.deck] });
      play(game, 0);
    };
  }

  function deckPicker() {
    return (
      '<span class="dwa-label" id="dwa-deck-label">Names</span>' +
      '<div class="dwa-seg" role="radiogroup" aria-labelledby="dwa-deck-label">' +
      ['g', 'b', 'x']
        .map(function (d) {
          var on = state.deckChoice === d;
          return (
            '<button role="radio" aria-checked="' +
            on +
            '" data-deck="' +
            d +
            '"' +
            (on ? ' class="on"' : '') +
            '>' +
            { g: 'Girls', b: 'Boys', x: 'Both' }[d] +
            '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function bindDeckPicker() {
    root.querySelectorAll('[data-deck]').forEach(function (b) {
      b.onclick = function () {
        state.deckChoice = b.getAttribute('data-deck');
        root.querySelectorAll('[data-deck]').forEach(function (o) {
          var on = o === b;
          o.classList.toggle('on', on);
          o.setAttribute('aria-checked', on);
        });
      };
    });
  }

  function partnerLanding(game) {
    var who = game.names[0] || 'Your partner';
    render(
      '<div class="dwa-pad">' +
        '<p class="dwa-kicker">' +
        esc(who) +
        ' wants to know</p>' +
        '<h1 class="dwa-title">Do we agree?</h1>' +
        '<p class="dwa-lede">' +
        esc(who) +
        ' has swiped through 20 ' +
        deckWords(game.deck) +
        ". Now it's your turn. Swipe the same 20 and you'll both see which names you like. Their picks stay hidden until you finish.</p>" +
        '<label class="dwa-label" for="dwa-name">Your first name</label>' +
        '<input class="dwa-field" id="dwa-name" autocomplete="given-name" maxlength="20">' +
        '<button class="dwa-btn" id="dwa-go">Start swiping</button>' +
        '<p class="dwa-small">Bambino helps couples choose a baby name together.</p>' +
        '</div>',
    );
    track('game_open_link', { role: 'second', deck: DECKS[game.deck] });
    document.getElementById('dwa-go').onclick = function () {
      game.names[1] = cleanName(document.getElementById('dwa-name').value);
      track('game_start', { role: 'second', deck: DECKS[game.deck] });
      play(game, 1);
    };
  }

  function play(game, turn) {
    var cards = dealDeck(pool, game.deck, game.seed);
    var mask = 0;
    var i = 0;
    var liked = 0;

    render(
      '<div class="dwa-pad dwa-play">' +
        '<div class="dwa-prog"><span id="dwa-count"></span><span id="dwa-liked"></span></div>' +
        '<div class="dwa-track"><i id="dwa-bar"></i></div>' +
        '<div class="dwa-stack" id="dwa-stack"></div>' +
        '<div class="dwa-acts">' +
        '<button class="dwa-no" id="dwa-no" aria-label="Pass">✕</button>' +
        '<button class="dwa-yes" id="dwa-yes" aria-label="Like">♥</button>' +
        '</div>' +
        '<p class="dwa-small">Swipe right to like, left to pass. Arrow keys work too.</p>' +
        '</div>',
    );
    var stack = document.getElementById('dwa-stack');

    function cardHtml(c) {
      var sex = c[2] === 'F' ? 'Girl' : 'Boy';
      return (
        '<div class="dwa-card">' +
        '<span class="dwa-sex dwa-sex-' +
        c[2] +
        '">' +
        sex +
        '</span>' +
        '<span class="dwa-stamp dwa-stamp-yes">Like</span><span class="dwa-stamp dwa-stamp-no">Pass</span>' +
        '<div class="dwa-name">' +
        esc(c[1]) +
        '</div>' +
        '<p class="dwa-mean">' +
        esc(c[4] || c[3] + ' origin.') +
        '</p>' +
        '<p class="dwa-meta">' +
        esc(rankLine(c)) +
        '</p>' +
        '</div>'
      );
    }

    function show() {
      document.getElementById('dwa-count').textContent = 'Name ' + (i + 1) + ' of ' + cards.length;
      document.getElementById('dwa-liked').textContent = liked + ' liked';
      document.getElementById('dwa-bar').style.width = (i / cards.length) * 100 + '%';
      stack.innerHTML =
        (cards[i + 1] ? '<div class="dwa-card dwa-next" aria-hidden="true"></div>' : '') +
        cardHtml(cards[i]);
      bindDrag(stack.lastChild);
    }

    var busy = false;
    function decide(like) {
      if (busy) return;
      busy = true;
      var el = stack.lastChild;
      el.classList.add(like ? 'dwa-out-yes' : 'dwa-out-no');
      if (like) {
        mask |= 1 << i;
        liked++;
      }
      setTimeout(function () {
        busy = false;
        i++;
        if (i < cards.length) show();
        else finish();
      }, 260);
    }

    function bindDrag(el) {
      var startX = null;
      var dx = 0;
      el.addEventListener('pointerdown', function (e) {
        startX = e.clientX;
        dx = 0;
        el.setPointerCapture(e.pointerId);
        el.classList.add('dwa-drag');
      });
      el.addEventListener('pointermove', function (e) {
        if (startX == null) return;
        dx = e.clientX - startX;
        el.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 18 + 'deg)';
        el.style.setProperty('--yes', Math.max(0, Math.min(1, dx / 90)));
        el.style.setProperty('--no', Math.max(0, Math.min(1, -dx / 90)));
      });
      function end() {
        if (startX == null) return;
        startX = null;
        el.classList.remove('dwa-drag');
        if (Math.abs(dx) > 90) decide(dx > 0);
        else {
          el.style.transform = '';
          el.style.setProperty('--yes', 0);
          el.style.setProperty('--no', 0);
        }
      }
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    }

    function onKey(e) {
      if (!document.getElementById('dwa-stack'))
        return document.removeEventListener('keydown', onKey);
      if (e.key === 'ArrowRight') decide(true);
      if (e.key === 'ArrowLeft') decide(false);
    }
    document.addEventListener('keydown', onKey);
    document.getElementById('dwa-yes').onclick = function () {
      decide(true);
    };
    document.getElementById('dwa-no').onclick = function () {
      decide(false);
    };

    function finish() {
      document.removeEventListener('keydown', onKey);
      game.picks[turn] = mask;
      track('game_finished', {
        role: turn ? 'second' : 'first',
        deck: DECKS[game.deck],
        likes: liked,
      });
      if (turn === 0) sendScreen(game, liked);
      else {
        history.replaceState(null, '', '#' + encode(game));
        resultScreen(game, true);
      }
    }

    show();
  }

  function sendScreen(game, liked) {
    var url = linkFor(game);
    var me = game.names[0];
    render(
      '<div class="dwa-pad">' +
        '<h1 class="dwa-title">Your turn is done</h1>' +
        '<p class="dwa-lede">You liked ' +
        liked +
        ' of 20. Now send this link to your partner. Your picks stay hidden until they finish, and they can send the result back to you.</p>' +
        '<div class="dwa-linkbox">' +
        esc(url.replace(/^https?:\/\//, '')) +
        '</div>' +
        '<button class="dwa-btn" id="dwa-send">Send to my partner</button>' +
        '<button class="dwa-btn dwa-ghost" id="dwa-copy">Copy link</button>' +
        '</div>',
    );
    var text =
      (me ? me + ' wants to know: ' : '') +
      'do we agree? Swipe through 20 ' +
      deckWords(game.deck) +
      ' and see which ones we both like.';
    document.getElementById('dwa-send').onclick = function () {
      shareOrCopy({ title: 'Do we agree?', text: text, url: url }, function (how) {
        track('game_link_sent', { method: how, deck: DECKS[game.deck] });
        if (how === 'copy') flash(document.getElementById('dwa-send'), 'Link copied');
      });
    };
    document.getElementById('dwa-copy').onclick = function (e) {
      copy(url, function () {
        track('game_link_sent', { method: 'copy', deck: DECKS[game.deck] });
        flash(e.target, 'Link copied');
      });
    };
  }

  function resultScreen(game, justPlayed) {
    var cards = dealDeck(pool, game.deck, game.seed);
    var a = game.picks[0];
    var b = game.picks[1];
    var both = a & b;
    var n = count(both);
    // Names you both liked plus names you both passed on.
    var agree = cards.length - count((a ^ b) & ((1 << cards.length) - 1));
    var me = justPlayed ? 1 : 0;
    var other = 1 - me;
    var otherName = game.names[other] || 'your partner';
    var pair =
      game.names[0] && game.names[1] ? esc(game.names[0]) + ' and ' + esc(game.names[1]) : '';
    var matches = cards.filter(function (_, i) {
      return both & (1 << i);
    });
    var headline = n === 0 ? 'No matches this round' : n === 1 ? '1 match' : n + ' matches';
    var likes = function (who) {
      var k = count(game.picks[who]);
      return k + (k === 1 ? ' name' : ' names');
    };
    var tail =
      n === 0
        ? ', and none were the same. Try another 20 names.'
        : ', and ' + n + (n === 1 ? ' was' : ' were') + ' the same.';
    // Whoever just finished reads "You"; a reopened result link names both.
    var summary =
      justPlayed || !pair
        ? 'You liked ' + likes(me) + ', ' + esc(otherName) + ' liked ' + likes(other) + tail
        : esc(game.names[0]) +
          ' liked ' +
          likes(0) +
          ', ' +
          esc(game.names[1]) +
          ' liked ' +
          likes(1) +
          tail;

    render(
      '<div class="dwa-pad">' +
        (pair ? '<p class="dwa-kicker">' + pair + '</p>' : '') +
        '<h1 class="dwa-big">' +
        headline +
        '</h1>' +
        '<p class="dwa-score"><strong>' +
        agree +
        ' of ' +
        cards.length +
        '</strong>You agreed on these names, counting the ones you both passed on.</p>' +
        '<p class="dwa-lede">' +
        summary +
        '</p>' +
        (matches.length
          ? '<ul class="dwa-matches">' +
            matches
              .map(function (c) {
                return (
                  '<li><a href="/names/' +
                  c[0] +
                  '/"><span class="dwa-heart">♥</span>' +
                  esc(c[1]) +
                  '<small>' +
                  esc(bestRank(c)) +
                  '</small></a></li>'
                );
              })
              .join('') +
            '</ul>'
          : '') +
        (justPlayed
          ? '<button class="dwa-btn" id="dwa-back">Send ' +
            esc(game.names[0] || 'your partner') +
            ' the result</button>'
          : '') +
        '<div class="dwa-row">' +
        (matches.length
          ? '<button class="dwa-btn dwa-ghost" id="dwa-share">Share result</button>'
          : '') +
        '<button class="dwa-btn dwa-ghost" id="dwa-again">New round</button>' +
        '</div>' +
        '<div class="dwa-cta"><img src="/icon.png" alt="" width="44" height="44"><div><strong>Find a name you both love.</strong>' +
        '<p>Swipe through baby names and find matches with your partner. More than 13,000 names in the Bambino app.</p>' +
        '<a class="app-store-badge" href="' +
        esc(root.getAttribute('data-app') || 'https://apps.apple.com/app/id6773164657') +
        '"><img src="/app-store-badge.svg" alt="Download on the App Store" width="135" height="45"></a></div></div>' +
        '<details class="dwa-all"><summary>See all 20 names</summary><ul>' +
        cards
          .map(function (c, i) {
            var x = a & (1 << i);
            var y = b & (1 << i);
            return (
              '<li><a href="/names/' +
              c[0] +
              '/">' +
              esc(c[1]) +
              '</a><span>' +
              (x && y
                ? 'Both liked'
                : x
                  ? esc(game.names[0] || 'First') + ' liked'
                  : y
                    ? esc(game.names[1] || 'Second') + ' liked'
                    : 'Neither') +
              '</span></li>'
            );
          })
          .join('') +
        '</ul></details>' +
        '</div>',
    );
    track('game_result', {
      role: justPlayed ? 'second' : 'first',
      deck: DECKS[game.deck],
      matches: n,
      agree: agree,
    });

    var back = document.getElementById('dwa-back');
    if (back)
      back.onclick = function () {
        var url = linkFor(game);
        var text =
          n === 0
            ? 'Our "Do we agree?" result is in.'
            : 'We agreed on ' +
              agree +
              ' of 20 baby names and matched on ' +
              n +
              '. See which ones:';
        shareOrCopy({ title: 'Do we agree?', text: text, url: url }, function (how) {
          track('game_result_sent', { method: how, matches: n });
          if (how === 'copy') flash(back, 'Link copied');
        });
      };
    var share = document.getElementById('dwa-share');
    if (share)
      share.onclick = function () {
        shareImage(game, matches, agree, function (how) {
          track('game_result_shared', { method: how, matches: n });
        });
      };
    document.getElementById('dwa-again').onclick = function () {
      history.replaceState(null, '', location.pathname);
      state.deckChoice = game.deck;
      startScreen();
    };
  }

  // A 1080x1920 image of the matches, for Stories or a message.
  function shareImage(game, matches, agree, onDone) {
    var c = document.createElement('canvas');
    c.width = 1080;
    c.height = 1920;
    var x = c.getContext('2d');
    var draw = function () {
      x.fillStyle = '#ecfdf5';
      x.fillRect(0, 0, 1080, 1920);
      x.fillStyle = '#2d1b4e';
      x.textAlign = 'center';
      x.font = '64px "Alfa Slab One", Georgia, serif';
      x.fillText('bambino', 540, 220);
      var pair = game.names[0] && game.names[1] ? game.names[0] + ' and ' + game.names[1] : 'We';
      x.font = '700 56px Gabarito, system-ui, sans-serif';
      x.fillStyle = '#6b5b7b';
      x.fillText(pair + ' agreed on ' + agree + ' of 20 names', 540, 380);
      x.fillText('and both liked', 540, 450);
      var shown = matches.slice(0, 6);
      var top = 560;
      var step = 150;
      shown.forEach(function (m, i) {
        var y = top + i * step;
        x.fillStyle = '#ffffff';
        roundRect(x, 160, y, 760, 120, 36);
        x.fill();
        x.fillStyle = '#ff5c8a';
        x.font = '700 48px system-ui, sans-serif';
        x.fillText('♥', 250, y + 78);
        x.fillStyle = '#2d1b4e';
        x.font = '800 72px Gabarito, system-ui, sans-serif';
        x.fillText(m[1], 560, y + 86);
      });
      if (matches.length > shown.length) {
        x.fillStyle = '#6b5b7b';
        x.font = '700 44px Gabarito, system-ui, sans-serif';
        x.fillText(
          'and ' + (matches.length - shown.length) + ' more',
          540,
          top + shown.length * step + 60,
        );
      }
      x.fillStyle = '#059669';
      x.font = '800 64px Gabarito, system-ui, sans-serif';
      x.fillText('Do we agree?', 540, 1640);
      x.fillStyle = '#6b5b7b';
      x.font = '700 44px Gabarito, system-ui, sans-serif';
      x.fillText('Play at bambinobaby.xyz/do-we-agree', 540, 1720);
      c.toBlob(function (blob) {
        var file = new File([blob], 'do-we-agree.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: 'Do we agree?' }).then(
            function () {
              onDone('image');
            },
            function () {},
          );
        } else {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'do-we-agree.png';
          a.click();
          onDone('download');
        }
      }, 'image/png');
    };
    if (document.fonts && document.fonts.load)
      Promise.all([
        document.fonts.load('800 72px Gabarito'),
        document.fonts.load('64px "Alfa Slab One"'),
      ]).then(draw, draw);
    else draw();
  }

  function roundRect(x, l, t, w, h, r) {
    x.beginPath();
    x.moveTo(l + r, t);
    x.arcTo(l + w, t, l + w, t + h, r);
    x.arcTo(l + w, t + h, l, t + h, r);
    x.arcTo(l, t + h, l, t, r);
    x.arcTo(l, t, l + w, t, r);
    x.closePath();
  }

  // ---- Start ---------------------------------------------------------------

  function route() {
    var game = location.hash.length > 1 ? decode(location.hash) : null;
    if (!game) return startScreen();
    if (game.picks.length === 2) return resultScreen(game, false);
    partnerLanding(game);
  }

  fetch('/do-we-agree/pool-v' + POOL_VERSION + '.json')
    .then(function (r) {
      return r.json();
    })
    .then(function (data) {
      pool = data;
      route();
      window.addEventListener('hashchange', route);
    })
    .catch(function () {
      root.innerHTML =
        '<div class="dwa-pad"><p class="dwa-lede">The game didn\'t load. Check your connection and refresh the page.</p></div>';
    });
})();
