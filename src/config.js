/** 調整できる値はすべてここに置く。長さは m、時間は特に書かなければ秒、room の時間は ms。人数ごとの表は、逃げる人の数(1〜8)で引く。 */
export const CONFIG = {
  /** prefix: Firebase の islands/<prefix>_<部屋コード>。rate: 動いている間の送信回数/秒。ahead: 知らせが遅れたとき先読みする上限。stale: 便りがなければいないとみなす。lease: 進行役の印が切れるまで。 */
  room: { prefix: 'kui', players: 8, rate: 7, ahead: 420, stale: 8000, keepAlive: 2500, bubble: 4500, timeout: 15000, lease: 2400, back: 7000 },
  /** 逃げる人。stamina: 走れる秒数。rest: 走りやめてから回復が始まるまで。 */
  runner: { r: 0.30, walk: 2.9, run: 5.0, tired: 2.8, accel: 16, stamina: 8, regen: 0.95, rest: 0.7, again: 0.25, carry: 3, reach: 1.7, safe: 2.6, eye: 1.52, hush: 5, loud: 12 },
  /** 手を使う時間(押しつづける秒数) */
  hold: { tag: 0.5, name: 0.7, hang: 0.8, revive: 1.6, salt: 0.25, barrel: 0.12 },
  /** 化け物。walk 見回り / run 追う速さ。turn 向きを変える速さ(rad/s)。wind 襲う前ぶれ、hit 当たる間、miss からぶりの後、reach とどく長さ、dash 襲うときに進む長さ、cone 横のひらき(rad) */
  monster: {
    n: { name: '長手', kana: 'ながて', job: '追う', r: 0.42, walk: 2.5, run: 4.75, turn: 3.6, eye: 1.95, wind: 0.42, hit: 0.22, miss: 1.15, reach: 1.75, dash: 1.2, cone: 0.72, cool: 15 },
    s: { name: '逆這い', kana: 'さかばい', job: '先回り', r: 0.40, walk: 2.9, run: 4.75, turn: 7.5, eye: 0.62, wind: 0.36, hit: 0.24, miss: 1.0, reach: 1.45, dash: 1.7, cone: 0.70, cool: 10 },
    o: { name: '桶棲み', kana: 'おけずみ', job: '待ち伏せ', r: 0.50, walk: 2.4, run: 4.45, turn: 4.2, eye: 1.55, wind: 0.42, hit: 0.24, miss: 1.2, reach: 1.7, dash: 1.1, cone: 0.85, cool: 9 },
  },
  /** 力。rush 長手の突進、leap 逆這いの跳びつき、vat 桶棲みの桶。 */
  power: { rush: { time: 1.9, speed: 7.4, turn: 1.5, stun: 1.0 }, leap: { wind: 0.40, time: 0.42, len: 4.6, miss: 1.3 }, vat: { hide: 0.65, out: 0.45, burst: 1.3, speed: 6.3, reach: 2.2, hop: 1.1 }, sniff: { cool: 14, range: 24, time: 2.6 } },
  /** feed: 喰うあいだ止まる秒。full: そのあと腹がふくれて遅い秒と、その速さ。 */
  feed: 2.6, full: 10, fullPace: 0.72, stun: 3.2, smash: 1.9, barrelLast: 24, saltReach: 3.6, saltCone: 0.75, saltBack: 50, scent: 7,
  /** 試合。self: 名無しが自力でもどれるまで。length で丑三つ時(化け物が速くなる)、limit で時間切れ。 */
  match: { count: 5000, length: 540, limit: 720, wake: 1.05, tags: [0, 6, 7, 9, 10, 11, 11, 12, 12], near: [0, 17, 20, 24, 30, 40, 40, 40, 40], spare: [0, 3, 3, 2, 2, 2, 2, 2, 2], monsters: [0, 1, 1, 2, 2, 2, 3, 3, 3], bell: 3.2, bellR: 4.6, open: 3.5, rage: 1.06, escape: 100, float: 30, self: 60, back: 3.5 },
  /** 化け物のかしこさ。逃げる人数ごとの速さの倍率 pace と、強さ(0 やさしい 1 ふつう 2 こわい)ごとの値 */
  brain: { pace: [0, 0.86, 1.0, 0.81, 0.87, 0.90, 0.74, 0.76, 0.81], level: [{ pace: 0.92, see: 0.75, hear: 0.7, forget: 3, think: 0.45 }, { pace: 1, see: 1, hear: 1, forget: 4.2, think: 0.25 }, { pace: 1.05, see: 1.2, hear: 1.25, forget: 6, think: 0.15 }], see: 15, lit: 21, behind: 2.6 },
  /** 名無し(捕まった人) */
  ghost: { speed: 6.5, bell: 16, lure: 13, wisp: 6, light: 14 },
  render: { targetMs: 24, raiseMs: 15, maxScale: 2, startScale: 1.25, minScale: 0.55, fov: 74 },
  touch: { radius: 56, dead: 0.10, stickZone: 0.45, look: 0.0052, runAt: 1.25 },
};
