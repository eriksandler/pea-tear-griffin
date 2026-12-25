// Safety check that runs before every command that touches a real (online) database or website.
// Usage: node scripts/check-deploy.mjs <staging|production>
//
// This project started as a copy of the Delta Chi chapter app, which is live and used every day. This stops with a
// plain message if wrangler.jsonc still has its placeholder ids, or if any of Delta Chi's names or ids come back
// (for example after merging in newer code from their repo).
import { readFileSync } from 'node:fs';

const env = process.argv[2];
const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');

// Delta Chi's databases, backup stores, Workers, web address and notification key. Never deploy to these from here.
const DELTA_CHI = [
  '91adb6e9-225a-461d-afab-2318f4a91711', 'bb172e30-c171-4c85-8b62-b03aee6fb088',
  '2990163f8ccd4867a4ef0a35e28cf6c5', 'ffc4b69bcf1d4652951f511374180fdf',
  '027460c7db2b767ed41def2f119c8634', '"deltachi', '"dc-calendar', 'delta-chi-calendar.workers.dev',
  'BO1hf6nrBvq4UFp0lJnAHnV4cA7PLlAHFjfs2Kreh38G7zK8TXj1VQEGCYGzPJUsya9Vq6akFaJO1MfEaIBCFD4',
];

function stop(message) {
  console.error(`\nStopped, nothing was changed online. ${message}\n`);
  process.exit(1);
}

if (!['staging', 'production'].includes(env)) stop('Usage: node scripts/check-deploy.mjs <staging|production>');

const found = DELTA_CHI.filter((s) => text.includes(s));
if (found.length) stop(`wrangler.jsonc names Delta Chi's live app (${found.join(', ')}). Put your own Cloudflare ids there instead.`);

// Whole-line comments are the only comments in the file, so dropping them leaves plain JSON.
const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ''));
const target = config.env[env];
const ids = [...target.d1_databases.map((d) => d.database_id), ...target.kv_namespaces.map((k) => k.id)];
if (ids.some((id) => !id || /^[0-]+$/.test(id))) {
  stop(`The ${env} database or backup store isn't set up yet. Follow "Setting up your own Cloudflare" in README.md.`);
}
if (!target.vars.VAPID_PUBLIC_KEY) {
  stop(`${env} has no notification key yet, and nobody can get past the notifications screen without one. Follow "Setting up your own Cloudflare" in README.md.`);
}
