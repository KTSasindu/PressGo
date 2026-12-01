// Two visible feeds (page and bell) use about 30 reads per 15-minute API window.
let resumeAt = 0;

export function deferPolling(retryAfter) {
  const seconds = Number(retryAfter);
  resumeAt = Math.max(resumeAt, Date.now() + (seconds > 0 ? seconds : 60) * 1000);
}

export function pollWhileVisible(refresh) {
  let pending = false;
  const timer = setInterval(async () => {
    if (document.hidden || pending || Date.now() < resumeAt) return;
    pending = true;
    try {
      await refresh();
    } finally {
      pending = false;
    }
  }, 60000);
  return () => clearInterval(timer);
}
