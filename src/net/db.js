/**
 * データベースへの出入り口。本番は Firebase Realtime Database(盤遊びと同じプロジェクト、画面に出ない匿名ログイン)。
 * ?db=local のときは、同じブラウザのタブどうしだけがつながる代わりを使う。Firebase を汚さずに 2 人ぶんを試せる。
 */
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';

/** このタブの印。読み込み直しても同じ人のままにし、途中の試合の席へもどれるようにする。 */
function tab() { let v = ''; try { v = performance.getEntriesByType('navigation')[0]?.type === 'reload' ? sessionStorage.getItem('kui_tab') ?? '' : ''; if (!/^[a-z0-9]{6}$/.test(v)) v = Math.random().toString(36).slice(2, 8).padEnd(6, 'x'); sessionStorage.setItem('kui_tab', v); } catch { v ||= Math.random().toString(36).slice(2, 8).padEnd(6, 'x'); } return v; }

/** @param {object} config firebaseConfig @param {string} name アプリ名(ゲームごとに変える) @returns {Promise<object>} createLocalDB と同じ関数の組 */
export async function createFirebaseDB(config, name) {
  const [A, U, D] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-database.js'].map((f) => import(SDK + f)));
  const app = A.initializeApp(config, name), auth = U.getAuth(app), db = D.getDatabase(app);
  await auth.authStateReady();
  if (!auth.currentUser) await U.signInAnonymously(auth);
  let offset = 0;
  D.onValue(D.ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  const ref = (p) => D.ref(db, p);
  return {
    kind: 'firebase',
    // ログインは同じブラウザの全タブで共通。タブごとに文字を足して、別の人として数える
    uid: `${auth.currentUser.uid}_${tab()}`,
    /** 全員で同じ時計(ms)。端末の時計は人によってずれるので、Date.now() を直接使わない */
    serverNow: () => Date.now() + offset,
    get: async (p) => (await D.get(ref(p))).val(),
    set: (p, v) => D.set(ref(p), v),
    remove: (p) => D.remove(ref(p)),
    /** 今の値と、変わるたびの値で cb を呼ぶ。止める関数を返す */
    onValue: (p, cb) => D.onValue(ref(p), (s) => cb(s.val()), (e) => console.warn('onValue', e.code ?? e.message)),
    onConnected: (cb) => D.onValue(ref('.info/connected'), (s) => cb(!!s.val())),
    onDisconnectRemove: (p) => D.onDisconnect(ref(p)).remove(),
    cancelOnDisconnect: (p) => D.onDisconnect(ref(p)).cancel(),
    /** 子が増えるたびに (名前, 値)。はじめに、もうある子も名前の順に届く */
    onChild: (p, cb) => D.onChildAdded(D.query(ref(p), D.orderByKey()), (s) => cb(s.key, s.val()), (e) => console.warn('onChild', e.code ?? e.message)),
    /** 取り合いになる値だけに使う。fn が undefined を返したら書かない。決まるまで自分の画面にも出さない(applyLocally: false)。戻り値は、決まった値 */
    transaction: async (p, fn) => (await D.runTransaction(ref(p), (cur) => fn(cur), { applyLocally: false })).snapshot.val(),
    /** 空いていれば書く(先着1つ)。戻り値は、そこに載った値 */
    claim: async (p, v) => (await D.runTransaction(ref(p), (cur) => (cur === null ? v : undefined), { applyLocally: false })).snapshot.val(),
  };
}

const copy = (v) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
/** 記憶の中の木と、その見張り。代わりのデータベースの中身。 */
function createTree(start = {}) {
  const listeners = new Set(), kids = new Set(), T = { root: start };
  const read = (T.read = (p) => p.split('/').reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), T.root));
  T.write = (p, v) => {
    const ks = p.split('/'), last = ks.pop();
    let n = T.root;
    for (const k of ks) { if (typeof n[k] !== 'object' || n[k] === null) n[k] = {}; n = n[k]; }
    if (v === null || v === undefined) delete n[last]; else n[last] = copy(v);
    queueMicrotask(T.fire);
  };
  T.fire = () => {
    for (const l of listeners) { const v = read(l.p), j = JSON.stringify(v ?? null); if (j !== l.last) { l.last = j; l.cb(copy(v)); } }
    for (const l of kids) { const v = read(l.p); if (v && typeof v === 'object') for (const k of Object.keys(v).sort()) if (!l.seen.has(k)) { l.seen.add(k); l.cb(k, copy(v[k])); } }
  };
  T.onValue = (p, cb) => { const l = { p, cb, last: undefined }; listeners.add(l); queueMicrotask(T.fire); return () => listeners.delete(l); };
  T.onChild = (p, cb) => { const l = { p, cb, seen: new Set() }; kids.add(l); queueMicrotask(T.fire); return () => kids.delete(l); };
  return T;
}
/** 1つの木を、別の人として使う。一人で遊ぶときの手伝い役や、同じページの中の練習相手はこれでつながる。 */
export function createMemoryDB(uid = `solo-${Math.random().toString(36).slice(2, 10)}`, T = createTree()) {
  return {
    kind: 'memory', uid, tree: T, serverNow: () => Date.now(),
    get: async (p) => copy(T.read(p)), set: async (p, v) => T.write(p, v), remove: async (p) => T.write(p, null), onValue: T.onValue, onChild: T.onChild,
    onConnected: (cb) => { queueMicrotask(() => cb(true)); return () => {}; }, onDisconnectRemove: async () => {}, cancelOnDisconnect: async () => {},
    transaction: async (p, fn) => { const v = fn(copy(T.read(p))); if (v !== undefined) T.write(p, v); return copy(T.read(p)); },
    claim: async (p, v) => { if (T.read(p) == null) T.write(p, v); return copy(T.read(p)); },
  };
}

/** 同じブラウザのタブどうしで共有する代わり。取り合いになる値は、タブどうしで順番を待ってから(navigator.locks)書く。 */
export function createLocalDB(key = 'kui_localdb') {
  const uid = 'local-' + tab(), ch = new BroadcastChannel(key), bye = new Set(), store = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* いっぱい */ } };
  let start = {}; try { start = JSON.parse(localStorage.getItem(key) || '{}'); } catch { start = {}; }
  const T = createTree(start), base = createMemoryDB(uid, T); let timer = 0;
  // 木ぜんぶの保存は重いので、まとめて 0.4 秒ごと。取り合いの値は、1つずつ別に置いて、その場で読み書きする
  const keep = () => { timer ||= setTimeout(() => { timer = 0; store(key, JSON.stringify(T.root)); }, 400); };
  const apply = (p, v, mine) => { T.write(p, v); if (v === null) for (const k of Object.keys(localStorage)) if (k.startsWith(`${key}|${p}/`) || k === `${key}|${p}`) store(k, null); if (mine) ch.postMessage({ p, v }); keep(); };
  ch.onmessage = (e) => { if (e.data.ask) return ch.postMessage({ all: T.root }); if (e.data.all) { if (JSON.stringify(e.data.all).length > JSON.stringify(T.root).length) { T.root = e.data.all; T.fire(); } return; } apply(e.data.p, e.data.v, false); };
  ch.postMessage({ ask: 1 });
  addEventListener('pagehide', () => { for (const p of bye) apply(p, null, true); store(key, JSON.stringify(T.root)); });
  const locked = (p, fn) => navigator.locks.request(key, async () => { const one = localStorage.getItem(`${key}|${p}`), cur = one ? JSON.parse(one) : copy(T.read(p)), v = fn(cur); if (v === undefined) return cur; store(`${key}|${p}`, JSON.stringify(v)); apply(p, copy(v), true); return copy(v); });
  return { ...base, kind: 'local', set: async (p, v) => apply(p, copy(v), true), remove: async (p) => apply(p, null, true), onDisconnectRemove: async (p) => { bye.add(p); }, cancelOnDisconnect: async (p) => { bye.delete(p); }, transaction: locked, claim: (p, v) => locked(p, (cur) => (cur == null ? v : undefined)) };
}
