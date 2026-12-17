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

  // ---- The app's swipe card ----------------------------------------------
  // Same markup and swipe physics as the homepage deck (deck.js), which copies
  // the app's card (components/swipe/swipe-card.tsx, constants/swipe.ts).

  var THRESHOLD = 120;
  var ROT_RANGE = 200;
  var MAX_ROT = 12;
  var EXIT_X = 493;
  var EXIT_Y = -200;
  var HEART =
    '<path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.1 4.6 2.6 1-1.5 2.5-2.6 4.6-2.6 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/>';
  var BROKEN =
    '<path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c1.9 0 3.3.9 4.3 2.2L9.5 10l3 2-1.5 3.5L14 11l-3-2 1.7-2.6c1-1.2 2.3-1.9 3.3-1.9 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/>';
  var SPEAKER =
    '<svg viewBox="0 0 24 24" fill="#2d1b4e"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>';
  var details = {};

  function lerp(x, a, b) {
    if (x <= a[0]) return b[0];
    for (var k = 1; k < a.length; k++)
      if (x <= a[k]) return b[k - 1] + ((x - a[k - 1]) / (a[k] - a[k - 1])) * (b[k] - b[k - 1]);
    return b[b.length - 1];
  }

  // x in the app's points (the card is 361 points wide).
  function paint(el, x) {
    var k = el.parentNode ? el.parentNode.offsetWidth / 361 : 1;
    var p = x / THRESHOLD;
    var a = Math.abs(p);
    var y = EXIT_Y * -0.3 * Math.min(1, Math.abs(x) / EXIT_X);
    var rot = lerp(x, [-ROT_RANGE, 0, ROT_RANGE], [MAX_ROT, 0, -MAX_ROT]);
    el.style.transform = 'translate(' + x * k + 'px, ' + y * k + 'px) rotate(' + rot + 'deg)';
    el.style.borderWidth = lerp(a, [0, 0.5], [5, 0]) * k + 'px';
    el.querySelector('.deck-body').style.opacity = lerp(a, [0, 0.5], [1, 0]);
    el.querySelector('.deck-wash.like').style.opacity = lerp(p, [0, 0.3, 1], [0, 0.5, 1]);
    el.querySelector('.deck-wash.nope').style.opacity = lerp(-p, [0, 0.3, 1], [0, 0.5, 1]);
    el.querySelector('.deck-stamp.like').style.opacity = lerp(p, [0, 0.1, 0.25], [0, 0.5, 1]);
    el.querySelector('.deck-stamp.nope').style.opacity = lerp(-p, [0, 0.1, 0.25], [0, 0.5, 1]);
  }

  function spark(ranks, color) {
    if (ranks.length < 2) return '';
    var max = Math.max.apply(null, ranks);
    var min = Math.min.apply(null, ranks);
    var pts = ranks.map(function (r, i) {
      return (
        ((i / (ranks.length - 1)) * 106 + 2).toFixed(1) +
        ',' +
        (max === min ? 14 : 2 + ((r - min) / (max - min)) * 24).toFixed(1)
      );
    });
    return (
      '<svg viewBox="0 0 110 28" fill="none"><polyline points="' +
      pts.join(' ') +
      '" stroke="' +
      color +
      '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    );
  }

  function cardEl(c) {
    var d = details[c[0]] || [c[3], 'US', c[5], []];
    var girl = c[2] === 'F';
    var color = girl ? '#ff8fb1' : '#60a5fa';
    var el = document.createElement('div');
    el.className = 'deck-card';
    el.innerHTML =
      '<div class="deck-wash like"></div><div class="deck-wash nope"></div>' +
      '<div class="deck-stamp like"><svg viewBox="0 0 24 24" fill="currentColor">' +
      HEART +
      '</svg>LIKE</div>' +
      '<div class="deck-stamp nope"><svg viewBox="0 0 24 24" fill="currentColor">' +
      BROKEN +
      '</svg>NOPE</div>' +
      '<div class="deck-body">' +
      '<span class="deck-gender ' +
      (girl ? 'f">👧 Girl' : 'm">👦 Boy') +
      '</span>' +
      '<div class="deck-name">' +
      esc(c[1]) +
      '</div>' +
      '<div class="deck-line" style="background:' +
      color +
      ';--w:' +
      Math.min(300, c[1].length * 27 + 10) +
      '"></div>' +
      '<div class="deck-origin"><span>' +
      esc(d[0]) +
      '</span>' +
      ('speechSynthesis' in window
        ? '<button class="deck-speak" aria-label="Hear ' + esc(c[1]) + '">' + SPEAKER + '</button>'
        : '') +
      '</div>' +
      '<div class="deck-meaning">' +
      esc(d[4] || c[4] || c[3] + ' origin.') +
      '</div>' +
      (d[2]
        ? '<div class="deck-stats"><div><b>RANK</b><strong>#' +
          d[2] +
          '</strong></div><div><b>10 YEAR TREND</b><span class="dwa-cc">' +
          (d[1] === 'US' ? '🇺🇸 US' : '🇬🇧 UK') +
          '</span>' +
          spark(d[3], color) +
          '</div></div>'
        : '') +
      '</div>';
    var speak = el.querySelector('.deck-speak');
    if (speak) {
      speak.addEventListener('pointerdown', function (e) {
        e.stopPropagation();
      });
      speak.onclick = function () {
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(c[1]);
        u.lang = 'en-US';
        u.rate = 0.9;
        speechSynthesis.speak(u);
      };
    }
    return el;
  }

  // ---- Screens -------------------------------------------------------------

  var pool = null;
  var state = { deckChoice: 'x' };

  function render(html) {
    root.innerHTML = html;
    var top = root.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight / 2) window.scrollTo(0, window.scrollY + top - 12);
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
      '<div class="dwa-play">' +
        '<div class="dwa-head">' +
        '<span class="deck-pill" id="dwa-count"></span>' +
        '<span class="deck-pill deck-count"><b id="dwa-liked">0</b>' +
        '<svg viewBox="0 0 24 24" fill="currentColor">' +
        HEART +
        '</svg></span>' +
        '</div>' +
        '<div class="dwa-stack" id="dwa-stack"></div>' +
        '<div class="dwa-acts">' +
        '<button class="dwa-pass" id="dwa-no">Pass</button>' +
        '<button class="dwa-like" id="dwa-yes">Like</button>' +
        '</div>' +
        '<p class="dwa-small dwa-keys">Swipe right to like, left to pass. Arrow keys work too.</p>' +
        '</div>',
    );
    var stack = document.getElementById('dwa-stack');

    function show() {
      document.getElementById('dwa-count').textContent = 'Name ' + (i + 1) + ' of ' + cards.length;
      document.getElementById('dwa-liked').textContent = liked;
      stack.innerHTML = '';
      if (cards[i + 1]) {
        var next = cardEl(cards[i + 1]);
        next.classList.add('dwa-peek');
        next.setAttribute('aria-hidden', 'true');
        stack.appendChild(next);
      }
      var top = cardEl(cards[i]);
      stack.appendChild(top);
      bindDrag(top);
    }

    var busy = false;
    function decide(like, fromX) {
      if (busy) return;
      busy = true;
      var el = stack.lastChild;
      if (like) {
        mask |= 1 << i;
        liked++;
        var pill = stack.parentNode.querySelector('.deck-count');
        pill.classList.remove('is-pop');
        void pill.offsetWidth;
        pill.classList.add('is-pop');
      }
      var peek = el.previousSibling;
      if (peek) {
        peek.style.transition = 'transform 0.3s ease';
        peek.style.transform = 'none';
      }
      var start = fromX || 0;
      var end = like ? EXIT_X : -EXIT_X;
      var t0 = performance.now();
      var ms = 280;
      (function step(now) {
        var t = Math.min(1, (now - t0) / ms);
        paint(el, start + (end - start) * (1 - Math.pow(1 - t, 3)));
        if (t < 1) return requestAnimationFrame(step);
        busy = false;
        i++;
        if (i < cards.length) show();
        else finish();
      })(t0);
    }

    function bindDrag(el) {
      var startX = null;
      var dx = 0;
      var scale = 1;
      el.addEventListener('pointerdown', function (e) {
        if (busy) return;
        startX = e.clientX;
        dx = 0;
        scale = 361 / stack.offsetWidth;
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', function (e) {
        if (startX == null) return;
        dx = (e.clientX - startX) * scale;
        paint(el, dx);
      });
      function end() {
        if (startX == null) return;
        startX = null;
        if (Math.abs(dx) > THRESHOLD) return decide(dx > 0, dx);
        var from = dx;
        var t0 = performance.now();
        (function back(now) {
          var t = Math.min(1, (now - t0) / 420);
          paint(el, from * (1 - (1 - Math.cos(t * Math.PI * 2.5) * Math.exp(-t * 6))));
          if (t < 1) requestAnimationFrame(back);
        })(t0);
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
                  '/"><span class="dwa-emoji" aria-hidden="true">' +
                  (c[2] === 'F' ? '👧' : '👦') +
                  '</span>' +
                  esc(c[1]) +
                  '<small>' +
                  esc(bestRank(c)) +
                  '</small></a></li>'
                );
              })
              .join('') +
            '</ul>'
          : '') +
        upsell(otherName, 'card', game) +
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
    if (!sheetShown) {
      sheetShown = true;
      setTimeout(function () {
        if (document.getElementById('dwa-again')) openSheet(otherName, game);
      }, 1400);
    }
  }

  // ---- The end-of-game upsell: a sheet once, and a card under the matches --

  var sheetShown = false;

  // Three well-known names this round didn't deal, shown as a fanned stack of app cards.
  function nextNames(game) {
    var dealt = {};
    dealDeck(pool, game.deck, game.seed).forEach(function (c) {
      dealt[c[0]] = 1;
    });
    var rand = rng(game.seed + 1);
    var want =
      game.deck === 'g' ? ['F', 'F', 'F'] : game.deck === 'b' ? ['M', 'M', 'M'] : ['F', 'M', 'F'];
    var picked = [];
    want.forEach(function (sex) {
      var opts = pool.filter(function (p) {
        return (
          p[2] === sex &&
          !dealt[p[0]] &&
          picked.indexOf(p) < 0 &&
          p[1].length <= 7 &&
          ((p[5] && p[5] <= 60) || (p[6] && p[6] <= 40))
        );
      });
      if (opts.length) picked.push(opts[Math.floor(rand() * opts.length)]);
    });
    return picked;
  }

  function miniCard(c) {
    var d = details[c[0]] || [c[3]];
    var girl = c[2] === 'F';
    return (
      '<div class="dwa-mini">' +
      '<span class="deck-gender ' +
      (girl ? 'f">👧 Girl' : 'm">👦 Boy') +
      '</span><b>' +
      esc(c[1]) +
      '</b><i style="background:' +
      (girl ? '#ff8fb1' : '#60a5fa') +
      '"></i><span class="dwa-mini-o">' +
      esc(d[0]) +
      '</span></div>'
    );
  }

  function upsell(partner, where, game) {
    var who = partner && partner !== 'your partner' ? esc(partner) : 'your partner';
    return (
      '<div class="dwa-up dwa-up-' +
      where +
      '">' +
      '<div class="dwa-fan" aria-hidden="true">' +
      nextNames(game).map(miniCard).join('') +
      '</div>' +
      '<h2 class="dwa-up-h">20 down. 13,000 to go.</h2>' +
      '<p class="dwa-up-p">Keep matching with ' +
      who +
      ' in the app.</p>' +
      '<a class="dwa-up-btn dwa-up-btn-' +
      where +
      '" href="' +
      esc(root.getAttribute('data-app') || 'https://apps.apple.com/app/id6773164657') +
      '">Get Bambino free</a>' +
      '<p class="dwa-up-rev"><span aria-label="5 out of 5 stars">★★★★★</span> “A fun way to find a match with your partner” <em>BellaK22, App Store</em></p>' +
      '</div>'
    );
  }

  function openSheet(partner, game) {
    var wrap = document.createElement('div');
    wrap.className = 'dwa-sheet-wrap';
    wrap.innerHTML =
      '<div class="dwa-sheet-bg"></div>' +
      '<div class="dwa-sheet" role="dialog" aria-modal="true" aria-label="Get the Bambino app">' +
      '<div class="dwa-grab"></div>' +
      '<button class="dwa-x" aria-label="Close">✕</button>' +
      upsell(partner, 'sheet', game) +
      '<button class="dwa-later">Back to our matches</button>' +
      '</div>';
    document.body.appendChild(wrap);
    document.documentElement.classList.add('dwa-locked');
    requestAnimationFrame(function () {
      wrap.classList.add('is-on');
    });
    track('game_upsell_shown', {});
    var close = function (how) {
      wrap.classList.remove('is-on');
      document.documentElement.classList.remove('dwa-locked');
      document.removeEventListener('keydown', onEsc);
      track('game_upsell_closed', { method: how });
      setTimeout(function () {
        wrap.remove();
      }, 300);
    };
    var onEsc = function (e) {
      if (e.key === 'Escape') close('escape');
    };
    document.addEventListener('keydown', onEsc);
    wrap.querySelector('.dwa-sheet-bg').onclick = function () {
      close('backdrop');
    };
    wrap.querySelector('.dwa-x').onclick = function () {
      close('x');
    };
    wrap.querySelector('.dwa-later').onclick = function () {
      close('later');
    };
    wrap.querySelector('.dwa-later').focus({ preventScroll: true });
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

  var getJson = function (url) {
    return fetch(url).then(function (r) {
      return r.json();
    });
  };
  Promise.all([
    getJson('/do-we-agree/pool-v' + POOL_VERSION + '.json'),
    getJson('/do-we-agree/cards.json').catch(function () {
      return {};
    }),
  ])
    .then(function (data) {
      pool = data[0];
      details = data[1];
      route();
      window.addEventListener('hashchange', route);
    })
    .catch(function () {
      root.innerHTML =
        '<div class="dwa-pad"><p class="dwa-lede">The game didn\'t load. Check your connection and refresh the page.</p></div>';
    });
})();
