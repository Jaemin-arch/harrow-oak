// HARROW OAK 로딩 — 화면을 채운 위스키가 출렁이며 아래로 빠지고, 그 자리에 표지가 드러난다.
// WebGL 셰이더 하나로 액체(호박색 깊이·빛 무늬·기포·수면 반사·벽에 남는 막)를 그린다.
// 액체 속에는 실제 표지 사진을 굴절시켜 비춘다. 누르거나 키를 치면 빨리 빠진다.
(() => {
  const el = document.getElementById('loader');
  const root = document.documentElement;
  const finish = () => { el.remove(); root.classList.remove('is-loading'); };

  const t0 = performance.now();
  const pageReady = new Promise(r => document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true }));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // 연령 확인: 처음 방문 때만 묻고, '네'를 누르면 기억한다
  const gate = el.querySelector('.gate');
  const passed = new Promise(ok => {
    let seen = null;
    try { seen = localStorage.getItem('ho-age'); } catch (e) {}
    if (seen === 'ok') { gate.remove(); return ok(); }
    gate.hidden = false;
    gate.querySelector('.gate-yes').focus();
    gate.querySelector('.gate-yes').addEventListener('click', () => {
      try { localStorage.setItem('ho-age', 'ok'); } catch (e) {}
      el.classList.add('draining');
      gate.classList.add('out');
      setTimeout(() => { gate.remove(); ok(); }, 500);
    });
    gate.querySelector('.gate-no').addEventListener('click', () => {
      gate.querySelector('.gate-msg').textContent = '만 19세 미만은 이용할 수 없습니다.';
      gate.classList.add('denied');
    });
  });
  // 연령 확인 뒤, 사진·글꼴이 다 오면(최소 1.1초) 빠지기 시작, 6초가 넘으면 그냥 시작
  const go = Promise.all([passed, Promise.race([Promise.all([pageReady, document.fonts.ready, wait(1100)]), wait(6000)])]);
  let skip = false;
  const onSkip = () => { skip = true; };
  passed.then(() => { // 연령 확인 화면을 누르는 건 건너뛰기가 아니다
    el.addEventListener('pointerdown', onSkip);
    addEventListener('keydown', onSkip, { once: true });
  });

  // 시안 비교용: 주소 끝에 ?video 를 붙이면 AI 영상 로딩, 빼면 아래 셰이더 로딩
  if (new URLSearchParams(location.search).has('video')) {
    const v = document.createElement('video');
    v.className = 'ld-video';
    v.src = `video/${matchMedia('(max-width: 767px)').matches ? 'app' : 'web'}_drain.mp4`;
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    el.classList.add('vid'); el.prepend(v);
    let done = false;
    const end = () => { if (done) return; done = true; el.classList.add('fade'); setTimeout(finish, 600); };
    go.then(() => {
      el.classList.add('draining');
      v.play().catch(end);
      setTimeout(end, 9000); // 영상이 멈춰도 9초 뒤엔 넘어간다
    });
    v.addEventListener('ended', end);
    v.addEventListener('error', () => go.then(end));
    passed.then(() => el.addEventListener('pointerdown', end));
    return;
  }

  // '애니메이션 줄이기'를 켠 기기: 장면은 보여 주되 출렁임을 거의 없앤다
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? .25 : 1;
  const canvas = el.querySelector('canvas');
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
  if (!gl) { // WebGL이 없으면 색 판이 아래로 내려가는 것으로 대신
    go.then(() => { el.classList.add('slide'); setTimeout(finish, 1300); });
    return;
  }

  const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
  const FS = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uLevel, uAmp, uTilt, uHasImg;
uniform sampler2D uImg; uniform vec4 uRect; uniform vec2 uImgSize;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// 수면 높이(아래=0, 위=1). 세 겹 물결 + 좌우 기울기(출렁임)
float surf(float x, float asp){
  float t = uTime;
  float w = .010*sin(x*5. + t*1.9) + .006*sin(x*11. - t*2.7) + .003*sin(x*23. + t*4.3);
  return uLevel + uAmp*w + uTilt*(x/asp - .5);
}

// 물속 빛 무늬 (tileable water caustic 계열)
float caustic(vec2 p, float time){
  vec2 i = p; float c = 1.; float inten = .005;
  for (int n = 0; n < 4; n++) {
    float t = time * (1. - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.; c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.);
}

// 화면 좌표(px, 왼쪽 위 기준)의 표지 사진 밝기(rgb)와 가장자리 감쇠(a)
vec4 photo(vec2 f){
  vec2 q = (f - uRect.xy) / uRect.zw;
  vec2 e = min(q, 1. - q);
  float w = smoothstep(0., .08, e.x) * smoothstep(0., .08, e.y);
  float ra = uRect.z / uRect.w, ia = uImgSize.x / uImgSize.y;
  vec2 s = ra > ia ? vec2(1., ia / ra) : vec2(ra / ia, 1.);
  return vec4(texture2D(uImg, clamp((q - .5) * s + .5, 0., 1.)).rgb, w);
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 f = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float asp = uRes.x / uRes.y, x = uv.x * asp, px = 1. / uRes.y;
  float d = uv.y - surf(x, asp);            // 수면 위 +, 아래 -
  vec3 col; float a;

  if (d < 2.*px) {
    float depth = clamp(-d, 0., 1.5);
    col = mix(vec3(.90, .60, .23), vec3(.62, .30, .08), smoothstep(0., .2, depth));
    col = mix(col, vec3(.22, .08, .03), smoothstep(.15, 1.1, depth));

    if (uHasImg > .5) {                      // 액체 너머로 휘어 보이는 표지
      vec2 off = vec2(sin(uv.y*38. + uTime*2.2) + sin(uv.y*17. - uTime*1.3), cos(uv.x*31. + uTime*1.7)) * .006 * uRes.y;
      vec4 im = photo(f + off);
      float lum = dot(im.rgb, vec3(.3, .59, .11));   // 밝기만 써서 호박색 유지
      col = mix(col, col * (.35 + lum * 1.9), .5 * im.a);
    }

    vec2 cp = mod(vec2(x, uv.y + uTime*.03) * 2.4 * 6.28318, 6.28318) - 250.;
    col += vec3(1., .82, .52) * caustic(cp, uTime*.45 + 23.) * .32 * (1. - smoothstep(0., .9, depth));

    float bub = 0.;                         // 올라오는 기포 세 겹
    for (int L = 0; L < 3; L++) {
      float fl = float(L), k = 16. + fl*11.;
      vec2 g = vec2(x, uv.y) * k; g.y -= uTime * (1.1 + fl*.6);
      vec2 id = floor(g), q = fract(g) - .5;
      float h = hash(id + fl*17.);
      if (h > .86) {
        q.x += .22 * sin(uTime*3. + h*40.);
        float r = .07 + .11*fract(h*13.), dd = length(q);
        float rim = smoothstep(r, r - .035, dd) - smoothstep(r - .05, r - .10, dd);
        float spec = smoothstep(.05, 0., length(q - vec2(-.35, .35)*r));
        bub += (rim*.55 + spec*.9) * (.75 - fl*.18);
      }
    }
    col += vec3(1., .88, .64) * bub * .55 * smoothstep(-.004, -.02, d);

    col = mix(col, vec3(1., .86, .58), exp(d * uRes.y / 5.) * .6);   // 수면 반사선
    a = smoothstep(1.5*px, -1.5*px, d);
  } else {
    // 수면 위: 유리벽에 남는 얇은 막 (두께가 고르지 않게 흔들림)
    float n = .6 + .25*sin(x*37. + uTime*.7) + .15*sin(x*91. - uTime*1.3);
    a = .22 * exp(-d * uRes.y / (14. + 16.*n)) * n;
    col = vec3(.82, .50, .17);
  }
  gl_FragColor = vec4(col * a, a);
}`;

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) {
    console.warn('loader shader:', e);
    go.then(() => { el.classList.add('slide'); setTimeout(finish, 1300); });
    return;
  }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(prog, n);
  const u = { res: U('uRes'), time: U('uTime'), level: U('uLevel'), amp: U('uAmp'), tilt: U('uTilt'),
              has: U('uHasImg'), rect: U('uRect'), size: U('uImgSize') };
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // 지금 화면(웹/앱)의 표지 사진을 액체 속 굴절용으로 쓴다
  const appMode = matchMedia('(max-width: 767px)').matches;
  const img = root.dataset.view === 'home' ? document.querySelector(`#${appMode ? 'app' : 'web'} .v-home .photo`) : null;
  let hasImg = 0;
  const upload = () => {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    hasImg = 1;
  };
  if (img) img.complete && img.naturalWidth ? upload() : img.addEventListener('load', upload, { once: true });

  let dpr = 1;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  addEventListener('resize', resize); resize();

  const ease = p => p < .5 ? 4*p*p*p : 1 - Math.pow(-2*p + 2, 3) / 2;
  const FULL = 1.12, EMPTY = -0.16;
  const hold = parseFloat(new URLSearchParams(location.search).get('hold')); // 점검용: ?hold=0.5 → 그 높이에 멈춤
  let drainAt = null, dur = 2600;
  go.then(() => { if (drainAt === null) drainAt = performance.now(); });

  function frame(now) {
    if (skip && drainAt === null) drainAt = now;
    if (skip && dur > 900) { // 빠지는 중에 누르면 남은 양을 짧게 마무리
      const p = drainAt === now ? 0 : Math.min((now - drainAt) / dur, 1);
      dur = 900; drainAt = now - p * dur;
    }
    const t = (now - t0) / 1000;
    let p = drainAt === null ? 0 : Math.min((now - drainAt) / dur, 1);
    if (!isNaN(hold)) p = hold;
    if (p > 0) el.classList.add('draining');
    const slosh = Math.sin(Math.PI * Math.min(p * 1.15, 1));
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform1f(u.time, t);
    gl.uniform1f(u.level, FULL + (EMPTY - FULL) * ease(p));
    gl.uniform1f(u.amp, (1 + 2.4 * slosh) * (innerHeight > innerWidth ? .8 : 1) * calm);
    gl.uniform1f(u.tilt, .028 * Math.sin(t * 1.7) * slosh * calm);
    gl.uniform1f(u.has, hasImg);
    if (img) {
      const r = img.getBoundingClientRect();
      gl.uniform4f(u.rect, r.left * dpr, r.top * dpr, r.width * dpr, r.height * dpr);
      gl.uniform2f(u.size, img.naturalWidth || 1, img.naturalHeight || 1);
    }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    el.classList.add('gl');
    if (p >= 1 && isNaN(hold)) { removeEventListener('resize', resize); finish(); return; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
