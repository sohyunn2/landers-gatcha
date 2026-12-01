// 선수별 '먼저 뽑은 TOP 3' 닉네임
// Firestore: firstFinders/{선수키}/slots/{1|2|3} = { nick, at, uid }
// uid = Firebase 익명 로그인 ID → 남긴 사람만 지울 수 있음
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getFirestore, doc, getDoc, setDoc, deleteDoc, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {
  getAuth, signInAnonymously, onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

const ready = firebaseConfig.projectId && firebaseConfig.projectId !== '여기에';
let db = null, auth = null;
if (ready) {
  try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
  } catch (e) { console.warn('[first-finder]', e); }
}

// 익명 로그인 (처음 한 번만, 이후 브라우저에 유지됨)
let uidPromise = null;
function myUid() {
  if (!auth) return Promise.resolve(null);
  if (!uidPromise) {
    uidPromise = new Promise((resolve) => {
      const stop = onAuthStateChanged(auth, (user) => {
        if (user) { stop(); resolve(user.uid); }
        else signInAnonymously(auth).catch((e) => { console.warn('[first-finder] auth', e); stop(); resolve(null); });
      });
    });
  }
  return uidPromise;
}

const SLOTS = ['1', '2', '3'];
const slotRef = (key, s) => doc(db, 'firstFinders', key, 'slots', s);

window.FirstFinder = {
  enabled: !!db,
  // [{ nick, mine } | null] × 3
  async list(key) {
    if (!db) return [null, null, null];
    const [snaps, uid] = await Promise.all([
      Promise.all(SLOTS.map(s => getDoc(slotRef(key, s)))),
      myUid(),
    ]);
    return snaps.map(s => (s.exists() ? { nick: s.data().nick, mine: !!uid && s.data().uid === uid } : null));
  },
  // 빈 자리 중 가장 앞 순위에 저장 → { ok, rank, list }
  async claim(key, nick) {
    if (!db) return { ok: false, rank: null, list: [null, null, null] };
    const uid = await myUid();
    if (!uid) return { ok: false, rank: null, list: await this.list(key) };
    let list = await this.list(key);
    for (let i = 0; i < SLOTS.length; i++) {
      if (list[i]) continue;
      try {
        await setDoc(slotRef(key, SLOTS[i]), { nick, at: serverTimestamp(), uid });
        list[i] = { nick, mine: true };
        return { ok: true, rank: i + 1, list };
      } catch (e) {
        list = await this.list(key).catch(() => list); // 그 사이 누가 차지함 → 다음 자리
      }
    }
    return { ok: false, rank: null, list };
  },
  // 내가 남긴 닉네임 지우기
  async remove(key, rank) {
    if (!db) return false;
    try { await deleteDoc(slotRef(key, SLOTS[rank - 1])); return true; }
    catch (e) { console.warn('[first-finder] remove', e); return false; }
  },
};
