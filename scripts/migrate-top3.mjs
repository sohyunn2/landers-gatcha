// 한 번만 실행: 예전 TOP3(firstFinders/{선수}/slots/{1~3}) → 새 랭킹(rankings/{선수}.r)으로 복사
// 예전 데이터는 지우지 않음. 새 랭킹에 이미 같은 순위가 있으면 건드리지 않음.
//
// 사용법:  node scripts/migrate-top3.mjs <서비스계정키.json 경로>          ← 미리보기 (아무것도 안 바꿈)
//          node scripts/migrate-top3.mjs <서비스계정키.json 경로> --run    ← 실제로 옮기기
import { readFileSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const keyPath = process.argv[2];
const run = process.argv.includes('--run');
if (!keyPath) { console.log('키 파일 경로를 넣어주세요: node scripts/migrate-top3.mjs ../키.json'); process.exit(1); }

initializeApp({ credential: cert(JSON.parse(readFileSync(keyPath, 'utf8'))) });
const db = getFirestore();

const snap = await db.collectionGroup('slots').get();
const byPlayer = {};
for (const d of snap.docs) {
  const player = d.ref.parent.parent;           // firstFinders/{선수}
  if (!player || player.parent.id !== 'firstFinders') continue;
  if (!['1', '2', '3'].includes(d.id)) continue;
  (byPlayer[player.id] ||= {})[d.id] = d.data();
}

const players = Object.keys(byPlayer);
console.log(`예전 TOP3: 선수 ${players.length}명, 닉네임 ${snap.size}개`);

let moved = 0, skipped = 0;
for (const key of players) {
  const ref = db.collection('rankings').doc(key);
  const cur = (await ref.get()).data();
  const r = (cur && cur.r) || {};
  const add = {};
  for (const [slot, e] of Object.entries(byPlayer[key])) {
    if (r[slot]) { skipped++; continue; }
    add[slot] = { nick: e.nick, at: e.at || new Date(), ...(e.uid ? { uid: e.uid } : {}) };
  }
  const list = Object.entries(add).map(([s, e]) => `${s}위 ${e.nick}`).join(', ');
  if (!list) continue;
  console.log(`  ${key}: ${list}`);
  moved += Object.keys(add).length;
  if (run) await ref.set({ r: add, s: cur?.s || Object.keys(add)[0] }, { merge: true });
}

console.log(run ? `\n✅ ${moved}개 옮김 (이미 있어서 건너뜀 ${skipped}개)`
                : `\n👀 미리보기: ${moved}개 옮길 예정 (건너뜀 ${skipped}개). 실제로 옮기려면 끝에 --run 붙여서 다시 실행`);
