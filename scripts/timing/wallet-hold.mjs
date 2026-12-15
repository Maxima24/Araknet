// node wallet-hold.mjs <origin> <cdpPort> [minutes] — with the profile of a test wallet that has a
// channel open: measure the reconnect, hold the channel open, buy 10 answers, then close.
import { connect } from "./cdp.mjs";
const [site, port, holdMin] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4] || 10)];
const c = await connect(port);
const say = (s) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${s}`);
await c.send("Page.enable"); await c.send("Runtime.enable");
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
const has = (t) => `document.body.innerText.includes(${JSON.stringify(t)})`;
const clickButton = (s) => c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim().startsWith(${JSON.stringify(s)})&&!e.disabled);if(!b)return false;b.click();return true})()`);
const connected = `(()=>{const t=document.querySelector('.walletstrip')?.innerText||"";return t.includes("connected")&&!t.includes("connecting")})()`;
let t0 = Date.now();
await c.send("Page.navigate", { url: site + "/wallet" });
await c.waitFor(has("Your node"), 90_000);
const nodeShown = (Date.now() - t0) / 1000;
await c.waitFor(connected, 120_000);
say(`returning to /wallet with a channel open: node shown ${nodeShown.toFixed(1)} s, connected to Araknet ${((Date.now() - t0) / 1000).toFixed(1)} s after navigating`);
await c.waitFor(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim().startsWith("10 answers")&&!b.disabled)`, 120_000);
say(`ready to buy ${((Date.now() - t0) / 1000).toFixed(1)} s after navigating`);
const end = Date.now() + holdMin * 60_000;
let checks = 0, drops = 0, stalls = 0;
while (Date.now() < end) {
  await c.sleep(30_000);
  checks++;
  if (!(await c.evaluate(connected).catch(() => false))) drops++;
  if (await c.evaluate(`!!document.querySelector('.walletstall')`).catch(() => false)) stalls++;
}
say(`held ${holdMin} min: ${checks} checks, not connected in ${drops}, Reconnect offered in ${stalls}`);
t0 = Date.now();
if (!(await clickButton("10 answers"))) throw new Error("no enabled 10-answer button after the hold");
await c.waitFor(`document.querySelector('.walletstatus')?.innerText.startsWith("Paid") || !!document.querySelector('.walleterror')`, 60_000);
const err = await c.evaluate(`document.querySelector('.walleterror')?.innerText || ""`);
say(err ? `buy after the hold FAILED: ${err}` : `bought 10 answers after the hold in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
t0 = Date.now();
await clickButton("Close the channel"); await c.sleep(400); await clickButton("Yes, close it");
await c.waitFor(`${has("Closing the channel")} || ${has("Ready to open a channel")}`, 120_000);
say(`close started ${((Date.now() - t0) / 1000).toFixed(1)} s after the click`);
await c.waitFor(has("Ready to open a channel"), 300_000).catch(() => say("page not back to 'Ready to open a channel' within 5 min"));
say(`page shows "Ready to open a channel" ${((Date.now() - t0) / 1000).toFixed(0)} s after the click; balance line: ${await c.evaluate(`(document.querySelector('.walletstrip')?.innerText||"").replace(/\\s+/g," ").slice(0,160)`)}`);
process.exit(0);
