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
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  root.dataset.view = v;
  document.querySelectorAll('[data-nav]').forEach(a => {
    if (a.dataset.nav === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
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
  $('b-detail').dataset.soon = `Harrow Oak ${b.n} 상세`;
  $('count').textContent = `0${i + 1} / 03`;
  $('bar').style.transform = `translateX(${i * 100}%)`;
}
slider.addEventListener('scroll', () => show(Math.round(slider.scrollLeft / slider.clientWidth)), { passive: true });
slider.addEventListener('keydown', e => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d) slider.scrollBy({ left: d * slider.clientWidth, behavior: 'smooth' });
});

route();
