// Copyright (C) 2026 alanazi8. Licensed under GPL-3.0, see LICENSE.
//
// Popup: finds Kaltura videos in the current tab, lists their qualities and
// starts the download.

const $ = (sel, root = document) => root.querySelector(sel);
const IS_FIREFOX = typeof chrome.runtime.getBrowserInfo === 'function';
const IS_BRAVE = !!navigator.brave;
const cards = new Map(); // entryId -> card element

function setStatus(text, isError) {
  $('#status').textContent = text || '';
  $('#status').classList.toggle('error', !!isError);
}

function fmtSize(bytes) {
  if (!bytes) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }
  return (bytes >= 100 || i === 0 ? Math.round(bytes) : bytes.toFixed(1)) + ' ' + units[i];
}

function fmtDuration(sec) {
  sec = Math.round(sec);
  const pad = (n) => String(n).padStart(2, '0');
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return (h ? h + ':' + pad(m) : m) + ':' + pad(sec % 60);
}

// Remove characters Windows does not allow, plus invisible text-direction marks
// that could disguise a file's extension.
function safeName(name) {
  const clean = name
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\\/:*?"<>|~\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 120)
    .replace(/^[\s.]+|[\s.]+$/g, '');
  return clean || 'video';
}

function optionLabel(o) {
  if (o.kind === 'source') return 'Original upload';
  return o.height ? o.height + 'p' : 'Unknown resolution';
}

function optionDetail(o) {
  const bits = o.width && o.height ? [o.width + '\u00d7' + o.height] : [];
  if (o.kind === 'source') bits.push('as uploaded, ' + o.ext.toUpperCase());
  else if (o.kind === 'hls') bits.push('joined from segments, TS');
  else bits.push(o.ext.toUpperCase());
  return bits.join(' \u00b7 ');
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function renderVideo(info) {
  const node = $('#video-tpl').content.firstElementChild.cloneNode(true);
  $('.title', node).textContent = info.title;
  const count = info.options.length + (info.options.length === 1 ? ' quality' : ' qualities');
  $('.meta', node).textContent = info.duration ? fmtDuration(info.duration) + ' \u00b7 ' + count : count;

  info.options.forEach((o, i) => {
    const row = el('label', 'option');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'q-' + info.entryId;
    input.value = String(i);
    input.checked = i === 0;
    const label = el('span', 'label', optionLabel(o));
    if (i === 0 && info.options.length > 1) label.append(el('span', 'tag', 'Highest'));
    const text = el('span', 'text');
    text.append(label, el('span', 'detail', optionDetail(o)));
    row.append(input, text, el('span', 'size', fmtSize(o.size)));
    $('.options', node).append(row);
  });

  $('.download', node).addEventListener('click', () => startDownload(info, node));
  $('.cancel', node).addEventListener('click', () => chrome.runtime.sendMessage({ type: 'hls-cancel', jobId: node.dataset.jobId }));
  $('#videos').append(node);
  cards.set(info.entryId, node);
}

function setNote(node, text, kind) {
  $('.note', node).className = 'note ' + (kind || '');
  $('.note', node).textContent = text;
  if (text) $('.note', node).scrollIntoView({ block: 'nearest' });
}

async function startDownload(info, node) {
  const o = info.options[Number($('input:checked', node).value)];
  const label = optionLabel(o);
  const filename = `${safeName(info.title)} (${label}).${o.ext}`;
  const saveAs = $('#saveAs').checked;
  const msg =
    o.kind === 'hls'
      ? { type: 'hls-download', job: { id: info.entryId + '-' + Date.now(), entryId: info.entryId, hlsUrl: o.hlsUrl, height: o.height, filename, label, saveAs } }
      : { type: 'download', url: o.url, serverNamed: o.serverNamed, filename, saveAs, isBrave: IS_BRAVE };

  $('.download', node).disabled = true;
  setNote(node, '');
  const res = await chrome.runtime.sendMessage(msg).catch((e) => ({ error: e.message }));
  if (!res || !res.ok) {
    $('.download', node).disabled = false;
    setNote(node, 'Could not start: ' + ((res && res.error) || 'unknown error'), 'bad');
  } else if (o.kind === 'hls') {
    setNote(node, 'You can close this popup. The download keeps going.');
  } else {
    $('.download', node).disabled = false;
    setNote(node, 'Download started. See the browser\u2019s downloads list.', 'good');
  }
}

function showJobs(jobs = {}) {
  const latest = new Map(); // entryId -> newest job
  for (const [id, job] of Object.entries(jobs)) {
    if (!latest.has(job.entryId) || job.updated > latest.get(job.entryId).updated) latest.set(job.entryId, { ...job, id });
  }
  for (const [entryId, job] of latest) {
    const node = cards.get(entryId);
    if (!node) continue;
    const active = job.state === 'running' || job.state === 'saving';
    node.dataset.jobId = job.id;
    $('.progress', node).hidden = !active;
    $('.download', node).disabled = active;
    if (active) {
      const pct = job.total ? Math.floor((job.done / job.total) * 100) : 0;
      $('.fill', node).style.width = pct + '%';
      $('.cancel', node).hidden = job.state !== 'running';
      $('.progress-text', node).textContent = job.state === 'saving' ? 'Saving the file\u2026' : `${job.label}: ${pct}%`;
    } else if (job.state === 'done') setNote(node, 'Saved: ' + job.filename, 'good');
    else setNote(node, 'Stopped: ' + job.error, 'bad');
  }
}

async function scan() {
  cards.clear();
  $('#videos').textContent = '';
  $('#allow').hidden = true;
  setStatus('Looking for videos on this page\u2026');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let frames;
  try {
    const results = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, world: 'MAIN', func: KMD.probePage });
    frames = results.map((r) => r.result).filter(Boolean);
  } catch (e) {
    setStatus('Open a MediaSpace video page, then click this button again.', true);
    return;
  }

  const found = KMD.mergeProbeResults(frames);
  if (!found.length) {
    setStatus('No MediaSpace video found here. Wait for the player to load, or press play once, then press \u21bb.', true);
    await offerEmbeds(frames);
    return;
  }

  setStatus('Checking available qualities\u2026');
  const results = await Promise.allSettled(found.map(KMD.resolveVideo));
  const errors = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') renderVideo(r.value);
    else errors.push((found[i].title ? found[i].title + ': ' : '') + r.reason.message);
  });
  setStatus(errors.join(' '), true);
  showJobs((await chrome.storage.session.get('jobs')).jobs);
}

// The player may sit in a frame from a site we have no access to, such as a
// school's own Kaltura address inside Canvas or D2L. Ask only for those sites.
async function offerEmbeds(frames) {
  const origins = [];
  for (const o of new Set(frames.flatMap((f) => f.embeds))) {
    if (!(await chrome.permissions.contains({ origins: [o + '/*'] }))) origins.push(o);
  }
  if (!origins.length || origins.length > 5) return;
  const btn = $('#allow');
  btn.textContent = 'Check the embedded player';
  btn.title = 'Asks for access to ' + origins.map((o) => new URL(o).host).join(', ');
  btn.hidden = false;
  btn.onclick = async () => {
    if (await chrome.permissions.request({ origins: origins.map((o) => o + '/*') })) scan();
  };
}

// The browser's own "ask where to save" setting wins over our checkbox. Say so.
async function showAsksHint() {
  const { browserAsks = IS_BRAVE } = await chrome.storage.local.get('browserAsks');
  $('#asksHint').hidden = IS_FIREFOX || !browserAsks || $('#saveAs').checked;
}

$('#saveAs').addEventListener('change', () => {
  chrome.storage.local.set({ saveAs: $('#saveAs').checked });
  showAsksHint();
});
$('#openSettings').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://settings/downloads' }));
$('#refresh').addEventListener('click', scan);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && changes.jobs) showJobs(changes.jobs.newValue);
  if (area === 'local' && changes.browserAsks) showAsksHint();
});
chrome.storage.local.get({ saveAs: false }).then(({ saveAs }) => {
  $('#saveAs').checked = saveAs;
  showAsksHint();
});

const { version } = chrome.runtime.getManifest();
$('#version').textContent = 'v' + version;
$('#version').setAttribute('aria-label', `Version ${version}. Open the project page on GitHub`);

// Nothing on the page is read until the user has accepted the notice.
const NOTICE_VERSION = 1; // raise this when the notice changes in substance

function start(agreed) {
  $('#notice').hidden = agreed;
  for (const node of [$('#app'), $('#refresh'), $('footer')]) node.hidden = !agreed;
  if (agreed) scan();
}
$('#agree').addEventListener('click', async () => {
  await chrome.storage.local.set({ agreed: NOTICE_VERSION });
  start(true);
});
chrome.storage.local.get({ agreed: 0 }).then(({ agreed }) => start(agreed === NOTICE_VERSION));
