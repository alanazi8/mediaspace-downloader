// Copyright (C) 2026 alanazi8. Licensed under GPL-3.0, see LICENSE.
//
// Background script: starts downloads and tracks segment-joining jobs.
// It is a service worker in Chrome and Brave, and an event page in Firefox.

const IS_FIREFOX = typeof chrome.runtime.getBrowserInfo === 'function';
const OFFSCREEN_URL = 'offscreen.html';

// ---- Normal downloads ----
//
// Two browser rules shape this code (Chrome and Brave):
//  1. If the browser's own "Ask where to save each file before downloading"
//     setting is on, it always shows the Save dialog. An extension cannot turn
//     that off, and in Brave the setting is on by default.
//  2. The Save dialog opens in the last folder you used only when the extension
//     does not set a filename. Kaltura's download links send their own filename,
//     so when a dialog is expected we let the server name the file.
// Firefox has neither problem: "saveAs: false" is respected, and its dialog
// remembers the last folder.

async function startDownload({ url, serverNamed, filename, saveAs, isBrave }) {
  const named = { url, filename, saveAs: !!saveAs, conflictAction: 'uniquify' };
  if (IS_FIREFOX) return chrome.downloads.download(named);

  const { browserAsks = !!isBrave } = await chrome.storage.local.get('browserAsks');
  const dialogExpected = saveAs || browserAsks;
  const id = await chrome.downloads.download(dialogExpected && serverNamed ? { url, saveAs: !!saveAs } : named);
  if (!saveAs) detectBrowserAsks(id);
  return id;
}

// Extensions cannot read the browser's "ask where to save" setting, but a
// download that has started and still has no file path is waiting on a dialog.
async function detectBrowserAsks(id) {
  let waiting = 0;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const [item] = await chrome.downloads.search({ id });
    if (!item) return;
    if (item.filename) return chrome.storage.local.set({ browserAsks: false });
    if (item.state === 'interrupted' && item.error !== 'USER_CANCELED') return;
    if (item.state === 'interrupted' || (item.mime && ++waiting >= 5)) return chrome.storage.local.set({ browserAsks: true });
  }
}

// ---- Segment-joining jobs ----

let queue = Promise.resolve(); // job updates run one at a time, so none are lost

async function getJobs() {
  const { jobs = {} } = await chrome.storage.session.get('jobs');
  return jobs;
}

// change(job) returns the fields to update, or null to leave the job alone.
function updateJob(id, change) {
  const run = queue.then(async () => {
    const jobs = await getJobs();
    const patch = change(jobs[id]);
    if (!patch) return null;
    jobs[id] = { ...jobs[id], ...patch, updated: Date.now() };
    // Keep finished jobs for 10 minutes so the popup can show the result.
    for (const [k, j] of Object.entries(jobs)) {
      if (!isActive(j) && Date.now() - j.updated > 600000) delete jobs[k];
    }
    await chrome.storage.session.set({ jobs });
    updateBadge(jobs);
    return jobs[id];
  });
  queue = run.catch(() => {});
  return run;
}

const isActive = (j) => !!j && (j.state === 'running' || j.state === 'saving');

function updateBadge(jobs) {
  const running = Object.values(jobs).filter((j) => j.state === 'running');
  let text = '';
  if (running.length) {
    const sum = running.reduce((s, j) => s + (j.total ? j.done / j.total : 0), 0);
    text = Math.floor((sum / running.length) * 100) + '%';
  }
  chrome.action.setBadgeBackgroundColor({ color: '#1d6fd8' });
  chrome.action.setBadgeText({ text });
}

// Send a command to wherever the segment joiner runs.
function joiner(cmd) {
  if (chrome.offscreen) {
    chrome.runtime.sendMessage({ target: 'offscreen', ...cmd }).catch(() => {});
  } else if (cmd.type === 'hls-start') {
    SEGMENTS.run(cmd.job, onJoinerEvent);
  } else if (cmd.type === 'hls-cancel') {
    SEGMENTS.cancel(cmd.jobId);
  } else if (cmd.type === 'revoke') {
    SEGMENTS.revoke(cmd.blobUrl);
  }
}

async function ensureOffscreen() {
  if (!chrome.offscreen || (await chrome.offscreen.hasDocument())) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ['BLOBS'],
    justification: 'Join video segments into one file and hand it to the downloads manager.',
  });
}

async function closeOffscreenIfIdle() {
  if (!chrome.offscreen) return;
  if (Object.values(await getJobs()).some(isActive)) return;
  await chrome.offscreen.closeDocument().catch(() => {});
}

async function startSegmentJob(job) {
  await updateJob(job.id, () => ({
    state: 'running',
    done: 0,
    total: 0,
    entryId: job.entryId,
    filename: job.filename,
    label: job.label,
    saveAs: !!job.saveAs,
  }));
  try {
    await ensureOffscreen();
  } catch (e) {
    await updateJob(job.id, () => ({ state: 'error', error: e.message }));
    throw e;
  }
  joiner({ type: 'hls-start', job });
}

async function onJoinerEvent(msg) {
  if (msg.type === 'hls-progress') {
    await updateJob(msg.jobId, (j) => (j && j.state === 'running' ? { done: msg.done, total: msg.total } : null));
  } else if (msg.type === 'hls-error') {
    await updateJob(msg.jobId, (j) => (isActive(j) ? { state: 'error', error: msg.error } : null));
    await closeOffscreenIfIdle();
  } else if (msg.type === 'hls-done') {
    const job = await updateJob(msg.jobId, (j) => (j && j.state === 'running' ? { state: 'saving', blobUrl: msg.blobUrl, filename: msg.filename } : null));
    if (!job) return joiner({ type: 'revoke', blobUrl: msg.blobUrl }); // canceled meanwhile
    try {
      const downloadId = await chrome.downloads.download({ url: msg.blobUrl, filename: msg.filename, saveAs: job.saveAs, conflictAction: 'uniquify' });
      await updateJob(msg.jobId, () => ({ downloadId }));
      const [item] = await chrome.downloads.search({ id: downloadId });
      if (item && item.state !== 'in_progress') await finishSaving(downloadId, item.state, item.error);
    } catch (e) {
      await updateJob(msg.jobId, () => ({ state: 'error', error: e.message }));
      joiner({ type: 'revoke', blobUrl: msg.blobUrl });
      await closeOffscreenIfIdle();
    }
  }
}

// Report the result and free the joined file once the browser has written it.
async function finishSaving(downloadId, state, error) {
  const found = Object.entries(await getJobs()).find(([, j]) => j.downloadId === downloadId && j.state === 'saving');
  if (!found) return;
  const [jobId, job] = found;
  const canceled = /CANCELED/.test(error || '');
  const ok = state === 'complete';
  await updateJob(jobId, () => (ok ? { state: 'done' } : { state: 'error', error: canceled ? 'Canceled' : error || 'The file could not be saved.' }));
  joiner({ type: 'revoke', blobUrl: job.blobUrl });
  await closeOffscreenIfIdle();
}

chrome.downloads.onChanged.addListener((delta) => {
  if (!delta.state || delta.state.current === 'in_progress') return;
  finishSaving(delta.id, delta.state.current, delta.error && delta.error.current);
});

// ---- Messages from the popup and the offscreen document ----

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target === 'offscreen') return false;
  const reply = (promise) => {
    promise.then((id) => sendResponse({ ok: true, id })).catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  };
  if (msg.type === 'download') return reply(startDownload(msg));
  if (msg.type === 'hls-download') return reply(startSegmentJob(msg.job));
  if (msg.type === 'hls-cancel') {
    joiner({ type: 'hls-cancel', jobId: msg.jobId });
    return reply(updateJob(msg.jobId, (j) => (j && j.state === 'running' ? { state: 'error', error: 'Canceled' } : null)).then(closeOffscreenIfIdle));
  }
  if (/^hls-(progress|done|error)$/.test(msg.type)) onJoinerEvent(msg);
  return false;
});
