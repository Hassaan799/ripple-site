// "Choose how the words arrive": eight of Ripple's lyric looks, drawn live over a made-up song.
// Every look draws into a 1512-wide (phone: 760-wide) stage that CSS scales to the page.
// The shader and the timings follow the app. No libraries, no network requests.
(function () {
  'use strict';
  var section = document.querySelector('.words'), screen = document.querySelector('.screen');
  var about = section.querySelector('[data-words-about]');
  var buttons = Array.from(section.querySelectorAll('button[data-words]'));
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ROUND = 'ui-rounded, "SF Pro Rounded", Nunito, Inter, system-ui, sans-serif';
  var ABOUT = {
    water: "The line rises out of a lake in the cover's colours, and every sung word leaves a ring.",
    cover: 'Giant words, cut out of the album cover, on pure black.',
    neon: 'Each word flickers on as it is sung and lights the bricks around it. Duets get two colours.',
    flip: 'Every line flips in letter by letter, like the old station boards.',
    depth: 'Lines come down a long road towards you, and fly past once they are sung.',
    poster: 'Words as big as your screen allows, landing as they are sung.',
    focus: 'Words wait as a blur and sharpen as they are sung. The cover stays beside them.',
    messages: 'The song texts you, with typing dots, emojis and Read once the other side answers.'
  };
  // What the looks take from each cover: sky from top to horizon, sun, dark, two accents, emojis.
  var MORE = {
    'Slow Light': { sky: ['#40205f', '#b9432f', '#ffb05c'], sun: '#ffe2a6', deep: '#1b090c', acc: '#ffb066', acc2: '#62d8ea', emoji: ['🪟', '🌆', '✨', '🔊', '🫶', '🤫'] },
    'Overpass': { sky: ['#0b0450', '#7412a8', '#ff5f74'], sun: '#ffc6d6', deep: '#0a0428', acc: '#ff66b4', acc2: '#ffa062', emoji: ['🚨', '🌉', '🚗', '🌙', '💬', '🍃'] },
    'Salt Room': { sky: ['#062a33', '#1f7d80', '#f0d8a4'], sun: '#fff2cc', deep: '#04191d', acc: '#84ead4', acc2: '#ffd98e', emoji: ['🤿', '🧂', '🌅', '🌊', '🔔', '💙'] }
  };

  function clamp(x, a, b) { return Math.min(b === undefined ? 1 : b, Math.max(a || 0, x)); }
  function out(x) { return 1 - Math.pow(1 - clamp(x), 3); }
  function mix(a, b, k) { return a + (b - a) * k; }
  function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16) / 255; }); }
  function add(parent, name, html, css) {
    var e = document.createElement('div');
    e.className = name;
    if (html) { e.innerHTML = html; }
    if (css) { e.style.cssText = css; }
    parent.append(e);
    return e;
  }
  var ruler = document.createElement('canvas').getContext('2d');
  function widthOf(text, weight, family) { ruler.font = weight + ' 100px ' + (family || ROUND); return ruler.measureText(text).width; }
  function said(words) { return words.map(function (w) { return w.x; }).join(' '); }

  // The song ----------------------------------------------------------------------------
  var song, cover, lines, length;
  function setSong(next) {
    var t = 0.9;
    song = Object.assign({}, next.song, MORE[next.song.title]);
    cover = 'url("' + next.cover + '")';
    lines = song.lyrics.map(function (text, i) {
      var parts = text.split(' '), start = t;
      var words = parts.map(function (x, k) {
        var last = k === parts.length - 1, w = { x: x, s: t, e: t + (last ? 1.15 : 0.2 + x.length * 0.045), held: last };
        t = w.e;
        return w;
      });
      var line = { w: words, s: start, e: t, voice: Math.floor(i / 2) % 2, emoji: song.emoji[i] };
      t += i % 2 ? 1.5 : 0.95;
      return line;
    });
    length = t + 0.6;
  }
  function current(t) { var c = -1; lines.forEach(function (l, i) { if (l.s - 0.15 <= t) { c = i; } }); return c; }
  function progress(w, t) { return clamp((t - w.s) / (w.e - w.s)); }
  // How visible line i is: it comes just before its first word and leaves for the next one.
  function presence(i, t) {
    var l = lines[i], next = lines[i + 1], end = Math.min(next ? next.s - 0.15 : length - 0.3, l.e + 1.4);
    return clamp((t - l.s + 0.3) / 0.25) * (1 - clamp((t - end + 0.3) / 0.3));
  }
  function beat(t) { return Math.exp(-((t * 1.6) % 1) * 4); }

  // Words -------------------------------------------------------------------------------
  // Break a line into the rows that let it be largest. `justify` gives every row its own size.
  function rowsFor(line, box, o) {
    var n = line.w.length, best = null;
    for (var m = 0; m < 1 << (n - 1); m++) {
      var rows = [[]];
      line.w.forEach(function (w, k) { rows[rows.length - 1].push(w); if (k < n - 1 && m >> k & 1) { rows.push([]); } });
      if (rows.length > o.rows) { continue; }
      var fit = rows.map(function (r) { return Math.min(o.cap, box[2] / (widthOf(said(r), o.weight, o.family) * (1 + (o.track || 0))) * 97); });
      var low = Math.min.apply(null, fit), high = Math.max.apply(null, fit);
      var sizes = o.justify ? fit : fit.map(function () { return low; });
      var tall = sizes.reduce(function (a, f) { return a + f * o.leading; }, 0), k = Math.min(1, box[3] / tall);
      var score = o.justify ? Math.min(tall, box[3]) * k * k * Math.pow(low / high, 0.7) : low * k * (1 + 0.25 * low / high);
      if (!best || score > best.score) { best = { score: score, rows: rows, sizes: sizes.map(function (f) { return f * k; }), height: tall * k }; }
    }
    return best;
  }
  function setLine(parent, line, box, o) {
    var r = rowsFor(line, box, o);
    var e = add(parent, 'line', r.rows.map(function (row, j) {
      return '<div style="font-size:' + r.sizes[j].toFixed(1) + 'px;height:' + o.leading + 'em;line-height:' + o.leading + '">' +
        row.map(function (w) { return '<span>' + w.x + '</span>'; }).join('<s></s>') + '</div>';
    }).join(''), 'left:' + box[0] + 'px;width:' + box[2] + 'px;top:' + (o.bottom ? box[1] + box[3] - r.height : box[1] + (box[3] - r.height) / 2) + 'px;height:' + r.height +
      'px;font-family:' + (o.family || ROUND).replace(/"/g, "'") + ';font-weight:' + o.weight + ';letter-spacing:' + (o.track || 0) + 'em');
    e.words = Array.from(e.querySelectorAll('span'));
    e.tall = r.height;
    e.at = [box[0], parseFloat(e.style.top)];
    return e;
  }
  function visible(e, o) { e.style.opacity = o; e.style.visibility = o > 0.004 ? 'visible' : 'hidden'; }
  // Light a word from left to right.
  function sweep(e, p) {
    var v = p <= 0 ? -20 : p >= 1 ? 100 : Math.round(p * 120 - 20);
    if (e.swept !== v) { e.swept = v; e.style.setProperty('--p', v + '%'); }
  }
  function sweeping(e) { e.words.forEach(function (w) { w.className = 'swept'; }); return e; }
  // Show only the line being sung, and hand it over to be drawn.
  function only(set, t, each) {
    var i = current(t);
    set.forEach(function (e, k) {
      var o = k === i ? presence(k, t) : 0;
      visible(e, o);
      if (o) { each(e, lines[k], o); }
    });
  }

  // The looks. Each builds its stage and returns the function that draws a moment ---------
  var W, H, phone;
  function area(side, top, bottom) { return [W * side, H * top, W * (1 - 2 * side), H * (bottom - top)]; }
  var LOOKS = {
    cover: function (s) {
      s.style.background = '#000';
      var o = { weight: 900, rows: phone ? 5 : 4, cap: 420, leading: 0.95, track: -0.035 };
      var set = lines.map(function (l) { return setLine(s, l, area(0.05, 0.08, 0.92), o); });
      set.forEach(function (e) {
        e.pairs = e.words.map(function (w) {
          var x = w.offsetLeft + e.at[0], y = w.offsetTop + e.at[1], text = w.textContent;
          w.innerHTML = '<b class="cut faint">' + text + '</b><b class="cut">' + text + '</b>';
          return { word: w, faint: w.firstChild, full: w.lastChild, x: x, y: y };
        });
      });
      var side = Math.max(W, H) * 1.1;
      return function (t) {
        var dx = (W - side) / 2 + 26 * Math.sin(t * 0.3), dy = (H - side) / 2 + 18 * Math.cos(t * 0.25);
        only(set, t, function (e, l) {
          e.pairs.forEach(function (q, j) {
            var w = l.w[j], p = out((t - w.s + 0.04) / clamp(w.e - w.s, 0.28, 1.1)), since = (t - w.s) / 0.5;
            q.faint.style.backgroundSize = q.full.style.backgroundSize = side + 'px';
            q.faint.style.backgroundPosition = q.full.style.backgroundPosition = (dx - q.x).toFixed(1) + 'px ' + (dy - q.y).toFixed(1) + 'px';
            var mask = p <= 0 ? 'linear-gradient(#0000,#0000)' : p >= 1 ? 'none' : 'linear-gradient(100deg,#000 ' + (p * 125 - 25).toFixed(1) + '%,#0000 ' + (p * 125).toFixed(1) + '%)';
            q.full.style.webkitMaskImage = q.full.style.maskImage = mask;
            q.word.style.transform = since > 0 && since < 1 ? 'scale(' + (1 + 0.035 * Math.sin(since * Math.PI)).toFixed(3) + ')' : '';
          });
        });
      };
    },

    neon: function (s) {
      s.style.background = 'linear-gradient(color-mix(in oklab, var(--deep) 84%, var(--mid)), var(--deep))';
      var wall = add(s, 'fill bricks', '', 'opacity:.4'), o = { weight: 400, family: '"Tilt Neon", Nunito, sans-serif', rows: phone ? 4 : 3, cap: 215, leading: 1.14 };
      wall.style.backgroundImage = bricks(false);
      var set = lines.map(function (l) {
        var pool = add(s, 'fill pool'), e = setLine(s, l, area(0.08, 0.12, 0.88), o), colour = l.voice ? 'var(--acc2)' : 'var(--acc)';
        e.pool = pool;
        e.style.setProperty('--n', colour);
        e.lights = e.words.map(function (w) {
          w.className = 'tube';
          var a = w.offsetWidth, b = w.offsetHeight;
          return add(pool, 'fill', '', 'inset:auto;left:' + (e.at[0] + w.offsetLeft - 190) + 'px;top:' + (e.at[1] + w.offsetTop - 170) + 'px;width:' + (a + 380) + 'px;height:' + (b + 340) +
            'px;background:radial-gradient(closest-side,' + colour + ',transparent);opacity:0');
        });
        add(pool, 'fill bricks', '', 'background-image:' + bricks(true));
        return e;
      });
      set.forEach(function (e) { s.append(e); });
      return function (t) {
        only(set, t, function (e, l) {
          l.w.forEach(function (w, j) {
            var a = t - w.s + 0.03, on = a < 0 ? 0 : still ? 1 : a < 0.05 ? 0.75 : a < 0.1 ? 0.12 : a < 0.15 ? 1 : a < 0.19 ? 0.4 : 1;
            var q = on ? on * (0.96 + 0.04 * Math.sin(t * 2.1 + j * 1.7)) + (w.held && t < w.e ? 0.18 * progress(w, t) : 0) : 0;
            e.words[j].style.setProperty('--g', q.toFixed(2));
            e.words[j].classList.toggle('on', on > 0.3);
            e.lights[j].style.opacity = (q * 0.8).toFixed(2);
          });
        });
        set.forEach(function (e) { visible(e.pool, Number(e.style.opacity)); });
      };
    },

    flip: function (s) {
      s.style.background = 'radial-gradient(90% 90% at 50% 30%, color-mix(in oklab, var(--mid) 70%, var(--deep)), var(--deep))';
      var columns = phone ? 11 : 18, count = phone ? 5 : 4, gap = phone ? 7 : 9;
      var wide = W * (phone ? 0.86 : 0.88) / columns, tall = Math.min(wide * 1.62, H * 0.74 / count), left = (W - wide * columns) / 2, top = (H - count * tall - (count - 1) * gap) / 2;
      add(s, 'board', '', 'left:' + (left - 24) + 'px;top:' + (top - 24) + 'px;width:' + (wide * columns + 48) + 'px;height:' + (count * tall + (count - 1) * gap + 48) + 'px');
      var cells = [];
      for (var i = 0; i < columns * count; i++) {
        var x = i % columns, y = Math.floor(i / columns);
        var c = add(s, 'cell', '<div class="top"><b></b></div><div class="bottom"><b></b></div><div class="top flap"><b></b></div><div class="bottom flap"><b></b></div>',
          'left:' + (left + x * wide + 3) + 'px;top:' + (top + y * (tall + gap)) + 'px;width:' + (wide - 6) + 'px;height:' + tall + 'px;font-size:' + tall * 0.8 + 'px;line-height:' + tall + 'px');
        cells.push({ x: x, y: y, e: c, parts: Array.from(c.children), text: Array.from(c.querySelectorAll('b')), key: null });
      }
      var pages = lines.map(function (l) {
        var rows = [[]], page = {};
        l.w.forEach(function (w) {
          if (said(rows[rows.length - 1].concat(w)).length > columns) { rows.push([]); }
          rows[rows.length - 1].push(w);
        });
        var first = Math.floor((count - rows.length) / 2);
        rows.forEach(function (row, r) {
          var at = Math.floor((columns - said(row).length) / 2);
          row.forEach(function (w) {
            w.x.split('').forEach(function (letter, j) { page[(first + r) * columns + at + j] = [letter.toUpperCase(), w]; });
            at += w.x.length + 1;
          });
        });
        return page;
      });
      var ABC = 'ABCDEFGHIJKLMNOPRSTUVWY', STEP = 0.075;
      return function (t) {
        var i = -1;
        lines.forEach(function (l, k) { if (l.s - 0.85 <= t) { i = k; } });
        var start = i < 0 ? 0 : lines[i].s - 0.85, page = pages[i] || {}, before = pages[i - 1] || {};
        cells.forEach(function (c, n) {
          var want = page[n] ? page[n][0] : ' ', had = before[n] ? before[n][0] : ' ';
          var flips = want === had && want === ' ' ? 0 : 3 + (n * 7 + i) % 4;
          var at = (t - start - c.x * 0.014 - c.y * 0.03) / STEP, k = Math.floor(at), q = at - k;
          function letter(m) { return m <= 0 ? had : m >= flips ? want : ABC[(n * 5 + m * 3) % ABC.length]; }
          var moving = !still && at > 0 && k < flips, a = moving ? letter(k) : at <= 0 && !still ? had : want, b = moving ? letter(k + 1) : a;
          var lit = !moving && page[n] && at > 0 && t >= page[n][1].s;
          var key = a + b + lit + (moving ? q.toFixed(1) : '');
          if (c.key === key) { return; }
          c.key = key;
          [b, a, a, b].forEach(function (x, m) { if (c.text[m].textContent !== x) { c.text[m].textContent = x; } });
          c.e.classList.toggle('lit', Boolean(lit));
          c.parts[2].style.transform = 'scaleY(' + (moving ? clamp(1 - q * 2) : 0) + ')';
          c.parts[3].style.transform = 'scaleY(' + (moving ? clamp(q * 2 - 1) : 0) + ')';
        });
      };
    },

    depth: function (s) {
      s.style.background = 'radial-gradient(60% 52% at 50% 22%, color-mix(in srgb, var(--acc) 34%, transparent), transparent), linear-gradient(color-mix(in oklab, var(--mid) 46%, var(--deep)), var(--deep))';
      var canvas = document.createElement('canvas'), g = canvas.getContext('2d'), specks = [], i;
      canvas.width = W; canvas.height = H; canvas.className = 'fill';
      s.append(canvas);
      for (i = 0; i < 70; i++) { specks.push([((i * 197) % 1000 / 1000 - 0.5) * 2600, ((i * 331) % 1000 / 1000 - 0.5) * 1700, (i * 613) % 1000 / 1000]); }
      var front = H * 0.78, far = H * 0.16, o = { weight: 800, rows: phone ? 3 : 2, cap: phone ? 116 : 150, leading: 1.06, track: -0.02, bottom: true };
      var set = lines.map(function (l) { return sweeping(setLine(s, l, [W * 0.06, 0, W * 0.88, front], o)); });
      set.forEach(function (e) { e.style.transformOrigin = '50% 100%'; });
      function near(d) { return 1 / (1 + Math.max(0, d) * 0.78); }
      return function (t) {
        var place = 0;
        lines.forEach(function (l, k) { var x = clamp((t - l.s + 0.6) / 0.85); if (k) { place += x * x * x * (x * (x * 6 - 15) + 10); } });
        g.clearRect(0, 0, W, H);
        g.fillStyle = '#fff';
        specks.forEach(function (d) {
          var z = 1 - ((d[2] + place * 0.55 + t * 0.018) % 1), k = 0.16 / (z + 0.06);
          g.globalAlpha = clamp((1 - z) * 1.2) * clamp(z * 7) * 0.5;
          g.beginPath(); g.arc(W / 2 + d[0] * k * 0.5, far + d[1] * k * 0.5, clamp(k * 2.1, 0.6, 4.5), 0, 7); g.fill();
        });
        // Each waiting line stands above the one in front of it, on a road to a point far away.
        var base = Math.floor(place + 1e-6), ys = {}, y = front;
        for (var k = base + 1; k < Math.min(lines.length, base + 6); k++) {
          var ahead = k - 1 - place, share = ahead < 0 ? 1 + ahead : 1, z = ahead < 0 ? 1 : near(ahead);
          y -= share * (set[k - 1].tall * z + H * 0.03 * z);
          ys[k] = y;
        }
        set.forEach(function (e, n) {
          var d = n - place, o2 = 0, scale = 1, dy = 0, blur = 0, u = -d;
          if (d > -1 && d < 0) { scale = 1 + u * u * 2.4; dy = u * u * H * 0.44; o2 = clamp(1 - u * 2.1); blur = u * 9; }
          else if (d >= 0 && d < 4.6) { scale = near(d); dy = (ys[n] || front) - front; o2 = Math.pow(0.66, d); blur = d < 1 ? 0 : Math.min(2.4, (d - 1) * 0.9); }
          visible(e, o2);
          if (o2 < 0.01) { return; }
          e.style.transform = 'translateY(' + dy.toFixed(1) + 'px) scale(' + scale.toFixed(3) + ')';
          e.style.filter = blur > 0.1 ? 'blur(' + blur.toFixed(1) + 'px)' : 'none';
          lines[n].w.forEach(function (w, j) { sweep(e.words[j], progress(w, t)); });
        });
      };
    },

    poster: function (s) {
      s.style.background = 'linear-gradient(150deg, color-mix(in oklab, var(--mid) 66%, var(--deep)), color-mix(in oklab, var(--mid) 26%, var(--deep)))';
      var set = lines.map(function (l) { return setLine(s, l, area(0.05, 0.07, 0.93), { weight: 900, rows: 4, cap: H * 0.46, leading: 0.9, track: -0.035, justify: true }); });
      set.forEach(function (e, k) {
        e.words.forEach(function (w, j) {
          w.style.transformOrigin = '50% 70%';
          if (lines[k].w[j].held) { w.style.color = 'var(--acc)'; } else if (lines[k].voice) { w.style.color = 'color-mix(in oklab, var(--acc2) 60%, #fff)'; }
        });
      });
      return function (t) {
        only(set, t, function (e, l) {
          l.w.forEach(function (w, j) {
            var a = (t - w.s + 0.05) / 0.24, k = out(a);
            e.words[j].style.opacity = a <= 0 ? 0.17 : 0.17 + 0.83 * k;
            e.words[j].style.transform = 'scale(' + (a <= 0 ? 1 : 1 + 0.13 * (1 - k) + (w.held ? 0.035 * Math.sin(progress(w, t) * Math.PI / 2) : 0)).toFixed(3) + ')';
          });
        });
      };
    },

    focus: function (s) {
      var size = phone ? W * 0.4 : W * 0.3, box = phone ? [W * 0.08, H * 0.46, W * 0.84, H * 0.46] : [W * 0.48, H * 0.1, W * 0.45, H * 0.8];
      add(s, 'sleeve', '', 'width:' + size + 'px;height:' + size + 'px;left:' + (phone ? W * 0.08 : W * 0.11) + 'px;top:' + (phone ? H * 0.08 : (H - size) / 2) + 'px');
      var set = lines.map(function (l) { return setLine(s, l, box, { weight: 750, rows: 5, cap: phone ? 96 : 112, leading: 1.08, track: -0.02 }); });
      set.forEach(function (e) { e.style.textAlign = 'left'; });
      return function (t) {
        var i = current(t);
        set.forEach(function (e, k) {
          var l = lines[k], next = lines[k + 1], end = Math.min(next ? next.s - 0.35 : length - 0.5, l.e + 1.5);
          var gone = clamp((t - end) / 0.4), come = clamp((t - l.s + 0.5) / 0.45), o = k === i || gone < 1 ? (1 - gone) * come : 0;
          visible(e, o);
          if (!o) { return; }
          e.style.transform = 'translateY(' + (-gone * gone * 26).toFixed(1) + 'px)';
          e.style.filter = gone ? 'blur(' + (gone * 12).toFixed(1) + 'px)' : 'none';
          l.w.forEach(function (w, j) {
            var clear = out((t - w.s + 0.16) / clamp(w.e - w.s + 0.15, 0.3, 0.8)), close = out(t - w.s + 1.1), blur = (1 - clear) * (15 - 4 * close), q = e.words[j].style;
            q.opacity = (0.2 + 0.12 * close + (0.8 - 0.12 * close) * clear).toFixed(3);
            q.filter = blur > 0.15 ? 'blur(' + blur.toFixed(1) + 'px)' : 'none';
            q.transform = clear < 1 ? 'scale(' + (1 + 0.05 * (1 - clear)).toFixed(3) + ')' : 'none';
          });
        });
      };
    },

    messages: function (s) {
      var u = phone ? 2.35 : 2.6, column = phone ? W * 0.9 : W * 0.56, floor = H * 0.93;
      if (!phone) { var a = W * 0.24; add(s, 'sleeve', '', 'width:' + a + 'px;height:' + a + 'px;left:' + W * 0.08 + 'px;top:' + (H - a) / 2 + 'px'); }
      var chat = add(s, 'chat', '', 'left:' + (phone ? W * 0.05 : W * 0.38) + 'px;width:' + column + 'px;font-size:' + 17 * u + 'px');
      function sent(k) { return lines[k].voice === 0; }
      function tail(k) { return !lines[k + 1] || sent(k + 1) !== sent(k); }
      function bubble(right, html) {
        var e = add(chat, 'bubble ' + (right ? 'sent' : 'got'), '<svg aria-hidden="true"><path/></svg><div>' + html + '</div>');
        e.style.padding = 7 * u + 'px ' + (right ? 17.5 : 12.5) * u + 'px ' + 7.5 * u + 'px ' + (right ? 12.5 : 17.5) * u + 'px';
        e.style.maxWidth = column * 0.84 + 'px';
        return e;
      }
      function outline(e, curled, right) {
        var w = e.offsetWidth, h = e.offsetHeight, r = Math.min(17.5 * u, h / 2), k = r * 0.42, b = w - 5.5 * u, svg = e.firstChild;
        function p() { return Array.from(arguments).map(function (v, i) { return (i % 2 || right ? v : w - v).toFixed(1); }).join(' '); }
        var d = 'M' + p(r, 0) + 'L' + p(b - r, 0) + 'C' + p(b - k, 0, b, k, b, r);
        d += curled ? 'L' + p(b, h - 9 * u) + 'C' + p(b, h - 3.6 * u, b + 2.4 * u, h - 0.9 * u, b + 5.5 * u, h) + 'C' + p(b + 1.5 * u, h + 0.7 * u, b - 3.6 * u, h - 0.5 * u, b - 6.4 * u, h - 3.2 * u) + 'C' + p(b - 9 * u, h - u, b - 12 * u, h, b - 15 * u, h)
          : 'L' + p(b, h - r) + 'C' + p(b, h - k, b - k, h, b - r, h);
        svg.setAttribute('width', w); svg.setAttribute('height', h + 2);
        svg.firstChild.setAttribute('d', d + 'L' + p(r, h) + 'C' + p(k, h, 0, h - k, 0, h - r) + 'L' + p(0, r) + 'C' + p(0, k, k, 0, r, 0) + 'Z');
      }
      var set = lines.map(function (l, k) {
        var words = l.w.map(function (w) { return '<span class="swept">' + w.x + '</span>'; });
        var e = bubble(sent(k), words.slice(0, -1).join(' ') + ' <em>' + words[words.length - 1] + ' <q>' + l.emoji + '</q></em>');
        // Hug the text, so a wrapped line leaves no empty space.
        var range = document.createRange(), zoom = e.getBoundingClientRect().width / e.offsetWidth || 1;
        range.selectNodeContents(e.lastChild);
        var boxes = Array.from(range.getClientRects());
        e.style.width = Math.ceil((Math.max.apply(null, boxes.map(function (b) { return b.right; })) - Math.min.apply(null, boxes.map(function (b) { return b.left; }))) / zoom + 30 * u + 2) + 'px';
        e.words = Array.from(e.querySelectorAll('span'));
        e.mark = e.querySelector('q');
        e.tall = e.offsetHeight;
        outline(e, tail(k), sent(k));
        return e;
      });
      var dots = bubble(false, '<div class="dots"><i></i><i></i><i></i></div>');
      outline(dots, true, false);
      var clock = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      var delivered = add(chat, 'receipt', 'Delivered'), read = add(chat, 'receipt', '<b>Read</b> ' + clock), ys = [], last = null;
      return function (t) {
        var i = current(t), next = lines[i + 1], typing = next && !sent(i + 1) && t > (i < 0 ? 0 : lines[i].e + 0.25);
        // Read: the newest sent line that the other side has begun to answer. Delivered: a newer one.
        var top = i, k;
        if (!typing) { while (top >= 0 && sent(top)) { top--; } }
        while (top >= 0 && !sent(top)) { top--; }
        var readAt = top, deliveredAt = i >= 0 && sent(i) && i > readAt && tail(i) && t > lines[i].s + 0.6 ? i : -1;
        var y = floor - (typing ? dots.offsetHeight + 9 * u : 0), goal = [], labels = {};
        for (k = i; k >= 0; k--) {
          if (k === readAt || k === deliveredAt) { y -= 17 * u; labels[k] = y + 3 * u; }
          y -= set[k].tall;
          goal[k] = y;
          y -= k && !tail(k - 1) ? 2.5 * u : 9 * u;
        }
        var step = last === null || t < last || t - last > 0.5 ? 1 : 1 - Math.exp(-(t - last) * 12);
        last = t;
        set.forEach(function (e, n) {
          if (n > i) { ys[n] = null; visible(e, 0); return; }
          var age = t - lines[n].s + 0.12, p = clamp(age / 0.38), rise = out(p) + 0.12 * Math.sin(p * Math.PI) * (1 - p), mine = sent(n);
          ys[n] = ys[n] == null ? goal[n] : mix(ys[n], goal[n], step);
          e.style.transform = 'translateY(' + (ys[n] + (mine ? (1 - rise) * 24 * u : 0)).toFixed(1) + 'px) scale(' + (mine ? 0.94 + 0.06 * rise : 0.55 + 0.45 * rise).toFixed(3) + ')';
          visible(e, clamp(age / (mine ? 0.2 : 0.1)));
          lines[n].w.forEach(function (w, j) { sweep(e.words[j], progress(w, t)); });
          var pop = clamp((t - lines[n].w[lines[n].w.length - 1].s) / 0.5);
          e.mark.style.transform = 'scale(' + (pop <= 0 ? 0 : 1 + 0.5 * Math.sin(pop * Math.PI) * (1 - pop) - Math.pow(1 - pop, 3)).toFixed(3) + ')';
        });
        [[delivered, deliveredAt], [read, readAt]].forEach(function (r) {
          visible(r[0], r[1] >= 0 ? 0.8 : 0);
          if (r[1] >= 0) { r[0].style.transform = 'translateY(' + (labels[r[1]] + ys[r[1]] - goal[r[1]]).toFixed(1) + 'px)'; }
        });
        visible(dots, typing ? 1 : 0);
        dots.style.transform = 'translateY(' + (floor - dots.offsetHeight) + 'px)';
        dots.querySelectorAll('i').forEach(function (d, j) { d.style.opacity = 0.35 + 0.5 * Math.max(0, Math.sin(t * 4.6 - j * 0.9)); });
      };
    },

    water: function (s) {
      var canvas = document.createElement('canvas');
      canvas.className = 'fill';
      s.append(canvas);
      return lake(canvas) || LOOKS.depth(s);
    }
  };

  // Bricks for the neon sign: the faces, or only the joints, which stay dark when light falls on the wall.
  function bricks(joints) {
    var c = document.createElement('canvas'), g = c.getContext('2d'), x, y;
    c.width = 432; c.height = 216;
    g.scale(2, 2);
    if (joints) { g.fillStyle = 'rgba(0,0,0,.66)'; g.fillRect(0, 0, 216, 108); }
    for (y = 0; y < 4; y++) {
      for (x = -1; x < 3; x++) {
        var at = x * 72 + (y % 2 ? 36 : 0);
        if (joints) { g.clearRect(at + 1.6, y * 27 + 1.6, 68.8, 23.8); } else {
          g.globalAlpha = 0.6 + 0.4 * ((((x + 3) % 3) * 0.31 + y * 0.17) % 1);
          g.fillStyle = 'rgba(255,255,255,.13)';
          g.fillRect(at + 1.6, y * 27 + 1.6, 68.8, 23.8);
        }
        g.globalAlpha = 0.5;
        g.fillStyle = 'rgba(255,255,255,.17)';
        g.fillRect(at + 3, y * 27 + 2, 66, 1);
        g.globalAlpha = 1;
      }
    }
    return "url('" + c.toDataURL() + "')";
  }

  // On the water: one shader draws the sky, the lake, the rings and the words ---------------
  var WATER = [
    'precision highp float; uniform vec2 V; uniform float t, beat, hz; uniform vec3 s0, s1, s2, sun, deep, acc; uniform vec4 L0, L1, R[8]; uniform sampler2D T0, T1, P; varying vec2 v;',
    'float h(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }',
    'float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }',
    'float fb(vec2 p) { return n(p) * .55 + n(p * 2.1 + 7.) * .3 + n(p * 4.3 + 3.) * .15; }',
    'vec3 sky(vec2 p) {',
    '  float y = clamp(p.y / hz, 0., 1.); vec3 c = mix(s0, s1, smoothstep(0., .72, y)); c = mix(c, s2, smoothstep(.45, 1.02, y));',
    '  float cl = fb(vec2(p.x * .0021 + t * .006, p.y * .011 - t * .002)); c = mix(c, mix(c, s2, .55), smoothstep(.5, .85, cl) * .6 * smoothstep(0., .5, y)); c = mix(c, s0 * .8 + s1 * .2, smoothstep(.55, .2, cl) * .28);',
    '  vec2 q = (p - vec2(V.x * .668, hz - 34.)) / vec2(620., 300.); c += (sun - c) * exp(-dot(q, q) * 2.6) * .5; q = (p - vec2(V.x * .668, hz - 34.)) / vec2(1500., 40.); c += (sun - c) * exp(-dot(q, q) * 3.) * .22; return c;',
    '}',
    // L: base line, how far sunk, opacity, row height. The answer: letter, soft light around it, how far sung.
    'vec3 txt(sampler2D T, vec4 L, float row, vec2 p) {',
    '  float r = step(p.y - L.y, L.x - L.w); vec4 g = texture2D(P, vec2(p.x / V.x, (row + r + .5) / 4.)); vec2 q = vec2(p.x / V.x, (p.y - L.y - g.y * 9. - (L.x - 400.)) / 440.);',
    '  if (q.y < 0. || q.y > 1.) return vec3(0); vec4 k = texture2D(T, q); return vec3(k.r * L.z, k.g * L.z, g.x);',
    '}',
    'vec3 word(vec2 p) { vec3 a = txt(T0, L0, 0., p), b = txt(T1, L1, 2., p); return a.x + a.y > b.x + b.y ? a : b; }',
    'void main() {',
    '  vec2 p = v; vec3 c; float bs = L0.x, m2 = V.x * .5;',
    '  if (p.y < hz) c = sky(p); else {',
    '    float s = (p.y - hz) / (V.y - hz), d = 1. / (s * 1.6 + .05); vec2 w = vec2((p.x - m2) * d * .0021, d * 2.1); float e = .012 * d;',
    '    vec2 m = vec2(t * .12, t * .34); float a = fb(w * vec2(1.6, 2.4) + m), ax = fb((w + vec2(e, 0)) * vec2(1.6, 2.4) + m), ay = fb((w + vec2(0, e)) * vec2(1.6, 2.4) + m);',
    '    vec2 sl = vec2(ax - a, ay - a) / e * (.32 + .22 * beat) * smoothstep(0., .25, s) * .7; float sp = 0.;',
    '    for (int i = 0; i < 8; i++) { vec4 r = R[i]; if (r.z < 0.) continue; vec2 q = vec2(p.x - r.x, (p.y - r.y) * 3.5); float l = length(q) + .001, ra = 26. + r.z * (250. - r.z * 22.), wd = 20. + r.z * 26., k2 = (l - ra) / wd, en = exp(-k2 * k2) * exp(-r.z * 1.15) * smoothstep(0., .1, r.z) * r.w; float hh = sin((l - ra) * (.17 - .02 * r.z)) * en; sl += q / l * hh * vec2(.9, 1.6); sp += hh * (.55 + .45 * q.y / l); }',
    '    float k = .25 + s; vec2 rp = vec2(p.x + sl.x * 46. * k, hz - (p.y - hz) * .82 - sl.y * 70. * k); c = sky(vec2(rp.x, clamp(rp.y, 0., hz - 1.)));',
    '    c = mix(c, c * .72 + deep * .06, .8); c = mix(c, deep, .62 * smoothstep(0., 1., s));',
    '    float gx = (p.x - V.x * .668) / (120. + s * 420.), g = smoothstep(.13, .5, sl.y) * exp(-gx * gx); c += (sun - c) * g * .55;',
    '    c += sun * max(0., sp) * .42; c -= c * max(0., -sp) * .55;',
    '    if (p.y > bs - 1.) {',
    '      float D = p.y - bs, cov = 0., lit = 0., gl = 0.;',
    '      for (int i = 0; i < 7; i++) { float f = (float(i) - 3.) / 3.; vec2 q = vec2(p.x + sl.x * (5. + D * .34) + f * sl.x * 4., bs - D * .94 - 1. - sl.y * (3. + D * .26) + f * (.6 + D * .05)); vec3 x = word(vec2(q.x, min(q.y, bs - .5))); cov += x.x; lit += x.x * x.z; gl += x.y * x.z; }',
    '      float fa = exp(-D / 210.) * smoothstep(0., 5., D + 3.); c = mix(c, mix(vec3(1), acc, .16), (cov / 7. * .13 + lit / 7. * .6) * fa); c += acc * gl / 7. * .26 * fa;',
    '    }',
    '    c = mix(c, sky(vec2(p.x, hz - 2.)), exp(-s * 26.) * .85);',
    '  }',
    '  if (p.y < bs + .5) { vec3 x = word(p); float cut = smoothstep(bs + .5, bs - 1., p.y); c += acc * x.y * x.z * .13 * cut; c = mix(c, vec3(1), x.x * mix(.5, 1., x.z) * cut); }',
    '  c *= 1. - .22 * pow(abs(p.x / m2 - 1.), 2.4); c += (h(gl_FragCoord.xy + t) - .5) / 180.; gl_FragColor = vec4(c, 1);',
    '}'].join('\n');
  function lake(canvas) {
    var gl = canvas.getContext('webgl', { antialias: false });
    if (!gl) { canvas.remove(); return null; }
    var program = gl.createProgram();
    [[gl.VERTEX_SHADER, 'attribute vec2 a; uniform vec2 V; varying vec2 v; void main() { v = vec2((a.x * .5 + .5) * V.x, (.5 - a.y * .5) * V.y); gl_Position = vec4(a, 0, 1); }'], [gl.FRAGMENT_SHADER, WATER]].forEach(function (x) {
      var shader = gl.createShader(x[0]);
      gl.shaderSource(shader, x[1]);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { canvas.remove(); return null; }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(program, 'a'), at = {};
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    function u(name) { return at[name] || (at[name] = gl.getUniformLocation(program, name)); }
    function texture() {
      var x = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, x);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); });
      return x;
    }
    var base = H * 0.64, sung = texture();
    // One line as a texture: red the letters, green their soft light.
    var set = lines.map(function (l) {
      var r = rowsFor(l, [0, 0, W * 0.86, H * 0.5], { weight: 800, rows: 2, cap: 170, leading: 1.08, track: -0.02 }), f = r.sizes[0], S = 1.5, c = document.createElement('canvas'), g = c.getContext('2d'), words = [];
      c.width = Math.round(W * S); c.height = Math.round(440 * S);
      g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
      g.scale(S, S);
      g.font = '800 ' + f + 'px ' + ROUND;
      g.globalCompositeOperation = 'lighter';
      var descent = g.measureText(said(r.rows[r.rows.length - 1])).actualBoundingBoxDescent;
      r.rows.forEach(function (row, q) {
        var text = said(row), x = W / 2 - g.measureText(text).width / 2, y = 400 - descent - 3 - (r.rows.length - 1 - q) * f * 1.08, before = '';
        g.fillStyle = '#f00'; g.fillText(text, x, y);
        g.save(); g.shadowColor = '#0f0'; g.shadowBlur = 44 * S; g.shadowOffsetX = 4000 * S; g.fillStyle = '#0f0'; g.fillText(text, x - 4000, y); g.fillText(text, x - 4000, y); g.restore();
        row.forEach(function (w) { var from = x + g.measureText(before).width; words.push({ w: w, row: r.rows.length - 1 - q, a: from, b: from + g.measureText(w.x).width }); before += w.x + ' '; });
      });
      var T = texture();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      return { T: T, words: words, row: f * 1.08, split: r.rows.length > 1 ? f * 1.08 + descent + 3 - f * 0.27 : 9000 };
    });
    var data = new Uint8Array(W * 16);
    return function (t) {
      var w = Math.round(Math.min(1512, screen.clientWidth * Math.min(1.5, devicePixelRatio || 1))), h = Math.round(w * H / W), i = Math.max(0, current(t + 0.35)), rings = [];
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      data.fill(0);
      [i, i - 1].forEach(function (k, q) {
        var z = set[k], l = lines[k], next = lines[k + 1], before = lines[k - 1];
        if (!z) { gl.uniform4f(u('L' + q), base, 0, 0, 150); return; }
        var end = next ? Math.min(Math.max(next.s - 0.66, l.e - 0.05), l.e + 2) : length - 0.5, start = before ? Math.min(l.s - 0.12, Math.max(l.s - 0.42, before.e + 0.22)) : l.s - 0.42;
        var up = still ? 1 : out((t - start) / 0.5), down = clamp((t - end) / 0.32), depth = z.row * 2.2;
        gl.uniform4f(u('L' + q), base, (1 - up) * depth * 0.55 + down * down * depth * 0.6, clamp((t - start) / 0.16) * (1 - clamp((down - 0.3) / 0.7)), z.split);
        gl.activeTexture(gl.TEXTURE0 + q);
        gl.bindTexture(gl.TEXTURE_2D, z.T);
        z.words.forEach(function (b) {
          var p = progress(b.w, t), age = t - b.w.s, bob = age > 0 ? Math.exp(-age * 3.4) * Math.sin(age * 9) : 0, row = (q * 2 + b.row) * W;
          for (var x = Math.max(0, Math.floor(b.a - 8)); x < b.b + 8 && x < W; x++) {
            data[(row + x) * 4] = p > 0 ? Math.round(clamp((b.a + (b.b - b.a + 50) * p - x) / 50) * 255) : 0;
            data[(row + x) * 4 + 1] = Math.round(clamp(bob) * 255);
          }
          if (age >= 0 && age < 3.4) { rings.push([(b.a + b.b) / 2, base + 2, age, b.w.held ? 1.25 : 0.8]); }
        });
      });
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, sung);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      rings.sort(function (a2, b2) { return b2[2] - a2[2]; });
      rings = rings.slice(-8);
      while (rings.length < 8) { rings.push([0, 0, -1, 0]); }
      gl.uniform4fv(u('R'), rings.reduce(function (a2, b2) { return a2.concat(b2); }, []));
      gl.uniform1i(u('T0'), 0); gl.uniform1i(u('T1'), 1); gl.uniform1i(u('P'), 2);
      gl.uniform2f(u('V'), W, H);
      gl.uniform1f(u('t'), t + 20); gl.uniform1f(u('beat'), beat(t)); gl.uniform1f(u('hz'), H * 0.47);
      [['s0', song.sky[0]], ['s1', song.sky[1]], ['s2', song.sky[2]], ['sun', song.sun], ['deep', song.deep], ['acc', song.acc]].forEach(function (x) { gl.uniform3fv(u(x[0]), rgb(x[1])); });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  // The cover for Cover letters: nothing too dark to read on black.
  function lift(url, done) {
    var image = new Image();
    image.onload = function () {
      var c = document.createElement('canvas'), g = c.getContext('2d'), accent = rgb(song.acc), i, j;
      c.width = c.height = 640;
      g.drawImage(image, 0, 0, 640, 640);
      var d = g.getImageData(0, 0, 640, 640), p = d.data;
      for (i = 0; i < p.length; i += 4) {
        var q = [p[i] / 255, p[i + 1] / 255, p[i + 2] / 255], y = q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11;
        var grey = clamp(1 - (Math.max(q[0], q[1], q[2]) - Math.min(q[0], q[1], q[2])) * 3.4) * 0.6, want = 0.42 + 0.5 * y;
        q = q.map(function (x, k) { return mix(x, accent[k] * y / 0.6, grey); });
        var now = Math.max(0.02, q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11);
        q = q.map(function (x) { return x * want / now; });
        var over = Math.max(q[0], q[1], q[2]);
        for (j = 0; j < 3; j++) { p[i + j] = clamp(over > 1 ? mix(q[j], want, clamp((over - 1) / (over - want + 0.001))) : q[j]) * 255; }
      }
      g.putImageData(d, 0, 0);
      done('url("' + c.toDataURL('image/jpeg', 0.9) + '")');
    };
    image.src = url;
  }

  // Running -----------------------------------------------------------------------------
  var look = 'water', scene, draw, time = 0, chosen = false, seen = false, last = 0, turns = 0;
  function build() {
    if (!song) { return; }
    if (scene) {
      var old = scene.querySelector('canvas'), gl = old && old.getContext('webgl'), lose = gl && gl.getExtension('WEBGL_lose_context');
      if (lose) { lose.loseContext(); }
      scene.remove();
    }
    phone = screen.clientWidth <= 640;
    W = phone ? 760 : 1512;
    H = Math.round(W * screen.clientHeight / screen.clientWidth);
    scene = add(screen, 'scene', '', 'width:' + W + 'px;height:' + H + 'px;transform:scale(' + screen.clientWidth / W + ')');
    scene.style.setProperty('--deep', song.deep);
    scene.style.setProperty('--mid', song.sky[1]);
    scene.style.setProperty('--acc', song.acc);
    scene.style.setProperty('--acc2', song.acc2);
    scene.style.setProperty('--cover', cover);
    scene.style.setProperty('--lifted', song.lifted || cover);
    draw = LOOKS[look](scene);
    draw(time);
  }
  function choose(next) {
    look = next;
    turns = 0;
    time = still ? lines[look === 'messages' ? 3 : 1].e - 0.7 : 0.5;
    about.textContent = ABOUT[look];
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.words === look)); });
    build();
  }
  section.addEventListener('click', function (e) {
    var button = e.target.closest('button[data-words]');
    if (button) { chosen = true; choose(button.dataset.words); }
  });
  var asked = 0;
  document.addEventListener('ripple:song', function (e) {
    var url = e.detail.cover, mine = ++asked;
    setSong(e.detail);
    choose(look);
    lift(url, function (lifted) {
      if (mine !== asked) { return; }
      song.lifted = lifted;
      scene.style.setProperty('--lifted', lifted);
    });
  });
  function frame(t) {
    if (!seen) { return; }
    var step = Math.min(0.1, (t - last) / 1000);
    last = t;
    time += step;
    if (time > length) { time = 0; turns++; }
    // Until someone picks a look, show the next one after three lines.
    if (!chosen && (time > lines[look === 'messages' ? 4 : 2].e + 0.5 || turns)) {
      var at = buttons.findIndex(function (b) { return b.dataset.words === look; });
      choose(buttons[(at + 1) % buttons.length].dataset.words);
    }
    draw(time);
    requestAnimationFrame(frame);
  }
  var size = 0;
  new ResizeObserver(function () { if (screen.clientWidth !== size) { size = screen.clientWidth; build(); } }).observe(screen);
  if (document.fonts) {
    Promise.all(['900 40px Nunito', '400 40px "Tilt Neon"', '600 40px "Barlow Condensed"'].map(function (f) { return document.fonts.load(f); })).then(build);
  }
  if (!still) {
    new IntersectionObserver(function (entries) {
      var now = entries[entries.length - 1].isIntersecting;
      if (now && !seen) { seen = true; last = performance.now(); requestAnimationFrame(frame); }
      seen = now;
    }).observe(screen);
  }
})();
