// 선수별 '먼저 뽑은 랭킹 1~50위' 닉네임
// Firestore: rankings/{선수키} = { r: { "1": {nick, uid, at}, "2": {...}, ... }, s: 마지막으로 바뀐 순위 }
// 선수 1명당 문서 1개 → 카드 볼 때 읽기 1번
// uid = Firebase 익명 로그인 ID → 남긴 사람만 지울 수 있음
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getFirestore, doc, getDoc, runTransaction, serverTimestamp, deleteField,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {
  getAuth, signInAnonymously, onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

const MAX_RANK = 50;

const ready = firebaseConfig.projectId && firebaseConfig.projectId !== '여기에';
let db = null, auth = null;
if (ready) {
  try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
  } catch (e) { console.warn('[ranking]', e); }
}

let uidPromise = null;
function myUid() {
  if (!auth) return Promise.resolve(null);
  if (!uidPromise) {
    uidPromise = new Promise((resolve) => {
      const stop = onAuthStateChanged(auth, (user) => {
        if (user) { stop(); resolve(user.uid); }
        else signInAnonymously(auth).catch((e) => { console.warn('[ranking] auth', e); stop(); resolve(null); });
      });
    });
  }
  return uidPromise;
}

const refOf = (key) => doc(db, 'rankings', key);

// 문서 → 남긴 시간순 [{ rank, key, nick, mine }]  (지우면 아래 순위가 자동으로 당겨짐)
function toList(data, uid) {
  const r = (data && data.r) || {};
  return Object.entries(r)
    .map(([key, e]) => ({ key, nick: e.nick, uid: e.uid, t: e.at && e.at.toMillis ? e.at.toMillis() : 0 }))
    .sort((a, b) => a.t - b.t || a.key.localeCompare(b.key))
    .map((e, i) => ({ rank: i + 1, key: e.key, nick: e.nick, mine: !!uid && e.uid === uid }));
}
const nextRank = (list) => (list.length < MAX_RANK ? list.length + 1 : null);

window.FirstFinder = {
  enabled: !!db,
  MAX_RANK,
  // { list, next }  next = 지금 남기면 받을 순위 (꽉 찼으면 null)
  async list(key) {
    if (!db) return { list: [], next: null };
    const [snap, uid] = await Promise.all([getDoc(refOf(key)), myUid()]);
    const list = toList(snap.exists() ? snap.data() : null, uid);
    return { list, next: nextRank(list) };
  },
  // 맨 뒤 순위로 저장 → { ok, rank, list, next, reason }
  async claim(key, nick) {
    if (!db) return { ok: false, reason: 'off', list: [], next: null };
    const uid = await myUid();
    if (!uid) return { ok: false, reason: 'auth', ...(await this.list(key)) };
    try {
      const rank = await runTransaction(db, async (tx) => {
        const snap = await tx.get(refOf(key));
        const r = (snap.exists() && snap.data().r) || {};
        const entries = Object.values(r);
        if (entries.some(e => e.uid === uid)) throw new Error('already');
        if (entries.length >= MAX_RANK) throw new Error('full');
        const entry = { nick, uid, at: serverTimestamp() };
        if (snap.exists()) tx.update(refOf(key), { [`r.${uid}`]: entry });
        else tx.set(refOf(key), { r: { [uid]: entry }, s: '' });
        return entries.length + 1;
      });
      return { ok: true, rank, ...(await this.list(key)) };
    } catch (e) {
      const reason = e.message === 'already' || e.message === 'full' ? e.message : 'error';
      if (reason === 'error') console.warn('[ranking] claim', e);
      return { ok: false, reason, ...(await this.list(key).catch(() => ({ list: [], next: null }))) };
    }
  },
  // 내 닉네임 지우기 (entryKey = 목록의 key)
  async remove(key, entryKey) {
    if (!db) return false;
    try {
      await runTransaction(db, async (tx) => {
        tx.update(refOf(key), { [`r.${entryKey}`]: deleteField(), s: entryKey });
      });
      return true;
    } catch (e) { console.warn('[ranking] remove', e); return false; }
  },
};
