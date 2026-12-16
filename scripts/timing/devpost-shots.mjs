// node devpost-shots.mjs <origin> <cdpPort> <screenshotDir> — what the side panel does with
// Devpost links, whose pages show servers a bot check: the hackathon list, a filtered search,
// a hackathon the Internet Archive holds, and one it doesn't. From the list it also picks the
// first hackathon, goes back, and shows more. Chrome as in README.md.
import { connect } from "./cdp.mjs";
const [origin, port, outDir] = process.argv.slice(2);
const c = await connect(Number(port));
await c.send("Page.enable"); await c.send("Runtime.enable");
await c.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
const LINKS = [
  ["Hackathons on Devpost", "https://devpost.com/hackathons"],
  ["Open blockchain hackathons", "https://devpost.com/hackathons?search=blockchain&status[]=open&status[]=upcoming"],
  ["Dev Winter of Creativity", "https://devwoc.devpost.com/"],
];
await c.send("Page.navigate", { url: origin + "/chat" });
await c.waitFor(`document.readyState==="complete" && !!localStorage.getItem("araknetUser")`, 60000);
const user = await c.evaluate(`localStorage.getItem("araknetUser")`);
const answer = "Some hackathons:\n\n" + LINKS.map(([n, u]) => `- [${n}](${u})`).join("\n");
const chat = { id: "dp-shots", title: "Devpost links", sessionId: user + ".dpshots", nextN: 2, createdAt: Date.now(), turns: [{ n: 1, q: "Where can I find hackathons?", a: answer, at: Date.now(), settledAt: Date.now() }] };
await c.evaluate(`localStorage.setItem("araknetChats", ${JSON.stringify(JSON.stringify({ chats: [chat] }))})`);
await c.send("Page.reload");
await c.sleep(1500);
await c.waitFor(`[...document.querySelectorAll("button,a")].some(b=>b.textContent.trim()==="Devpost links")`, 30000);
await c.evaluate(`[...document.querySelectorAll("button,a")].find(b=>b.textContent.trim()==="Devpost links").click()`);
await c.waitFor(`!!document.querySelector('a.mdlink')`, 20000);
const state = `(()=>{const q=(s)=>document.querySelector(s);return {title:(q(".vw-title")?.textContent||"").trim().slice(0,80), hint:(q(".vw-hint p")?.textContent||"").trim().slice(0,160), count:(q(".vw-list-count")?.textContent||"").trim(), cards:document.querySelectorAll(".vw-item").length, first:(q(".vw-item-title")?.textContent||"").slice(0,60), firstFacts:(q(".vw-item-facts")?.textContent||"").slice(0,120), frame:!!q(".vw-body iframe"), error:(q(".vw-error-line, .vw-error p")?.textContent||"").slice(0,120)}})()`;
let i = 0;
async function shot(name, ms) {
  const t = Date.now();
  await c.sleep(ms);
  await c.shot(`${outDir}/${String(++i).padStart(2, "0")}-${name}.png`);
  console.log(JSON.stringify({ step: name, afterMs: Date.now() - t, ...(await c.evaluate(state)) }));
}
const clickLink = (href) => c.evaluate(`document.querySelector('a.mdlink[href="${href}"]').click()`);
await clickLink(LINKS[0][1]);
await shot("list", 3000);
await c.evaluate(`document.querySelector("button.vw-item")?.click()`);
await shot("list-picked-first", 16000);
await c.evaluate(`document.querySelector('.vw-btn[aria-label="Back"]').click()`);
await shot("back-to-list", 1500);
await c.evaluate(`[...document.querySelectorAll(".vw-list-more button")].find(b=>b.textContent.trim()==="Show more")?.click()`);
await shot("show-more", 3000);
await clickLink(LINKS[1][1]);
await shot("search", 3000);
await clickLink(LINKS[2][1]);
await shot("no-archive-copy", 9000);
process.exit(0);
