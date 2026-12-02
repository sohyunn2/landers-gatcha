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
function toList(data, uid) {
  const r = (data && data.r) || {};
  return Object.keys(r)
    .map(k => ({ rank: Number(k), nick: r[k].nick, mine: !!uid && r[k].uid === uid }))
    .sort((a, b) => a.rank - b.rank);
}
const firstEmpty = (r) => { for (let i = 1; i <= MAX_RANK; i++) if (!r[i]) return i; return null; };

window.FirstFinder = {
  enabled: !!db,
  MAX_RANK,
  async list(key) {
    if (!db) return { list: [], next: null };
    const [snap, uid] = await Promise.all([getDoc(refOf(key)), myUid()]);
    const data = snap.exists() ? snap.data() : null;
    return { list: toList(data, uid), next: firstEmpty((data && data.r) || {}) };
  },
  async claim(key, nick) {
    if (!db) return { ok: false, reason: 'off', list: [], next: null };
    const uid = await myUid();
    if (!uid) return { ok: false, reason: 'auth', ...(await this.list(key)) };
    try {
      const rank = await runTransaction(db, async (tx) => {
        const snap = await tx.get(refOf(key));
        const r = (snap.exists() && snap.data().r) || {};
        if (Object.values(r).some(e => e.uid === uid)) throw new Error('already');
        const s = firstEmpty(r);
        if (!s) throw new Error('full');
        const entry = { nick, uid, at: serverTimestamp() };
        if (snap.exists()) tx.update(refOf(key), { [`r.${s}`]: entry, s: String(s) });
        else tx.set(refOf(key), { r: { [s]: entry }, s: String(s) });
        return s;
      });
      return { ok: true, rank, ...(await this.list(key)) };
    } catch (e) {
      const reason = e.message === 'already' || e.message === 'full' ? e.message : 'error';
      if (reason === 'error') console.warn('[ranking] claim', e);
      return { ok: false, reason, ...(await this.list(key).catch(() => ({ list: [], next: null }))) };
    }
  },
  async remove(key, rank) {
    if (!db) return false;
    try {
      await runTransaction(db, async (tx) => {
        tx.update(refOf(key), { [`r.${rank}`]: deleteField(), s: String(rank) });
      });
      return true;
    } catch (e) { console.warn('[ranking] remove', e); return false; }
  },
};
