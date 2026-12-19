#!/usr/bin/env node
/**
 * VMOS trial buff: reg account mới -> chờ đủ 10 phút -> claim trial -> lưu.
 *
 * Dùng:
 *   node trial-buff.mjs --count 5 --lanes 1 --out accounts_trial.txt
 *
 * Env:
 *   BROWSER_PATH     Chrome/Chromium
 *   CLAIM_PROXIES    danh sách proxy cho bước claim (phân cách dấu phẩy)
 *   CTVM_PATH        đường dẫn claim-trial.js (mặc định ../ctvm/src/claim-trial.js)
 */
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { runBot } from './bot.js';
import { bootstrapEnv } from './lib/env-check.js';

const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : def;
};

const COUNT = Math.max(1, Number(arg('count', 1)));
const LANES = Math.max(1, Number(arg('lanes', 1)));
const OUT = arg('out', 'accounts_trial.txt');
const MIN_AGE_MS = Number(arg('min-age-min', 10)) * 60_000;
const CTVM_PATH = arg('ctvm', process.env.CTVM_PATH || '../ctvm/src/claim-trial.js');
const REGISTER_ONLY = args.includes('--register-only');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);

await bootstrapEnv(() => {});
const claimMod = await import(CTVM_PATH);

async function register() {
  const socket = new EventEmitter();
  socket.on('log', () => {});
  socket.on('error', (e) => log('[reg error]', e));
  let finish;
  const done = new Promise((resolve) => {
    finish = resolve;
    socket.on('result', (r) => resolve(r));
    socket.on('done', () => resolve(null));
  });
  try {
    await runBot({ headless: true, browserPath: process.env.BROWSER_PATH || '', useWarp: false, debug: false }, socket, () => {});
  } catch (e) {
    log('[reg fatal]', e.message);
    finish(null);
  }
  // chống treo: tối đa 10 phút
  const r = await Promise.race([done, sleep(600000).then(() => null)]);
  if (!r) throw new Error('reg thất bại');
  return r;
}

let next = 1;
let ok = 0;

async function lane(id) {
  while (true) {
    const i = next++;
    if (i > COUNT) break;
    try {
      log(`[L${id}] ${i}/${COUNT}: đăng ký...`);
      const acc = await register();
      if (REGISTER_ONLY) {
        fs.appendFileSync(OUT, `${acc.email}|${acc.password}\n`);
        ok++;
        log(`[L${id}] ${i}: ✅ ${acc.email} (register-only, không claim trial)`);
        continue;
      }
      const createdAt = Date.now();
      log(`[L${id}] ${i}: ${acc.email} - chờ ${Math.round(MIN_AGE_MS / 60000)} phút`);
      await sleep(Math.max(0, createdAt + MIN_AGE_MS - Date.now()));
      log(`[L${id}] ${i}: claim trial ${acc.email}`);
      const res = await claimMod.claimTrialCaptchaOnly(`${acc.email}|${acc.password}`, {}, (m) => log(`[L${id}] ${m}`));
      const code = res.claimResult?.code ?? '?';
      fs.appendFileSync(OUT, `${acc.email}|${acc.password}|${code}\n`);
      ok++;
      log(`[L${id}] ${i}: ✅ ${acc.email} claim=${code}`);
    } catch (e) {
      log(`[L${id}] ${i}: ❌ ${e.message}`);
      fs.appendFileSync(OUT, `# FAIL ${new Date().toISOString()} ${e.message}\n`);
    }
  }
}

log(`Trial buff: ${COUNT} account, ${LANES} lane -> ${OUT}`);
await Promise.all(Array.from({ length: Math.min(LANES, COUNT) }, (_, k) => lane(k + 1)));
log(`Xong: ${ok}/${COUNT} claim thành công`);
