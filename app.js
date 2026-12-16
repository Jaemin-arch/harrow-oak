// HARROW OAK — 화면 전환(#home / #whisky / #story), 화면 맞춤, 앱 컬렉션 넘기기, 준비 중 안내
const VIEWS = ['home', 'whisky', 'story'];
const isApp = matchMedia('(max-width: 767px)');
const root = document.documentElement;

// 앱 헤더(로고·메뉴)를 세 화면에 복사
const headTpl = document.getElementById('a-head');
document.querySelectorAll('.a-head').forEach(h => h.replaceWith(headTpl.content.cloneNode(true)));

// 대지 크기(웹 1920 / 앱 360)를 화면 폭에 맞춰 통째로 확대·축소
function fit() {
  const app = isApp.matches;
  const z = root.clientWidth / (app ? 360 : 1920);
  document.getElementById(app ? 'app' : 'web').style.zoom = z;
  root.style.setProperty('--z', z);
}
addEventListener('resize', fit);
isApp.addEventListener('change', fit);
fit();

// 주소 끝(#whisky 등)에 따라 화면 하나만 보여 주고 메뉴에 현재 위치 표시
function route() {
  const h = location.hash.slice(1), d = h.match(/^detail-(12|18|25)$/);
  const v = d ? 'detail' : VIEWS.includes(h) ? h : 'home';
  root.dataset.view = v;
  if (d) detail(d[1]);
  const nav = d ? 'whisky' : v; // 상세는 컬렉션 안의 화면
  document.querySelectorAll('[data-nav]').forEach(a => {
    if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  scrollTo(0, 0);
  if (v === 'whisky') { slider.scrollLeft = 0; show(0); }
}
addEventListener('hashchange', route);

// 아직 만들지 않은 페이지: 누르면 "준비 중" 안내
const toast = document.getElementById('toast');
let timer;
document.addEventListener('click', e => {
  const el = e.target.closest('[data-soon]');
  if (!el) return;
  toast.textContent = `${el.dataset.soon} 페이지는 준비 중입니다`;
  toast.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => toast.classList.remove('on'), 2000);
});

// 앱 컬렉션: 좌우로 밀면 보틀 정보·진행 막대·번호가 바뀐다
const BOTTLES = [
  { n: '18', cask: 'SHERRY OAK · 46%', dot: 'var(--sherry)', price: '₩ 248,000' },
  { n: '12', cask: 'BOURBON CASK · 43%', dot: 'var(--caramel)', price: '₩ 98,000' },
  { n: '25', cask: 'PEATED OLD OAK · 48%', dot: 'var(--oak)', ring: true, price: '₩ 690,000' },
];
const slider = document.getElementById('slider');
const $ = id => document.getElementById(id);
let current = -1;
function show(i) {
  if (i === current) return;
  current = i;
  const b = BOTTLES[i];
  $('b-n').textContent = b.n;
  $('b-name').textContent = `Harrow Oak ${b.n}`;
  $('b-cask').textContent = b.cask;
  $('b-price').textContent = b.price;
  $('b-dot').style.background = b.dot;
  $('b-dot').style.boxShadow = b.ring ? 'inset 0 0 0 1px var(--smoke)' : 'none';
  $('b-detail').href = `#detail-${b.n}`;
  $('a-col').dataset.tint = b.n;
  $('count').textContent = `0${i + 1} / 03`;
  $('bar').style.transform = `translateX(${i * 100}%)`;
}
slider.addEventListener('scroll', () => show(Math.round(slider.scrollLeft / slider.clientWidth)), { passive: true });
slider.addEventListener('keydown', e => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d) slider.scrollBy({ left: d * slider.clientWidth, behavior: 'smooth' });
});

// 보틀 상세: 한 화면 틀에 누른 보틀의 내용을 채운다 (웹·앱 공통, data-d 이름으로 연결)
const DETAIL = {
  18: { tag: '셰리 오크 · 대표 제품', cask: 'SHERRY OAK · 46%', spec: 'SHERRY OAK CASK · 46% ABV · 700ML', dot: 'var(--sherry)',
        desc: '2007년에 증류해 셰리 오크통 한 통에서 18년을 보냈습니다.<br>첫 향은 말린 무화과와 토피, 입에서는 다크 체리와<br>오크의 매운맛이 나고 삼킨 뒤에 스모크가 오래 남습니다.',
        short: '셰리 오크통에서 18년. 말린 무화과로 시작해<br>스모크로 길게 끝납니다.',
        nose: 'Dried fig, toffee', palate: 'Dark cherry, oak spice', finish: 'Long, soft smoke', price: '₩ 248,000' },
  12: { tag: '버번 캐스크 · 입문', cask: 'BOURBON CASK · 43%', spec: 'BOURBON CASK · 43% ABV · 700ML', dot: 'var(--caramel)',
        desc: '미국 버번 오크통에서 12년을 숙성했습니다.<br>바닐라와 꿀 향이 먼저 나고, 입에서는 구운 사과와<br>보리의 고소함이 가볍게 이어집니다.',
        short: '버번 오크통에서 12년. 바닐라와 꿀 향에<br>구운 사과가 가볍게 이어집니다.',
        nose: 'Vanilla, honey', palate: 'Baked apple, malt', finish: 'Short, clean oak', price: '₩ 98,000' },
  25: { tag: '피티드 올드 오크 · 한정', cask: 'PEATED OLD OAK · 48%', spec: 'PEATED OLD OAK · 48% ABV · 700ML', dot: 'var(--oak)', ring: true,
        desc: '피트로 그을린 보리를 오래된 오크통에서 25년 재웠습니다.<br>모닥불 연기와 가죽 향 사이로 말린 오렌지가 비치고,<br>세 병 가운데 여운이 가장 길게 남습니다.',
        short: '피트 보리를 오크통에서 25년. 모닥불 연기와<br>말린 오렌지, 가장 긴 여운.',
        nose: 'Peat smoke, leather', palate: 'Dried orange, tar', finish: 'Very long, ember', price: '₩ 690,000' },
};
const AGES = ['12', '18', '25'];
function detail(n) {
  const b = { ...DETAIL[n], n, name: `Harrow Oak ${n}`, count: `${n} / DETAIL` };
  document.querySelectorAll('[data-d]').forEach(el => { el.innerHTML = b[el.dataset.d]; });
  document.querySelectorAll('[data-d-src]').forEach(el => {
    el.src = `img/col-${n}${el.dataset.dSrc === 'sq' ? '-sq' : ''}.jpg`;
    el.alt = `Harrow Oak ${n} 보틀`;
  });
  document.querySelectorAll('[data-d-dot]').forEach(el => {
    el.style.background = b.dot;
    el.style.boxShadow = b.ring ? 'inset 0 0 0 1px var(--smoke)' : 'none';
  });
  const others = AGES.filter(a => a !== n);
  document.querySelectorAll('[data-other]').forEach(a => {
    const o = others[a.dataset.other], ob = DETAIL[o];
    a.href = `#detail-${o}`;
    a.setAttribute('aria-label', `Harrow Oak ${o} 상세 보기`);
    a.querySelector('img').src = `img/col-${o}-sq.jpg`;
    a.querySelector('b').textContent = o;
    a.querySelector('span').textContent = `Harrow Oak ${o}`;
    a.querySelector('small').textContent = ob.cask;
  });
  document.querySelectorAll('.scale i').forEach(i => i.classList.toggle('on', i.dataset.age === n));
  const next = AGES[(AGES.indexOf(n) + 1) % 3];
  document.querySelectorAll('[data-d-next]').forEach(a => { a.href = `#detail-${next}`; a.textContent = `NEXT · ${next} →`; });
}

// 웹 컬렉션: 마우스가 올라간 보틀 칸(디자인 좌표 x)의 캐스크 색으로 배경을 물들인다
const wCol = $('w-col');
wCol.addEventListener('mousemove', e => {
  const z = parseFloat(root.style.getPropertyValue('--z')) || 1;
  const x = e.clientX / z, y = (e.clientY - wCol.getBoundingClientRect().top) / z;
  const t = y < 330 || y > 1015 ? '' : x < 944 ? '18' : x < 1392 ? '12' : '25';
  if (wCol.dataset.tint !== t) wCol.dataset.tint = t;
});
wCol.addEventListener('mouseleave', () => { wCol.dataset.tint = ''; });

route();
