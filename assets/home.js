// Home page scene. Scrolling moves into the photographed MacBook's screen, through five
// lines of "lyrics", to the lock screen, and back out. No libraries, no network requests.
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  function one(selector, root) { return (root || document).querySelector(selector); }
  function all(selector, root) { return Array.from((root || document).querySelectorAll(selector)); }
  function clamp(x, low, high) { return Math.min(high, Math.max(low, x)); }
  function part(x) { return clamp(x, 0, 1); }
  function ease(x) { return x * x * x * (x * (6 * x - 15) + 10); }
  function spans(text) { return text.trim().split(/\s+/).map(function (w) { return '<i>' + w + '</i>'; }).join(' '); }

  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Made-up songs. bg and ink colour the page, glow the lamp, colours the wallpaper.
  var SONGS = [
    { title: 'Slow Light', bg: '#ee6a2c', ink: '#210a04', glow: '#ff8f3c', tint: 0.42,
      colours: ['#f2601f', '#ee9333', '#a81d1c', '#27b9d8', '#4a0f1e'],
      lyrics: ['Leave the window open', 'The city hums in orange', 'Slow light on the water', 'And every room is louder', 'Stay until the morning', 'Nothing else is moving'] },
    { title: 'Overpass', bg: '#1c08b4', ink: '#ffd6ea', glow: '#8a3cff', tint: 0.7,
      colours: ['#1a04c8', '#f01a90', '#ff5420', '#3508f0', '#07022e'],
      lyrics: ['Red lights in a long line', 'We were under the overpass', 'Counting every engine', 'Nobody going home', 'Say it like you mean it', 'Then we let it go'] },
    { title: 'Salt Room', bg: '#0c4d50', ink: '#f5e8c6', glow: '#4fc4b0', tint: 0.7,
      colours: ['#0d5a5e', '#79bfae', '#e9cf97', '#062a33', '#1f8583'],
      lyrics: ['Hold your breath under', 'There is a room of salt', 'Morning comes in sideways', 'And we float in it', 'Tell me when it turns', 'Blue above and under'] }
  ];

  var header = one('.site-header'), track = one('.track'), stage = one('.stage');
  var photo = one('.photo'), wall = one('#wall'), mini = one('.mini'), full = one('.full');
  var desktop = one('.desktop'), lock = one('.lock'), menubar = one('.menubar'), sample = one('.sample');
  var looks = one('.looks'), intro = one('#intro'), outro = one('#outro');
  var list = one('.lines > div'), lines = all('.lines p');
  var buttons = all('.songs button'), covers = buttons.map(function (b) { return one('.art', b); });
  var arts = all('.mini .art, .full .art, .looks > .art'), panels = all('.shot canvas, .screen > canvas');
  var sung = all('.duet p, .arabic p, .talk p, .moment > p');

  lines.forEach(function (line) { line.innerHTML = spans(line.textContent); });

  var now = new Date();
  var day = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  var short = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  var time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  one('[data-now]').textContent = short + '  ' + time;
  one('[data-date]').textContent = day;
  one('[data-time]').textContent = time;

  // Songs ---------------------------------------------------------------------------
  var chosen = 0, shift = 0, current = -1;
  function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16) / 255; }); }
  function flat(song) { return song.colours.map(rgb).reduce(function (a, b) { return a.concat(b); }, []); }
  var goal = flat(SONGS[0]), colours = goal.slice();

  var TALK = flat({ colours: ['#8a2342', '#e8953c', '#3d1240', '#dc4a2c', '#1f0a26'] });
  function beside(offset) { return (current + Number(offset)) % SONGS.length; }
  function sing(line, count) { Array.from(line.children).forEach(function (w, i) { w.className = i < count ? 'sung' : ''; }); }
  all('.duet p, .arabic p, .talk p').forEach(function (p) { p.innerHTML = spans(p.textContent); });

  function showSong() {
    var n = (chosen + shift) % SONGS.length;
    if (n === current) { return; }
    current = n;
    var song = SONGS[n], style = document.body.style;
    style.setProperty('--bg', song.bg);
    style.setProperty('--ink', song.ink);
    style.setProperty('--glow', song.glow);
    style.setProperty('--tint', song.tint);
    goal = flat(song);
    arts.forEach(function (art) { art.dataset.n = n; art.innerHTML = covers[n].innerHTML; });
    all('[data-title]').forEach(function (e) { e.textContent = song.title; });
    sample.innerHTML = song.lyrics.slice(0, 4).map(function (text, i) {
      return i === 1 ? '<p class="on">' + spans(text) + '</p>' : '<p>' + text + '</p>';
    }).join('');
    buttons.forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === n)); });
    // The small wallpapers further down each show another song.
    all('.shot .art').forEach(function (art) { art.dataset.n = beside(art.dataset.offset); art.innerHTML = covers[art.dataset.n].innerHTML; });
    all('[data-title-of]').forEach(function (e) { e.textContent = SONGS[beside(e.dataset.titleOf)].title; });
    all('[data-line]').forEach(function (e) { e.innerHTML = spans(SONGS[beside(e.dataset.line)].lyrics[2]); });
    panels.forEach(function (c) { c.colours = c.dataset.song === 'talk' ? TALK : flat(SONGS[beside(c.dataset.song)]); });
    document.dispatchEvent(new CustomEvent('ripple:song', { detail: { colours: goal, song: song, cover: one('img', covers[n]).src } }));
    if (still) { sung.forEach(function (p) { sing(p, 99); }); }
    if (still) { all('.on i', sample).forEach(function (w) { w.className = 'sung'; }); paint(20, 1); }
  }
  buttons.forEach(function (b, i) { b.addEventListener('click', function () { chosen = i; showSong(); }); });

  // Wallpaper: flowing colours, drawn small and stretched ------------------------------
  var gl = wall.getContext('webgl', { antialias: false }), uTime, uColours;
  function shader(type, source) {
    var s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  }
  function setUpWall() {
    var program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, [
      'precision highp float; uniform float t; uniform vec3 c[5];',
      'void main() {',
      '  vec2 u = gl_FragCoord.xy / vec2(480., 300.); u.x *= 1.6;',
      '  vec2 q = u * 1.15;',
      '  for (int i = 0; i < 4; i++) { float k = float(i); q += vec2(sin(q.y * 1.7 + t * .23 + k * 1.9), cos(q.x * 1.5 - t * .19 + k * 2.3)) * .52; }',
      '  float a = .5 + .5 * sin(q.x * 1.6 + t * .1), b = .5 + .5 * sin(q.y * 1.9 + q.x * .6);',
      '  float d = .5 + .5 * sin((q.x - q.y) * 1.4 + 1.7), e = .5 + .5 * cos(q.y * 1.3 - q.x * 1.1 + t * .13);',
      '  vec3 r = mix(c[0], c[2], smoothstep(.35, .95, a));',
      '  r = mix(r, c[1], smoothstep(.55, 1., b) * .85);',
      '  r = mix(r, c[3], smoothstep(.66, 1., d) * .8);',
      '  r = mix(r, c[4], smoothstep(.55, 1., e) * .75) * .86;',
      '  r += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9, 78.2))) * 43758.5) - .5) / 160.;',
      '  gl_FragColor = vec4(r, 1.);',
      '}'].join('\n')));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    uTime = gl.getUniformLocation(program, 't');
    uColours = gl.getUniformLocation(program, 'c');
    gl.viewport(0, 0, 480, 300);
  }
  if (gl) {
    setUpWall();
    wall.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    wall.addEventListener('webglcontextrestored', function () { setUpWall(); paint(20, 1); });
  }
  function paint(t, speed) {
    for (var i = 0; i < 15; i++) { colours[i] += (goal[i] - colours[i]) * speed; }
    // Paint each small wallpaper that is on screen with its own colours, and copy it over.
    if (gl) {
      panels.forEach(function (c, i) {
        if (!c.visible) { return; }
        gl.uniform1f(uTime, t + i * 17);
        gl.uniform3fv(uColours, c.colours);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        c.getContext('2d').drawImage(wall, 0, 0);
      });
    }
    if (!gl) { wall.style.background = 'linear-gradient(120deg,' + SONGS[current].colours.join() + ')'; return; }
    gl.uniform1f(uTime, t);
    gl.uniform3fv(uColours, colours);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Four-corner mapping: the CSS matrix that carries corners `from` onto corners `to` ---
  function mapping(from, to) {
    var rows = [], b = [], i, c, r;
    for (i = 0; i < 4; i++) {
      var x = from[i][0], y = from[i][1], u = to[i][0], v = to[i][1];
      rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      rows.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    for (i = 0; i < 8; i++) {
      var best = i;
      for (r = i + 1; r < 8; r++) { if (Math.abs(rows[r][i]) > Math.abs(rows[best][i])) { best = r; } }
      var row = rows[i]; rows[i] = rows[best]; rows[best] = row;
      var value = b[i]; b[i] = b[best]; b[best] = value;
      for (r = 0; r < 8; r++) {
        if (r === i) { continue; }
        var f = rows[r][i] / rows[i][i];
        for (c = i; c < 8; c++) { rows[r][c] -= f * rows[i][c]; }
        b[r] -= f * b[i];
      }
    }
    var h = b.map(function (v2, n) { return v2 / rows[n][n]; });
    return 'matrix3d(' + [h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, 1].join() + ')';
  }

  // Layout ----------------------------------------------------------------------------
  // Size of the cropped photo and the MacBook screen's corners in it (scripts/make_images.py).
  var PHOTO = [3874, 4140], CORNERS = [[1935, 1860], [3626, 2024], [3477, 3241], [1792, 2976]];
  var SCREEN = [[0, 0], [1440, 0], [1440, 900], [0, 900]];
  var width, height, inPhoto, inRoom, filling, fit;

  function measure() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    var phone = width <= 820;
    var scale = phone ? width * 1.16 / PHOTO[0] : Math.max(height * 1.02 / PHOTO[1], width * 0.67 / PHOTO[0]);
    var left = width - PHOTO[0] * scale + (phone ? width * 0.04 : 0), top = height - PHOTO[1] * scale;
    photo.style.width = PHOTO[0] * scale + 'px';
    photo.style.height = PHOTO[1] * scale + 'px';
    inPhoto = CORNERS.map(function (p) { return [p[0] * scale, p[1] * scale]; });
    inRoom = inPhoto.map(function (p) { return [left + p[0], top + p[1]]; });
    fit = Math.max(width / 1440, height / 900) * 1.002;
    filling = SCREEN.map(function (p) { return [(width - 1440 * fit) / 2 + p[0] * fit, (height - 900 * fit) / 2 + p[1] * fit]; });
    draw();
  }

  function show(element, opacity) {
    element.style.opacity = opacity;
    element.style.visibility = opacity > 0 ? 'visible' : 'hidden';
  }
  function middle(line) { return line.offsetTop + line.offsetHeight / 2; }

  // Timeline, in screen heights scrolled: 0.1 to 1.3 zoom in, 1.3 to 4.05 lyrics,
  // 4.1 to 5 lock screen, 5 to 6.1 zoom out.
  var at = null;
  function draw() {
    var box = track.getBoundingClientRect(), target = -box.top / height;
    // Follow the scroll with a little weight, so a mouse wheel glides too.
    at = still || at === null || Math.abs(target - at) > 1.5 ? target : at + (target - at) * 0.24;
    if (Math.abs(target - at) > 0.0004) { queue(); } else { at = target; }
    header.classList.toggle('low', looks.getBoundingClientRect().bottom < 70);
    if (box.bottom < 0) { at = target; return; }
    var leaving = at > 3.2;
    var zoom = leaving ? 1 - part((at - 5) / 1.1) : part((at - 0.1) / 1.2);
    if (still) { zoom = zoom > 0.5 ? 1 : 0; }
    var z = ease(zoom);
    var corners = inRoom.map(function (p, i) {
      return [p[0] + (filling[i][0] - p[0]) * z, p[1] + (filling[i][1] - p[1]) * z];
    });
    photo.style.transform = mapping(inPhoto, corners);
    photo.style.visibility = z > 0.999 ? 'hidden' : '';
    wall.style.transform = mini.style.transform = mapping(SCREEN, corners);

    menubar.style.opacity = 1 - part(zoom / 0.35);
    desktop.style.opacity = leaving ? 0 : 1 - part((zoom - 0.62) / 0.24);
    lock.style.opacity = leaving ? part((at - 4.3) / 0.3) : 0;
    var narrow = Math.min(1, width / fit / 590);   // shrink the lock screen to a phone's width
    lock.style.transform = 'scale(' + (1 - (1 - narrow) * z) + ')';
    full.style.opacity = leaving ? 1 - part((at - 4.1) / 0.3) : part((zoom - 0.86) / 0.14);
    show(intro, leaving ? 0 : 1 - part(zoom / 0.3));
    show(outro, leaving ? 1 - part(zoom / 0.3) : 0);

    var line = clamp((at - 1.3) / 0.55, 0, 4.999), n = Math.floor(line), done = line - n;
    lines.forEach(function (p, i) {
      var away = Math.abs(i - n), words = p.children;
      p.style.filter = away ? 'blur(' + Math.min(5, 1.5 + away * 1.4) + 'px)' : '';
      p.style.opacity = i < n ? 0.45 : 1;
      for (var j = 0; j < words.length; j++) {
        words[j].className = i < n || (i === n && done * 1.35 > j / words.length) ? 'sung' : '';
      }
    });
    var from = middle(lines[n]), to = middle(lines[Math.min(4, n + 1)]);
    list.style.transform = 'translateY(' + -(from + (to - from) * ease(part((done - 0.8) / 0.2))) + 'px)';

    // "New song, new colours." changes the song.
    var next = at > 1.85 ? 1 : 0;
    if (next !== shift) { shift = next; showSong(); }
  }

  // Running ----------------------------------------------------------------------------
  var queued = false;
  function queue() {
    if (queued) { return; }
    queued = true;
    requestAnimationFrame(function () { queued = false; draw(); });
  }
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', measure);

  showSong();
  measure();
  panels.forEach(function (c) { c.visible = true; });
  paint(20, 1);
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(measure); }

  // The wallpapers run at about 30 frames a second, and only while one of them can be seen.
  var running = false, last = 0, startedAt = performance.now(), seen = new Set();
  function frame(t) {
    if (!running) { return; }
    if (t - last > 32) {
      last = t;
      paint(20 + (t - startedAt) / 1000, 0.06);
      var words = all('.on i', sample);
      sing(words[0].parentNode, 1 + Math.floor(t / 420) % (words.length + 4));
      all('.shot > div').forEach(function (box) {
        var lines = all(':scope > p', box), total = 0, count;
        lines.forEach(function (p) { total += p.children.length; });
        count = Math.floor(t / 380) % (total + 6);
        lines.forEach(function (p) { sing(p, count); count -= p.children.length; });
      });
    }
    requestAnimationFrame(frame);
  }
  if (!still) {
    var watcher = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.visible = e.isIntersecting; seen[e.isIntersecting ? 'add' : 'delete'](e.target); });
      if (seen.size && !running) { running = true; requestAnimationFrame(frame); }
      running = seen.size > 0;
    });
    [track].concat(panels).forEach(function (e) { watcher.observe(e); });
  }
})();
