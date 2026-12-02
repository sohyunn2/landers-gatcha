/* 뽑기 로직 — 선수 명단은 players.js */
const keyOf = (p) => p.id || p.name;

const RARITY = {
  N:  { label: '',       weight: 95.5, color: null     },
  SR: { label: '초레어', weight: 3.5, color: '#FFB81C' },
  L:  { label: '레전드', weight: 1,  color: 'legend' },
};
const NORMAL_COLORS = ['#CE0E2D', '#EDEDED', '#ff8fa3', '#9ec9ff']; // 일반 캡슐은 랜덤 색 (금색은 초레어 전용)
// 최애 픽업 확률 (등급별)
const PICKUP_RATE = { N: 0.05, SR: 0.03, L: 0.01 };


/* ---------- 저장 (도감) ---------- */
const store = {
  get() { try { return JSON.parse(localStorage.getItem('landers-gacha') || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem('landers-gacha', JSON.stringify(v)); } catch {} },
};
let save = store.get();
save.dex = save.dex || {};
save.pulls = save.pulls || 0;

/* ---------- 요소 ---------- */
const $ = (id) => document.getElementById(id);
const machine = $('machine'), globe = $('globe'), knob = $('knob'), out = $('out');
const hint = $('hint'), overlay = $('overlay'), bigCap = $('bigCap'), bigTop = $('bigTop');
const card = $('card'), cardFront = $('cardFront'), flash = $('flash');

let state = 'idle'; // idle → shaking → ready → reveal
let current = null;
let knobTurn = 0;

/* ---------- 캡슐 색 ---------- */
function topFill(r) {
  if (r === 'L') return 'conic-gradient(from 30deg, #ff5f6d, #ffc371, #fff3b0, #ffb81c, #ce0e2d, #ff5f6d)';
  const c = r === 'N' ? NORMAL_COLORS[Math.floor(Math.random() * NORMAL_COLORS.length)] : RARITY[r].color;
  return `linear-gradient(${c}, ${c})`;
}
function capsuleBg(r) {
  return `radial-gradient(circle at 32% 28%, rgba(255,255,255,.75) 0 12%, transparent 13%),
          linear-gradient(180deg, transparent 50%, #fffaf7 50%), ${topFill(r)}`;
}

/* ---------- 통 안 캡슐 배치 ---------- */
function fillGlobe() {
  globe.innerHTML = '';
  const size = 17; // %
  const pool = ['N','N','N','N','N','N','N','N','SR','L'];
  for (let row = 0; row < 5; row++) {
    const y = 80 - row * 14;
    for (let col = 0; col < 6; col++) {
      const x = 4 + col * 15.5 + (row % 2 ? 7 : 0) + (Math.random() * 3 - 1.5);
      const cx = x + size / 2 - 50, cy = y + size / 2 - 50;
      if (Math.hypot(cx, cy) > 40) continue; // 원 밖이면 패스
      const b = document.createElement('div');
      b.className = 'ball';
      const r = pool[Math.floor(Math.random() * pool.length)];
      b.style.cssText = `left:${x}%;top:${y + Math.random() * 2}%;background:${capsuleBg(r)};
        --dx:${(Math.random() * 14 - 7).toFixed(1)}px;--dy:${(-6 - Math.random() * 14).toFixed(1)}px;
        --rot:${(Math.random() * 60 - 30).toFixed(0)}deg;animation-delay:${(Math.random() * .25).toFixed(2)}s;
        transform:rotate(${Math.floor(Math.random() * 360)}deg)`;
      globe.appendChild(b);
    }
  }
}

/* ---------- 뽑기 로직 ---------- */
function draw() {
  const pick = $('pickSel').value;
  const pp = pick && PLAYERS.find(p => keyOf(p) === pick);
  if (pp && Math.random() < PICKUP_RATE[pp.rarity]) return pp;
  const total = Object.values(RARITY).reduce((s, r) => s + r.weight, 0);
  let roll = Math.random() * total, rarity = 'N';
  for (const [k, r] of Object.entries(RARITY)) { if ((roll -= r.weight) < 0) { rarity = k; break; } }
  const list = PLAYERS.filter(p => p.rarity === rarity);
  const from = list.length ? list : PLAYERS;
  return from[Math.floor(Math.random() * from.length)];
}

function setHint(t) {
  hint.textContent = t;
  hint.classList.remove('pop'); void hint.offsetWidth; hint.classList.add('pop');
}

/* ---------- 하루 3번 제한 ---------- */
const DAILY_LIMIT = 3;

// 관리자 모드: 주소 뒤에 ?admin=sh2landers 붙여서 한 번 들어오면 이 브라우저는 무제한
// 끄려면 ?admin=off
const ADMIN_CODE = 'sh2landers';
(() => {
  const q = new URLSearchParams(location.search).get('admin');
  try {
    if (q === ADMIN_CODE) localStorage.setItem('landers-admin', '1');
    if (q === 'off') localStorage.removeItem('landers-admin');
  } catch {}
})();
const isAdmin = () => { try { return localStorage.getItem('landers-admin') === '1'; } catch { return false; } };
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
function leftToday() {
  if (isAdmin()) return Infinity;
  if (save.day !== today()) { save.day = today(); save.used = 0; store.set(save); }
  return DAILY_LIMIT - (save.used || 0);
}
function untilMidnight() {
  const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0);
  const s = Math.floor((m - n) / 1000);
  return `${Math.floor(s / 3600)}시간 ${Math.floor((s % 3600) / 60)}분`;
}
function updateLeft() {
  const left = leftToday();
  if (left === Infinity) { $('leftCount').textContent = '∞ 관리자'; if ($('again')) { $('again').disabled = false; $('again').textContent = '한 번 더!'; } return; }
  $('leftCount').textContent = '⚾'.repeat(left) + '·'.repeat(DAILY_LIMIT - left);
  const again = $('again');
  if (again) {
    again.disabled = left <= 0;
    again.textContent = left > 0 ? `한 번 더! (${left})` : '오늘은 끝!';
  }
}

function pull() {
  if (state === 'shaking' || state === 'reveal') return;
  if (state === 'ready') { setHint('먼저 나온 캡슐부터 열어주세요!'); return; }
  if (leftToday() <= 0) { setHint(`오늘 뽑기 끝! ${untilMidnight()} 뒤에 다시 와요`); return; }
  save.used = (save.used || 0) + 1; store.set(save); updateLeft();
  state = 'shaking';
  current = draw();
  knobTurn += 360;
  knob.style.transform = `rotate(${knobTurn}deg)`;
  machine.classList.remove('shake'); void machine.offsetWidth; machine.classList.add('shake');
  setHint('...');
  if (navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 120]);

  setTimeout(() => {
    machine.classList.remove('shake');
    out.style.background = capsuleBg(current.rarity);
    out.classList.add('show');
    state = 'ready';
    setHint(current.rarity === 'L' ? '...뭔가 반짝이는데?! 캡슐을 눌러봐요'
      : current.rarity === 'SR' ? '금색 캡슐?! 캡슐을 눌러봐요' : '캡슐을 눌러서 열어보세요!');
  }, 1300);
}

function reveal() {
  if (state !== 'ready') return;
  state = 'reveal';
  out.classList.remove('show');
  const p = current, r = RARITY[p.rarity];

  // 도감 저장
  const k = keyOf(p);
  save.pulls += 1;
  save.dex[k] = (save.dex[k] || 0) + 1;
  store.set(save);
  updateStats();

  // 집계 (어떤 선수가 많이 나왔는지 GoatCounter 이벤트로)
  try { window.goatcounter && window.goatcounter.count({ path: 'pull/' + k, title: r.label || '일반', event: true }); } catch {}

  // 카드 앞면 내용
  const rc = p.rarity === 'N' ? '#CE0E2D' : '#FFB81C';
  card.className = 'card r-' + p.rarity;
  card.style.setProperty('--rc', rc);
  cardFront.innerHTML = `
    ${p.rarity !== 'N' ? `<span class="rbadge">${r.label}</span>` : ''}
    <div class="uni">
      <div class="no">${p.no ?? p.pos[0]}</div>
      <div class="posmark">LANDERS</div>
    </div>
    <div class="pname">${p.name}</div>
    <div class="ppos">${p.pos}${p.dev ? ' · 육성' : ''}${p.no != null ? ' · No.' + p.no : ''}</div>`;

  // 연출 시작
  bigTop.style.background = capsuleBg(p.rarity);
  overlay.className = 'overlay show' + (p.rarity === 'L' ? ' legend' : '');
  bigCap.className = 'big-cap';
  bigCap.style.display = '';
  void bigCap.offsetWidth;
  bigCap.classList.add('wobble');

  setTimeout(() => {
    bigCap.classList.add('open');
    if (p.rarity !== 'N') {
      flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    }
    overlay.classList.add('opened');
    if (p.rarity === 'L') confetti(110);
    else if (p.rarity === 'SR') confetti(40);
  }, 900);
  setTimeout(() => { bigCap.style.display = 'none'; overlay.classList.add('done'); }, 1900);

  // 첫 발견자 확인
  $('backFirst').textContent = '';
  setTimeout(() => checkFirst(p), 2000);
}

/* ---------- 먼저 뽑은 랭킹 1~50위 (Firebase) ---------- */
const BAD_WORDS = ['시발', '씨발', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '좆', 'ㅈㄴ', '존나', '개새', '새끼', '미친', '니애미', '느금', '섹스', 'fuck', 'shit', 'sex'];
const isBad = (s) => { const t = s.replace(/\s/g, '').toLowerCase(); return BAD_WORDS.some(w => t.includes(w)); };
const MEDALS = ['🥇', '🥈', '🥉'];
const rankLabel = (n) => (n <= 3 ? MEDALS[n - 1] : `${n}위`);
let firstKey = null;

function showRanking({ list, next }) {
  const box = $('backFirst');
  box.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'first-label';
  head.textContent = `먼저 뽑은 랭킹 (${list.length}/${window.FirstFinder.MAX_RANK})`;
  const ul = document.createElement('div');
  ul.className = 'rank-list';
  ul.addEventListener('click', (e) => e.stopPropagation()); // 목록 누를 땐 카드 안 뒤집히게
  if (!list.length) {
    const empty = document.createElement('div'); empty.className = 'first-row empty';
    empty.textContent = '아직 아무도 없어요';
    ul.append(empty);
  }
  list.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'first-row' + (item.mine ? ' mine' : '') + (item.rank <= 3 ? ' top' : '');
    const rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = rankLabel(item.rank);
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = item.nick;
    row.append(rk, nm);
    if (item.mine) {
      const del = document.createElement('button');
      del.className = 'first-del'; del.textContent = '지우기';
      del.addEventListener('click', (e) => { e.stopPropagation(); removeNick(item.rank); });
      row.append(del);
    }
    ul.append(row);
  });
  box.append(head, ul);
  if (next && next <= list.length) {
    const gap = document.createElement('div'); gap.className = 'rank-gap'; gap.textContent = `${next}위 자리가 비어 있어요`;
    box.append(gap);
  }
}

async function removeNick(rank) {
  if (!confirm(`${rankLabel(rank)} 내 닉네임을 지울까요?\n지우면 그 자리는 다른 사람이 가져갈 수 있어요.`)) return;
  const ok = await window.FirstFinder.remove(firstKey, rank);
  if (ok) { showRanking(await window.FirstFinder.list(firstKey)); setHint('닉네임을 지웠어요'); }
  else setHint('지우지 못했어요. 잠시 후 다시 해주세요');
}

async function checkFirst(p) {
  const ff = window.FirstFinder;
  if (!ff || !ff.enabled) return;
  const key = keyOf(p);
  try {
    const data = await ff.list(key);
    if (current !== p || state !== 'reveal') return;
    firstKey = key;
    showRanking(data);
    if (!data.next || data.list.some(n => n.mine)) return; // 꽉 찼거나 이미 남김
    const n = data.next;
    $('nickTitle').textContent = n <= 3 ? `${MEDALS[n - 1]} ${n}등 발견!` : `🏅 ${n}위 발견!`;
    $('nickPlayer').textContent = p.name;
    $('nickRank').textContent = `${n}번째로`;
    $('nickInput').value = '';
    $('nickErr').textContent = '';
    $('nickModal').classList.add('show');
    setTimeout(() => $('nickInput').focus(), 100);
  } catch (e) { console.warn('[ranking]', e); }
}

async function saveNick() {
  const nick = $('nickInput').value.trim();
  if (!nick) { $('nickErr').textContent = '닉네임을 입력해 주세요'; return; }
  if (isBad(nick)) { $('nickErr').textContent = '다른 닉네임으로 해주세요'; return; }
  $('nickSave').disabled = true;
  const res = await window.FirstFinder.claim(firstKey, nick);
  $('nickSave').disabled = false;
  $('nickModal').classList.remove('show');
  if (res.list) showRanking(res);
  if (res.ok) setHint(`${rankLabel(res.rank)} ${res.rank}위로 이름이 남았어요!`);
  else if (res.reason === 'full') setHint('아쉽게 랭킹 50위가 방금 다 찼어요 🥲');
  else if (res.reason === 'already') setHint('이 선수엔 이미 이름을 남겼어요');
  else setHint('저장하지 못했어요. 잠시 후 다시 해주세요');
  card.classList.add('flipped');
}

$('nickSave').addEventListener('click', saveNick);
$('nickInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) saveNick(); });
$('nickSkip').addEventListener('click', () => { $('nickModal').classList.remove('show'); });
card.addEventListener('click', () => { if (overlay.classList.contains('done')) card.classList.toggle('flipped'); });

function closeOverlay() {
  overlay.className = 'overlay';
  card.classList.remove('flipped');
  $('nickModal').classList.remove('show');
  state = 'idle';
  setHint(leftToday() > 0 ? '손잡이나 통을 눌러보세요!' : `오늘 뽑기 끝! ${untilMidnight()} 뒤에 다시 와요`);
}

function confetti(n) {
  const colors = ['#CE0E2D', '#FFB81C', '#ffffff', '#ff8fa3', '#ffd86b'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('div');
    c.className = 'confetti';
    c.style.cssText = `left:${Math.random() * 100}vw;background:${colors[i % colors.length]};
      --x:${(Math.random() * 160 - 80).toFixed(0)}px;animation-duration:${(2 + Math.random() * 1.8).toFixed(2)}s;
      animation-delay:${(Math.random() * .4).toFixed(2)}s;border-radius:${Math.random() > .5 ? '50%' : '2px'}`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 4500);
  }
}

function updateStats() {
  const got = PLAYERS.filter(p => save.dex[keyOf(p)]).length;
  $('dexCount').textContent = `${got}/${PLAYERS.length}`;
}

/* ---------- 도감 (내가 뽑은 선수만) ---------- */
function renderDex() {
  const order = { L: 0, SR: 1, N: 2 };
  const noVal = (p) => (p.no == null ? Infinity : parseInt(p.no, 10));
  const mine = PLAYERS.filter(p => save.dex[keyOf(p)])
    .sort((a, b) => order[a.rarity] - order[b.rarity] || noVal(a) - noVal(b));
  $('dexTitleCount').textContent = `${mine.length}/${PLAYERS.length}`;
  const grid = $('dexGrid');
  grid.innerHTML = '';
  if (!mine.length) { grid.innerHTML = '<p class="dex-empty">아직 뽑은 선수가 없어요</p>'; return; }
  mine.forEach(p => {
    const el = document.createElement('div');
    el.className = 'dex-item r-' + p.rarity;
    el.innerHTML = `<div class="dn"></div><div class="nm"></div><div class="cnt"></div>`;
    el.querySelector('.dn').textContent = p.no ?? p.pos[0];
    el.querySelector('.nm').textContent = p.name;
    el.querySelector('.cnt').textContent = (RARITY[p.rarity].label ? RARITY[p.rarity].label + ' · ' : '') + save.dex[keyOf(p)] + '장';
    grid.append(el);
  });
}
const openDex = () => { renderDex(); $('dex').classList.add('show'); };
const closeDex = () => $('dex').classList.remove('show');

/* ---------- 이벤트 ---------- */
globe.addEventListener('click', pull);
knob.addEventListener('click', pull);
out.addEventListener('click', (e) => { e.stopPropagation(); reveal(); });
$('again').addEventListener('click', () => { if (leftToday() <= 0) return; closeOverlay(); setTimeout(pull, 150); });
$('closeBtn').addEventListener('click', closeOverlay);
$('openDex').addEventListener('click', openDex);
$('closeDex').addEventListener('click', closeDex);
$('dex').addEventListener('click', (e) => { if (e.target.id === 'dex') closeDex(); });

// 최애 픽업 목록
const sel = $('pickSel');
const noVal = (p) => (p.no == null ? Infinity : parseInt(p.no, 10));
[...PLAYERS]
  .sort((a, b) => noVal(a) - noVal(b) || a.name.localeCompare(b.name, 'ko'))
  .forEach(p => sel.insertAdjacentHTML('beforeend',
    `<option value="${keyOf(p)}">${p.no != null ? p.no + ' ' : ''}${keyOf(p)}</option>`));
try { sel.value = localStorage.getItem('landers-gacha-pick') || ''; } catch {}
sel.addEventListener('change', () => {
  try { localStorage.setItem('landers-gacha-pick', sel.value); } catch {}
  if (sel.value) setHint(`💘 ${sel.value} 확률 UP!`);
});

fillGlobe();
updateLeft();
if (leftToday() <= 0) setHint(`오늘 뽑기 끝! ${untilMidnight()} 뒤에 다시 와요`);
updateStats();
