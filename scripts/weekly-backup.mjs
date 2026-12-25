// Weekly backup outside Cloudflare. Not scheduled anywhere yet for Pea Tear Griffin; run it by hand, or from
// Windows Task Scheduler. It uses this computer's existing Cloudflare login (wrangler) and Google Drive for desktop,
// so no keys or tokens are stored anywhere new.
//   1. wrangler d1 export DB --remote --env production  → pea-tear-griffin-YYYY-MM-DD.sql
//   2. gzip it into "<My Drive>\Pea Tear Griffin backups" (Google Drive for desktop uploads it)
//   3. delete copies there older than 26 weeks
// Run by hand: node scripts/weekly-backup.mjs
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const LOG = path.join(ROOT, '.backup-log.txt');
const KEEP_DAYS = 182;

function log(line) {
  const s = `${new Date().toISOString()} ${line}`;
  console.log(s);
  fs.appendFileSync(LOG, s + '\n');
}

// Google Drive for desktop shows "My Drive" on its own drive letter (usually G:).
function myDrive() {
  if (process.env.DC_BACKUP_DIR) return process.env.DC_BACKUP_DIR;
  for (const l of 'GHIJKLMNOPQRSTUVWXYDEF') {
    const p = `${l}:\\My Drive`;
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Google Drive for desktop is not running or not signed in (no "My Drive" folder found)');
}

try {
  const dir = path.join(myDrive(), 'Pea Tear Griffin backups');
  fs.mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-backup-'));
  const sql = path.join(tmp, `pea-tear-griffin-${day}.sql`);
  execSync('node scripts/check-deploy.mjs production', { cwd: ROOT, stdio: 'inherit' });
  execSync(`npx wrangler d1 export DB --remote --env production --output "${sql}"`, { cwd: ROOT, stdio: 'inherit' });
  const size = fs.statSync(sql).size;
  if (size < 1000) throw new Error(`export looks empty (${size} bytes)`);
  const out = path.join(dir, `pea-tear-griffin-${day}.sql.gz`);
  fs.writeFileSync(out, zlib.gzipSync(fs.readFileSync(sql)));
  fs.rmSync(tmp, { recursive: true, force: true });
  let removed = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!/^pea-tear-griffin-\d{4}-\d{2}-\d{2}\.sql\.gz$/.test(f)) continue;
    if (Date.now() - fs.statSync(path.join(dir, f)).mtimeMs > KEEP_DAYS * 86400000) { fs.rmSync(path.join(dir, f)); removed++; }
  }
  log(`OK ${out} (${Math.round(size / 1024)} KB before zipping)${removed ? `, removed ${removed} older than 26 weeks` : ''}`);
} catch (e) {
  log(`FAILED ${e.message}`);
  process.exit(1);
}
