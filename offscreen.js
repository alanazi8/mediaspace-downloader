// Offscreen document (Chrome and Brave only): runs the segment joiner.

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.target !== 'offscreen') return false;
  if (msg.type === 'hls-start') SEGMENTS.run(msg.job, (m) => chrome.runtime.sendMessage(m));
  if (msg.type === 'hls-cancel') SEGMENTS.cancel(msg.jobId);
  if (msg.type === 'revoke') SEGMENTS.revoke(msg.blobUrl);
  return false;
});
