'use strict';
// GitHub Action for WePost247 (phase 6 W-f). No dependencies: the SDK is copied next to this file
// at build time (scripts/build-packages.js), and the runner's own protocol is used for inputs,
// outputs, masking and errors.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { WePost247, WePost247Error } = require('./wepost247.js');

const input = (name) => String(process.env[`INPUT_${name.replace(/ /g, '_').toUpperCase()}`] || '').trim();
const list = (v) => v.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
const bool = (name) => /^(true|yes|1)$/i.test(input(name));
const escData = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

function setOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  const v = String(value ?? '');
  if (!file) { console.log(`${name}=${v}`); return; }
  const delim = `wepost247_${crypto.randomBytes(8).toString('hex')}`;
  fs.appendFileSync(file, `${name}<<${delim}\n${v}\n${delim}\n`);
}

// A media input: an http(s) URL as is, otherwise a file inside the workspace.
function media(value, label) {
  if (/^https?:\/\//i.test(value)) return value;
  const root = path.resolve(process.env.GITHUB_WORKSPACE || process.cwd());
  const file = path.resolve(root, value);
  if (file !== root && !file.startsWith(root + path.sep)) throw new Error(`${label}: ${value} is outside the workspace`);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error(`${label}: file not found: ${value}`);
  return { path: file };
}

async function run() {
  const apiKey = input('api-key');
  if (!apiKey) throw new Error('api-key is required');
  console.log(`::add-mask::${apiKey}`);

  const photos = list(input('photos'));
  const video = input('video');
  const document = input('document');
  if ([photos.length > 0, !!video, !!document].filter(Boolean).length > 1) throw new Error('Use only one of photos, video or document');

  let extra;
  if (input('options')) {
    try { extra = JSON.parse(input('options')); } catch { throw new Error('options is not valid JSON'); }
    if (!extra || typeof extra !== 'object' || Array.isArray(extra)) throw new Error('options must be a JSON object');
  }
  const desc = input('description');
  if (desc) extra = { ...(extra || {}), description: desc };

  const opts = {
    user: input('profile'),
    platforms: list(input('platforms')),
    text: input('text'),
    ...(input('scheduled-date') ? { scheduledDate: input('scheduled-date') } : {}),
    ...(input('timezone') ? { timezone: input('timezone') } : {}),
    ...(bool('add-to-queue') ? { addToQueue: true } : {}),
    ...(input('first-comment') ? { firstComment: input('first-comment') } : {}),
    ...(extra ? { extra } : {}),
  };
  // Default key: this step of this run attempt + what is posted. Retrying the same post never posts twice;
  // a re-run (new attempt), another step or a matrix leg with other content posts normally.
  const what = crypto.createHash('sha256').update(JSON.stringify([opts, photos, video, document])).digest('hex').slice(0, 16);
  opts.idempotencyKey = input('idempotency-key')
    || (process.env.GITHUB_RUN_ID ? `gh-${process.env.GITHUB_REPOSITORY}-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT || 1}-${process.env.GITHUB_JOB || ''}-${process.env.GITHUB_ACTION || ''}-${what}` : undefined);

  const wp = new WePost247({ apiKey, baseUrl: input('base-url') || undefined });
  let res;
  if (photos.length) res = await wp.uploadPhotos({ ...opts, photos: photos.map((p) => media(p, 'photos')) });
  else if (video) res = await wp.uploadVideo({ ...opts, video: media(video, 'video') });
  else if (document) res = await wp.uploadDocument({ ...opts, document: media(document, 'document') });
  else res = await wp.uploadText(opts);

  const results = res.results || {};
  const outcomes = Object.values(results).map((r) => (r && r.success ? 'ok' : r && r.skipped ? 'skipped' : 'failed'));
  const scheduled = !!(res.scheduled_date || res.scheduled_at);
  const status = scheduled ? 'scheduled'
    : outcomes.length && outcomes.every((o) => o !== 'failed') ? 'completed'
      : outcomes.length && outcomes.every((o) => o === 'failed') ? 'failed' : outcomes.length ? 'partial' : 'completed';

  setOutput('request-id', res.request_id || '');
  setOutput('job-id', res.job_id || '');
  setOutput('status', status);
  setOutput('results', JSON.stringify(results));

  if (scheduled) console.log(`Scheduled for ${res.scheduled_date || new Date(res.scheduled_at).toISOString()} (job ${res.job_id})`);
  for (const [platform, r] of Object.entries(results)) {
    if (r && r.success) console.log(`${platform}: posted ${r.url || r.post_id || ''}`.trim());
    else if (r && r.skipped) console.log(`::warning::${platform}: skipped (${escData(r.skip_reason || '')})`);
    else console.log(`::error::${platform}: ${escData((r && r.error) || 'failed')}`);
  }
  if ((status === 'failed' || status === 'partial') && input('fail-on-error') !== 'false') {
    process.exitCode = 1;
  }
}

run().catch((e) => {
  const msg = e instanceof WePost247Error ? `WePost247 ${e.code || 'error'} (HTTP ${e.status}). Error codes: https://wepost247.com/docs/errors` : e.message;
  console.log(`::error::${escData(msg)}`);
  process.exitCode = 1;
});
