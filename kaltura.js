// Copyright (C) 2026 alanazi8. Licensed under GPL-3.0, see LICENSE.
//
// Finds the Kaltura player on a page and works out its download links.
//
// How MediaSpace streams video: the Kaltura player asks Kaltura's "playManifest"
// API for an HLS (.m3u8) playlist, then fetches the video in small .ts segments.
// The same API also serves every quality ("flavor") as one complete file, with
// format "download" (Kaltura names the file) or format "url" (a plain MP4 link).

const KMD = (() => {
  // Runs inside the page (MAIN world), once per frame. It must be self-contained:
  // chrome.scripting.executeScript serializes it, so it cannot use anything
  // outside its own body.
  function probePage() {
    const videos = [];
    try {
      const KP = window.KalturaPlayer;
      const players = KP && typeof KP.getPlayers === 'function' ? KP.getPlayers() : {};
      for (const p of Object.values(players || {})) {
        const s = (p && p.sources) || {};
        if (!s.id) continue;
        const prov = (p.config && p.config.provider) || {};
        const list = (x) => (Array.isArray(x) ? x : []);
        videos.push({
          entryId: String(s.id),
          title: String((s.metadata && s.metadata.name) || ''),
          duration: Number(s.duration) || 0,
          partnerId: prov.partnerId ? String(prov.partnerId) : '',
          ks: prov.ks ? String(prov.ks) : '',
          live: /live/i.test(String(s.type || '')),
          drm: [...list(s.hls), ...list(s.dash)].some((x) => list(x.drmData).length > 0),
          progressive: list(s.progressive).map((x) => ({
            url: String(x.url),
            width: Number(x.width) || 0,
            height: Number(x.height) || 0,
            bandwidth: Number(x.bandwidth) || 0,
          })),
          manifests: list(s.hls).map((x) => String(x.url)),
        });
      }
    } catch (e) {
      /* no v7 player in this frame */
    }
    // Any player version (v2 included): look for playManifest requests the page made.
    try {
      for (const e of performance.getEntriesByType('resource')) {
        const m = /\/playManifest\/.*?entryId\/([^/?#]+)/i.exec(e.name);
        if (m) videos.push({ entryId: m[1], progressive: [], manifests: [e.name] });
      }
    } catch (e) {
      /* ignore */
    }
    const og = document.querySelector('meta[property="og:title"]');
    // Large frames from other sites may hold an embedded player we cannot see yet.
    const embeds = [...document.querySelectorAll('iframe')]
      .filter((f) => /^https:/.test(f.src) && f.offsetWidth >= 200 && f.offsetHeight >= 150)
      .map((f) => new URL(f.src).origin)
      .filter((o) => o !== location.origin);
    return { pageTitle: (og && og.content) || document.title || '', videos, embeds };
  }

  const isHttps = (u) => {
    try {
      return new URL(u).protocol === 'https:';
    } catch (e) {
      return false;
    }
  };

  // Merge what all frames reported into one record per entry ID. The data comes
  // from the page, so anything that does not look like Kaltura's is dropped.
  function mergeProbeResults(frames) {
    const byEntry = new Map();
    for (const fr of frames) {
      for (const v of (fr && fr.videos) || []) {
        if (!/^\w{3,40}$/.test(v.entryId)) continue;
        if (!byEntry.has(v.entryId)) {
          byEntry.set(v.entryId, { entryId: v.entryId, title: '', pageTitle: fr.pageTitle, duration: 0, partnerId: '', ks: '', live: false, drm: false, progressive: [], manifests: [] });
        }
        const cur = byEntry.get(v.entryId);
        cur.title = cur.title || v.title || '';
        cur.duration = cur.duration || v.duration || 0;
        cur.partnerId = cur.partnerId || v.partnerId || '';
        cur.ks = cur.ks || v.ks || '';
        cur.live = cur.live || !!v.live;
        cur.drm = cur.drm || !!v.drm;
        cur.progressive.push(...v.progressive.filter((p) => isHttps(p.url)));
        cur.manifests.push(...v.manifests.filter(isHttps));
      }
    }
    return [...byEntry.values()];
  }

  // Pull the server, partner ID and session key (ks) out of a playManifest URL.
  function parseManifestUrl(u) {
    const url = new URL(u);
    const get = (name) => {
      const m = new RegExp('/' + name + '/([^/]+)', 'i').exec(url.pathname);
      return m ? decodeURIComponent(m[1]) : '';
    };
    return { origin: url.origin, partnerId: get('p') || get('partnerId'), ks: get('ks') || url.searchParams.get('ks') || '' };
  }

  // Parse an HLS playlist: a master playlist fills `variants`, a media playlist
  // fills `segments`.
  function parseM3U8(text, baseUrl) {
    const lines = text.split(/\r?\n/).map((l) => l.trim());
    const abs = (u) => new URL(u, baseUrl).href;
    const attrs = (l) => {
      const out = {};
      const re = /([A-Z0-9-]+)=(?:"([^"]*)"|([^,]*))/g;
      const s = l.slice(l.indexOf(':') + 1);
      let m;
      while ((m = re.exec(s))) out[m[1]] = m[2] !== undefined ? m[2] : m[3];
      return out;
    };
    const variants = [];
    const segments = [];
    let map = null;
    let encrypted = false;
    let ended = false;
    let separateAudio = false;
    let variant = null;
    let isSegment = false;
    for (const l of lines) {
      if (!l) continue;
      if (l.startsWith('#EXT-X-STREAM-INF:')) variant = attrs(l);
      else if (l.startsWith('#EXT-X-MEDIA:')) {
        const a = attrs(l);
        if (a.TYPE === 'AUDIO' && a.URI) separateAudio = true;
      } else if (l.startsWith('#EXT-X-MAP:')) map = abs(attrs(l).URI);
      else if (l.startsWith('#EXT-X-KEY:')) encrypted = encrypted || attrs(l).METHOD !== 'NONE';
      else if (l.startsWith('#EXT-X-ENDLIST')) ended = true;
      else if (l.startsWith('#EXTINF:')) isSegment = true;
      else if (!l.startsWith('#')) {
        if (variant) {
          const res = /(\d+)x(\d+)/.exec(variant.RESOLUTION || '');
          variants.push({ bandwidth: Number(variant.BANDWIDTH) || 0, width: res ? Number(res[1]) : 0, height: res ? Number(res[2]) : 0, uri: abs(l) });
        } else if (isSegment) segments.push({ uri: abs(l) });
        variant = null;
        isSegment = false;
      }
    }
    return { variants, segments, map, encrypted, ended, separateAudio };
  }

  const flavorIdFromUrl = (u) => (/\/flavorIds?\/(\w+)/i.exec(u || '') || [])[1] || '';

  const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|flv|wmv|avi|mpg|mpeg)$/i;

  function extFor(type, isMp4) {
    if (/quicktime/.test(type)) return 'mov';
    if (isMp4 || /mp4/.test(type)) return 'mp4';
    if (/webm/.test(type)) return 'webm';
    if (/matroska/.test(type)) return 'mkv';
    if (/x-flv/.test(type)) return 'flv';
    if (/x-ms-wmv/.test(type)) return 'wmv';
    if (/x-msvideo/.test(type)) return 'avi';
    return 'mp4';
  }

  // Fetch only the first bytes of a link, to learn whether it works, how big the
  // file is and what the server calls it. Returns null if it is not a video.
  async function probeUrl(url) {
    const ctl = new AbortController();
    try {
      const r = await fetch(url, { headers: { Range: 'bytes=0-15' }, cache: 'no-store', credentials: 'omit', signal: ctl.signal });
      if (!r.ok || !r.body) return null;
      const { value: head = new Uint8Array() } = await r.body.getReader().read();
      const type = (r.headers.get('content-type') || '').split(';')[0].trim();
      const isMp4 = String.fromCharCode(...head.slice(4, 8)) === 'ftyp';
      if (!isMp4 && !/^video\//.test(type)) return null;
      const range = /\/(\d+)$/.exec(r.headers.get('content-range') || '');
      const size = Number(range ? range[1] : r.status === 200 && r.headers.get('content-length')) || 0;
      const name = (/filename="([^"]+)"/i.exec(r.headers.get('content-disposition') || '') || [])[1] || '';
      return { url, size, ext: extFor(type, isMp4), isMp4, serverNamed: VIDEO_EXT.test(name) };
    } catch (e) {
      return null;
    } finally {
      ctl.abort(); // a server that ignores Range would otherwise send the whole file
    }
  }

  // Read the video width and height from an MP4's track header (tkhd) box.
  function findDimensions(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let best = null;
    for (let i = 0; i + 100 < bytes.length; i++) {
      if (bytes[i] !== 0x74 || view.getUint32(i) !== 0x746b6864) continue; // "tkhd"
      const at = i + 4 + (bytes[i + 4] === 1 ? 88 : 76);
      const width = view.getUint16(at);
      const height = view.getUint16(at + 4);
      if (width && height && width < 10000 && height < 10000 && (!best || height > best.height)) best = { width, height };
    }
    return best;
  }

  // The header box is at the start of the file or at the end.
  async function probeDimensions(url, size) {
    const MB = 1048576;
    const ranges = ['bytes=0-' + (MB - 1)];
    if (size > MB) ranges.push(`bytes=${Math.max(MB, size - 6 * MB)}-${size - 1}`);
    for (const Range of ranges) {
      try {
        const r = await fetch(url, { headers: { Range }, cache: 'no-store', credentials: 'omit' });
        if (r.status !== 206) return null;
        const d = findDimensions(new Uint8Array(await r.arrayBuffer()));
        if (d) return d;
      } catch (e) {
        /* try the next range */
      }
    }
    return null;
  }

  // Build the list of downloadable qualities for one video.
  async function resolveVideo(v) {
    if (v.live) throw new Error('This is a live stream. Try again when the recording is available.');
    if (v.drm) throw new Error('This video is DRM-protected, so it cannot be saved.');
    const known = [...v.progressive.map((p) => p.url), ...v.manifests][0];
    if (!known) throw new Error('Could not read the video address from the player.');
    const ref = parseManifestUrl(known);
    const partnerId = v.partnerId || ref.partnerId;
    if (!/^\d+$/.test(partnerId)) throw new Error('Could not find the Kaltura partner ID.');

    // Always stay on the server the page itself uses: the session key (ks) must
    // not go anywhere else.
    const ks = v.ks || ref.ks;
    const ksPart = ks ? '/ks/' + encodeURIComponent(ks) : '';
    const root = `${ref.origin}/p/${partnerId}/sp/${partnerId}00/playManifest/entryId/${v.entryId}/protocol/https`;

    const flavors = new Map(); // flavor ID (or stream URL) -> option
    for (const p of v.progressive) {
      const id = flavorIdFromUrl(p.url);
      if (id && !flavors.has(id)) flavors.set(id, { id, width: p.width, height: p.height, bandwidth: p.bandwidth, playUrl: p.url });
    }

    // Playlists list the qualities with their resolution. Different playlist URLs
    // can list different ones (the player's own URLs name specific flavors), so
    // read several and merge them.
    const byPath = new Map(v.manifests.filter((u) => /applehttp|\.m3u8/i.test(u)).map((u) => [u.split('?')[0], u]));
    const playlists = [...[...byPath.values()].slice(0, 3), `${root}/format/applehttp${ksPart}/a.m3u8`];
    await Promise.all(
      playlists.map(async (u) => {
        try {
          const r = await fetch(u, { cache: 'no-store', credentials: 'omit' });
          if (!r.ok) return;
          const master = parseM3U8(await r.text(), r.url);
          for (const vr of master.variants) {
            const id = flavorIdFromUrl(vr.uri);
            const key = id || vr.uri.split('?')[0];
            const cur = flavors.get(key) || { id, width: vr.width, height: vr.height, bandwidth: vr.bandwidth };
            cur.height = cur.height || vr.height;
            cur.width = cur.width || vr.width;
            // Joining segments would lose the sound if audio is a separate stream.
            if (!master.separateAudio) cur.hlsUrl = vr.uri;
            flavors.set(key, cur);
          }
        } catch (e) {
          /* skip this playlist */
        }
      })
    );

    // For each quality use the first link that works: Kaltura's download link, the
    // plain MP4 link, or as a last resort the segments.
    const [options, source] = await Promise.all([
      Promise.all(
        [...flavors.values()].map(async (f) => {
          const file =
            f.id &&
            ((await probeUrl(`${root}/format/download/flavorIds/${f.id}${ksPart}`)) ||
              (await probeUrl(f.playUrl || `${root}/format/url/flavorIds/${f.id}${ksPart}/a.mp4`)));
          if (file) return { ...f, ...file, kind: 'file' };
          return f.hlsUrl ? { ...f, kind: 'hls', ext: 'ts' } : null;
        })
      ),
      probeUrl(`${root}/format/download/flavorParamIds/0${ksPart}`),
    ]);

    const list = options.filter(Boolean);
    list.sort((a, b) => b.height - a.height || (b.size || 0) - (a.size || 0) || b.bandwidth - a.bandwidth);
    if (source) {
      const size = source.isMp4 ? await probeDimensions(source.url, source.size) : null;
      list.push({ width: 0, height: 0, ...source, ...size, kind: 'source' });
    }
    if (!list.length) throw new Error('No downloadable quality was found. Reload the page and try again.');
    return { entryId: v.entryId, title: v.title || v.pageTitle || v.entryId, duration: v.duration, options: list };
  }

  return { probePage, mergeProbeResults, parseManifestUrl, parseM3U8, findDimensions, resolveVideo };
})();
