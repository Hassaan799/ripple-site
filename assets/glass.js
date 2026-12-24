// The live wallpaper under "Swap the cover for glass": a blob or nine bars of glass over
// the song's colours. The rhythm is made up here. No libraries, no network requests.
(function () {
  'use strict';
  var section = document.querySelector('.looks'), canvas = document.querySelector('#glass');
  var about = document.querySelector('[data-about]');
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ABOUT = {
    cover: 'The album cover, with its colours all around it and the lyrics alongside.',
    blob: 'Blob is a drop of liquid glass. It swells with the bass and bends the colours behind it.',
    bars: 'Glass bars are nine bars, from deep bass on the left to bright highs on the right.'
  };
  // Folds, sheen and pace of the three backgrounds. Album colour holds still.
  var GROUND = { album: [0.35, 0, 0], silk: [0.75, 1, 1], liquid: [1.3, 0, 0.55] };

  var look = 'blob', ground = 'silk';
  var goal = new Array(15).fill(0.2), colours = null;
  var now = { bars: 0, glass: 1, folds: 0.75, sheen: 1 }, flow = 20, levels = new Array(9).fill(0.3), bass = 0.3;

  function press(name, value) {
    section.querySelectorAll('button[data-' + name + ']').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset[name] === value));
    });
  }
  section.addEventListener('click', function (e) {
    var button = e.target.closest('button');
    if (!button) { return; }
    if (button.dataset.look) {
      look = section.dataset.look = button.dataset.look;
      about.textContent = ABOUT[look];
      press('look', look);
    } else {
      ground = button.dataset.ground;
      press('ground', ground);
    }
    if (still) { step(0, 1); }
  });
  document.addEventListener('ripple:song', function (e) {
    goal = e.detail.colours;
    if (!colours) { colours = goal.slice(); }
    if (still) { step(0, 1); }
  });

  var gl = canvas.getContext('webgl', { antialias: false }), at = {};
  var SOURCE = [
    'precision highp float;',
    'uniform vec2 size, middle; uniform float unit, flow, time, bass, bars, glass, folds, sheen, level[9]; uniform vec3 c[5];',
    'vec3 wall(vec2 u) {',
    '  vec2 q = u * 1.15;',
    '  for (int i = 0; i < 4; i++) { float k = float(i); q += vec2(sin(q.y * 1.7 + flow * .23 + k * 1.9), cos(q.x * 1.5 - flow * .19 + k * 2.3)) * .56 * folds; }',
    '  float a = .5 + .5 * sin(q.x * 1.6 + flow * .1), b = .5 + .5 * sin(q.y * 1.9 + q.x * .6);',
    '  float d = .5 + .5 * sin((q.x - q.y) * 1.4 + 1.7), e = .5 + .5 * cos(q.y * 1.3 - q.x * 1.1 + flow * .13);',
    '  vec3 r = mix(c[0], c[2], smoothstep(.35, .95, a));',
    '  r = mix(r, c[1], smoothstep(.55, 1., b) * .85);',
    '  r = mix(r, c[3], smoothstep(.66, 1., d) * .8);',
    '  r = mix(r, c[4], smoothstep(.55, 1., e) * .75) * .86;',
    '  float s = sin(q.x * 5.2 + q.y * 3.1);',
    '  return r * (1. + sheen * (.2 * s * s * s - .03));',
    '}',
    'float join(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }',
    'float shape(vec2 p) {',
    '  float d = 9., e = 9.;',
    '  if (bars < .999) {',
    '    float a = atan(p.y, p.x);',
    '    d = (length(p) - .56 - .16 * bass - .05 * sin(3. * a + time * .8) - .045 * sin(5. * a - time * .6) * (.5 + bass) - .05 * sin(2. * a + time * .45)) * .9;',
    '    for (int i = 0; i < 3; i++) { float k = float(i) * 2.2 + 2.4 + time * .11; float r = .84 + .12 * sin(time * .5 + k * 3.) + .1 * bass; d = join(d, length(p - r * vec2(cos(k), sin(k))) - .1 - .03 * sin(k * 5.), .16); }',
    '  }',
    '  if (bars > .001) {',
    '    for (int i = 0; i < 9; i++) { vec2 q = abs(p - vec2((float(i) - 4.) * .235, 0.)); e = min(e, length(vec2(q.x, max(q.y - level[i] * 1.05, 0.))) - .082); }',
    '  }',
    '  return mix(d, e, bars) + (1. - glass) * .9;',
    '}',
    'void main() {',
    '  vec2 u = gl_FragCoord.xy / size.y, p = (gl_FragCoord.xy - middle) / unit;',
    '  vec3 col;',
    '  float d = shape(p), px = 1.5 / unit;',
    '  if (d > px) { col = wall(u) * (1. - .3 * glass * exp(-max(shape(p + vec2(0., .07)), 0.) * 9.)); }',
    '  else {',
    // A wide slope, so it fades to flat in the middle of a drop instead of ending in a point.
    '    vec2 h = vec2(mix(.05, .03, bars), 0.);',
    '    vec2 n = vec2(shape(p + h.xy) - shape(p - h.xy), shape(p + h.yx) - shape(p - h.yx)) / (2. * h.x);',
    '    float deep = clamp(-d / mix(.3, .08, bars), 0., 1.), edge = 1. - deep;',
    '    vec2 bend = -n * edge * edge * .75 - p * .16;',
    '    col = vec3(wall(u + bend * .92).r, wall(u + bend).g, wall(u + bend * 1.08).b);',
    '    float light = dot(n, normalize(vec2(-.55, .83)));',
    '    col = col * (1.04 - .1 * edge) + .02;',
    '    col += pow(edge, 5.) * (.1 + .6 * pow(max(light, 0.), 2.) + .32 * pow(max(-light, 0.), 3.));',
    '    col += .22 * smoothstep(.55, 1., light) * smoothstep(.2, .5, edge) * smoothstep(.85, .5, edge);',
    '    col = mix(col, wall(u) * .8, smoothstep(-px, px, d));',
    '  }',
    '  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9, 78.2))) * 43758.5) - .5) / 160.;',
    '  gl_FragColor = vec4(col, 1.);',
    '}'].join('\n');

  function setUp() {
    var program = gl.createProgram();
    [[gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'], [gl.FRAGMENT_SHADER, SOURCE]].forEach(function (s) {
      var shader = gl.createShader(s[0]);
      gl.shaderSource(shader, s[1]);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    ['size', 'middle', 'unit', 'flow', 'time', 'bass', 'bars', 'glass', 'folds', 'sheen', 'level', 'c'].forEach(function (name) {
      at[name] = gl.getUniformLocation(program, name);
    });
  }
  function measure() {
    var w = section.clientWidth, h = section.clientHeight, phone = w <= 820;
    var scale = Math.min(devicePixelRatio || 1, 1.5, 1800 / w);
    var text = section.querySelector('.looks-text'), room = phone ? text.offsetTop - 70 : h;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform2f(at.middle, canvas.width * (phone ? 0.5 : 0.265), canvas.height - (phone ? 70 + room / 2 : h / 2) * scale);
    gl.uniform1f(at.unit, Math.min(phone ? w * 0.42 : w * 0.2, room * 0.44) * scale);
    if (still) { step(0, 1); }
  }

  // One frame. `pull` is how far the picture moves towards its goals: 1 jumps there.
  function step(seconds, pull) {
    if (!gl || !colours) { return; }
    var g = GROUND[ground], beat = seconds * 1.7, kick = Math.exp(-3.2 * (beat % 1)), i;
    var want = { bars: look === 'bars' ? 1 : look === 'blob' ? 0 : now.bars, glass: look === 'cover' ? 0 : 1, folds: g[0], sheen: g[1] };
    Object.keys(want).forEach(function (k) { now[k] += (want[k] - now[k]) * Math.min(1, pull * (k === 'folds' ? 0.5 : 1.4)); });
    flow += g[2] / 30;
    bass += (kick * (Math.floor(beat) % 4 === 3 ? 0.6 : 1) - bass) * 0.35;
    for (i = 0; i < 9; i++) {
      var low = 1 - i / 8, hat = Math.exp(-5 * ((beat * 2 + 0.5) % 1));
      var level = 0.03 + 0.7 * low * low * bass + 0.34 * (1 - low) * hat + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(seconds * (1.7 + i * 0.37) + i * 2.4), 3);
      levels[i] += (level - levels[i]) * 0.3;
    }
    for (i = 0; i < 15; i++) { colours[i] += (goal[i] - colours[i]) * pull; }
    gl.uniform1f(at.flow, flow);
    gl.uniform1f(at.time, seconds);
    gl.uniform1f(at.bass, bass);
    gl.uniform1fv(at.level, levels);
    Object.keys(now).forEach(function (k) { gl.uniform1f(at[k], now[k]); });
    gl.uniform3fv(at.c, colours);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  if (!gl) { return; }
  setUp();
  measure();
  new ResizeObserver(measure).observe(section);
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
  canvas.addEventListener('webglcontextrestored', function () { setUp(); measure(); });

  if (!still) {
    var running = false, last = 0;
    var frame = function (t) {
      if (!running) { return; }
      if (t - last > 30) { last = t; step(t / 1000, 0.07); }
      requestAnimationFrame(frame);
    };
    new IntersectionObserver(function (entries) {
      var visible = entries[entries.length - 1].isIntersecting;
      if (visible && !running) { running = true; requestAnimationFrame(frame); }
      running = visible;
    }).observe(section);
  }
})();
