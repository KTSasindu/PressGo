import assert from "node:assert/strict";
import test from "node:test";
import { deferPolling, pollWhileVisible } from "../src/utils/polling.js";

test("polls visible pages once per minute, skips concurrent reads and respects Retry-After", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 0 });
  globalThis.document = { hidden: true };
  let calls = 0;
  let finish;
  const stop = pollWhileVisible(() => {
    calls++;
    return new Promise(resolve => { finish = resolve; });
  });
  try {
    t.mock.timers.tick(60000);
    assert.equal(calls, 0);
    document.hidden = false;
    t.mock.timers.tick(60000);
    t.mock.timers.tick(60000);
    assert.equal(calls, 1);
    finish();
    await Promise.resolve();
    deferPolling("120");
    t.mock.timers.tick(60000);
    assert.equal(calls, 1);
    t.mock.timers.tick(60000);
    assert.equal(calls, 2);
    finish();
    await Promise.resolve();
    stop();
    t.mock.timers.tick(60000);
    assert.equal(calls, 2);
  } finally {
    stop();
    delete globalThis.document;
  }
});
