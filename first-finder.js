// 선수별 '먼저 뽑은 TOP 3' 닉네임 — Firestore: firstFinders/{선수키}/slots/{1|2|3} = { nick, at }
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getFirestore, doc, getDoc, setDoc, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const ready = firebaseConfig.projectId && firebaseConfig.projectId !== '여기에';
let db = null;
if (ready) {
  try { db = getFirestore(initializeApp(firebaseConfig)); } catch (e) { console.warn('[first-finder]', e); }
}
const SLOTS = ['1', '2', '3'];
const slotRef = (key, s) => doc(db, 'firstFinders', key, 'slots', s);

window.FirstFinder = {
  enabled: !!db,
  // [1등, 2등, 3등] 닉네임 배열 (빈 자리는 null)
  async list(key) {
    if (!db) return [null, null, null];
    const snaps = await Promise.all(SLOTS.map(s => getDoc(slotRef(key, s))));
    return snaps.map(s => (s.exists() ? s.data().nick : null));
  },
  // 빈 자리 중 가장 앞 순위에 저장 → { ok, rank, list }
  async claim(key, nick) {
    if (!db) return { ok: false, rank: null, list: [null, null, null] };
    let list = await this.list(key);
    for (let i = 0; i < SLOTS.length; i++) {
      if (list[i]) continue;
      try {
        await setDoc(slotRef(key, SLOTS[i]), { nick, at: serverTimestamp() });
        list[i] = nick;
        return { ok: true, rank: i + 1, list };
      } catch (e) {
        // 그 사이 누가 먼저 차지함 → 다시 확인하고 다음 자리 시도
        list = await this.list(key).catch(() => list);
      }
    }
    return { ok: false, rank: null, list };
  },
};
