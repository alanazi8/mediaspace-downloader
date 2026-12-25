// Copyright (C) 2026 alanazi8. Licensed under GPL-3.0, see LICENSE.
//
// Fallback for qualities that Kaltura only offers as a segmented HLS stream:
// download every segment and join them, in order, into one file.
//
// Chrome and Brave run this in an offscreen document (offscreen.js), because a
// service worker cannot create blob: URLs. Firefox runs it in its background page.

const SEGMENTS = (() => {
  // Browsers open at most 6 connections per server on HTTP/1.1. Leave some free, or
  // the popup (and its Cancel button) would wait for the whole job to finish.
  const CONCURRENCY = 4;
  const canceled = new Set();

  async function fetchWithRetry(url, asText) {
    let lastErr;
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) await new Promise((res) => setTimeout(res, 800 * attempt));
      try {
        const r = await fetch(url, { cache: 'no-store', credentials: 'omit' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return asText ? await r.text() : await r.arrayBuffer();
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr;
  }

  async function join(job, onProgress) {
    let parsed = KMD.parseM3U8(await fetchWithRetry(job.hlsUrl, true), job.hlsUrl);
    if (parsed.variants.length) {
      // A master playlist: pick the requested height, else the best one.
      const v = parsed.variants.slice().sort((a, b) => b.height - a.height || b.bandwidth - a.bandwidth);
      const pick = v.find((x) => x.height === job.height) || v[0];
      parsed = KMD.parseM3U8(await fetchWithRetry(pick.uri, true), pick.uri);
    }
    const segs = parsed.segments;
    if (!segs.length) throw new Error('The stream has no segments.');
    if (parsed.encrypted) throw new Error('This video is encrypted, so it cannot be saved.');
    if (!parsed.ended) throw new Error('This is a live stream. Try again when the recording is available.');

    const parts = new Array(segs.length);
    let done = 0;
    let next = 0;
    let lastSent = 0;
    let failed = false;
    onProgress(0, segs.length);

    async function worker() {
      while (next < segs.length && !failed) {
        if (canceled.has(job.id)) throw new Error('Canceled');
        const i = next++;
        parts[i] = await fetchWithRetry(segs[i].uri);
        done++;
        if (Date.now() - lastSent > 400 || done === segs.length) {
          lastSent = Date.now();
          onProgress(done, segs.length);
        }
      }
    }
    try {
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, segs.length) }, () =>
          worker().catch((e) => {
            failed = true; // stop the other workers too
            throw e;
          })
        )
      );
      if (canceled.has(job.id)) throw new Error('Canceled');
    } finally {
      canceled.delete(job.id);
    }

    // A fragmented MP4 stream has an init segment; init + fragments is a valid .mp4.
    const isMp4 = !!parsed.map;
    if (isMp4) parts.unshift(await fetchWithRetry(parsed.map));
    return {
      blobUrl: URL.createObjectURL(new Blob(parts, { type: isMp4 ? 'video/mp4' : 'video/mp2t' })),
      filename: isMp4 ? job.filename.replace(/\.ts$/i, '.mp4') : job.filename,
    };
  }

  // Runs one job and reports through emit({type, jobId, ...}).
  async function run(job, emit) {
    try {
      const out = await join(job, (done, total) => emit({ type: 'hls-progress', jobId: job.id, done, total }));
      emit({ type: 'hls-done', jobId: job.id, ...out });
    } catch (e) {
      emit({ type: 'hls-error', jobId: job.id, error: e.message || String(e) });
    }
  }

  return { run, cancel: (jobId) => canceled.add(jobId), revoke: (blobUrl) => URL.revokeObjectURL(blobUrl) };
})();
