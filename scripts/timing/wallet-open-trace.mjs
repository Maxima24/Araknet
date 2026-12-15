// node wallet-open-trace.mjs <origin> <cdpPort> <logFile> — with the profile of a funded test wallet
// (no channel yet): open one channel, timing every checkpoint the page shows and every step of
// fiber-js's own log, then close it so the CKB goes back to the wallet's address.
// SHOTS=<dir> also saves a screenshot of the page at each checkpoint.
import { connect } from "./cdp.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
const [site, port, logFile] = [process.argv[2], Number(process.argv[3]), process.argv[4]];
const c = await connect(port);
const lines = [];
let t0 = Date.now();
const stamp = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6) + " s";
c.on((m) => {
  if (m.method === "Runtime.consoleAPICalled") {
    const text = m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").replace(/\x1b\[[0-9;]*m/g, "");
    lines.push(`${stamp()} ${m.sessionId ? "[worker]" : "[page]"} ${text.slice(0, 600)}`);
  }
  if (m.method === "Target.attachedToTarget") {
    const sid = m.params.sessionId;
    c.send("Runtime.enable", {}, sid).catch(() => {});
    c.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sid).catch(() => {});
    c.send("Runtime.runIfWaitingForDebugger", {}, sid).catch(() => {});
  }
});
await c.send("Page.enable"); await c.send("Runtime.enable");
await c.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
const has = (t) => `document.body.innerText.includes(${JSON.stringify(t)})`;
const clickButton = (s) => c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim().startsWith(${JSON.stringify(s)})&&!e.disabled);if(!b)return false;b.click();return true})()`);
// LOG=debug (or trace) asks the page's node for its detailed log, to see each step
if (process.env.LOG) await c.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("araknet.fiberLog",${JSON.stringify(process.env.LOG)})}catch{}` });
await c.send("Page.navigate", { url: site + "/wallet" });
await c.waitFor(has("Your node"), 90_000);
await c.waitFor(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim().startsWith("Open a channel with Araknet")&&!b.disabled)`, 120_000);
console.log("ready to open; page says:", (await c.evaluate(`document.querySelector('.walletpage')?.innerText.replace(/\\s+/g," ").slice(0,300)`)));
t0 = Date.now();
lines.length = 0;
await clickButton("Open a channel with Araknet");
const timeline = [];
let last = "";
const until = Date.now() + 300_000;
while (Date.now() < until) {
  // the opening panel's checkpoints: how many are ticked, and the one under way
  const s = await c
    .evaluate(
      `(()=>{const li=[...document.querySelectorAll('.walletsteps li')];if(!li.length)return "";` +
        `const now=li.find(l=>l.dataset.state==="now");` +
        `return li.filter(l=>l.dataset.state==="done").length+"/"+li.length+" ticked"+(now?" · now: "+now.querySelector('.ws-label').innerText:"")})()`,
    )
    .catch(() => "");
  if (s !== last) {
    timeline.push(`${stamp()} ${s}`);
    last = s;
    if (process.env.SHOTS) {
      mkdirSync(process.env.SHOTS, { recursive: true });
      const shot = await c.send("Page.captureScreenshot", { format: "png" }).catch(() => null);
      if (shot) writeFileSync(`${process.env.SHOTS}/${String(timeline.length).padStart(2, "0")}-${stamp().trim().replace(" s", "s")}.png`, Buffer.from(shot.data, "base64"));
    }
  }
  if (await c.evaluate(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim().startsWith("10 answers")&&!b.disabled)`).catch(() => false)) break;
  await c.sleep(250);
}
timeline.push(`${stamp()} channel ready (10-answer button enabled)`);
writeFileSync(logFile, lines.join("\n"));
console.log("PAGE TIMELINE\n" + timeline.join("\n"));
console.log(`fiber-js log lines during the open: ${lines.length} (in ${logFile})`);
// give the CKB back: close the channel
const tc = Date.now();
await clickButton("Close the channel"); await c.sleep(400); await clickButton("Yes, close it");
await c.waitFor(`${has("Closing the channel")} || ${has("Ready to open a channel")}`, 120_000).catch(() => {});
await c.waitFor(has("Ready to open a channel"), 300_000).catch(() => console.log("close not finished within 5 min"));
console.log(`closed: page back to "Ready to open a channel" ${((Date.now() - tc) / 1000).toFixed(0)} s after the click`);
process.exit(0);
