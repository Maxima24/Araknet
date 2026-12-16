// node youtube-shots.mjs <origin> <cdpPort> <screenshotDir> — what the side panel does with the
// YouTube links an answer may hold: a made-up video, a search, a channel, a real video. For the
// made-up video and the search it also picks the first video in the list (it should play in the
// panel) and goes back (the list should return). Chrome as in README.md, with
// --autoplay-policy=no-user-gesture-required so headless Chrome lets the picked video start.
import { connect } from "./cdp.mjs";
const [origin, port, outDir] = process.argv.slice(2);
const c = await connect(Number(port));
await c.send("Page.enable"); await c.send("Runtime.enable");
await c.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
const LINKS = [
  ["Fiber network explained", "https://www.youtube.com/watch?v=xXxFakeId12"],
  ["Fiber network videos", "https://www.youtube.com/results?search_query=nervos+fiber+network"],
  ["The Nervos channel", "https://www.youtube.com/@NervosNetwork"],
  ["Big Buck Bunny", "https://www.youtube.com/watch?v=aqz-KE-bpKQ"],
];
await c.send("Page.navigate", { url: origin + "/chat" });
await c.waitFor(`document.readyState==="complete" && !!localStorage.getItem("araknetUser")`, 60000);
const user = await c.evaluate(`localStorage.getItem("araknetUser")`);
const answer = "Here are some videos:\n\n" + LINKS.map(([n, u]) => `- [${n}](${u})`).join("\n");
const chat = { id: "yt-shots", title: "Video links", sessionId: user + ".ytshots", nextN: 2, createdAt: Date.now(), turns: [{ n: 1, q: "Show me videos about Fiber", a: answer, at: Date.now(), settledAt: Date.now() }] };
await c.evaluate(`localStorage.setItem("araknetChats", ${JSON.stringify(JSON.stringify({ chats: [chat] }))})`);
await c.send("Page.reload");
await c.sleep(1500);
await c.waitFor(`[...document.querySelectorAll("button,a")].some(b=>b.textContent.trim()==="Video links")`, 30000);
await c.evaluate(`[...document.querySelectorAll("button,a")].find(b=>b.textContent.trim()==="Video links").click()`);
await c.waitFor(`!!document.querySelector('a.mdlink')`, 20000);
const state = `(()=>{const q=(s)=>document.querySelector(s);return {title:(q(".vw-title")?.textContent||"").trim(), hint:(q(".vw-hint p")?.textContent||"").trim().slice(0,160), videos:document.querySelectorAll(".vw-video").length, firstVideo:(q(".vw-video-title")?.textContent||"").slice(0,60), player:(q(".vw-body iframe")?.getAttribute("src")||"").slice(0,80), error:q(".vw-error-line")?.textContent||""}})()`;
let i = 0;
async function shot(name, ms) {
  await c.sleep(ms);
  await c.shot(`${outDir}/${String(++i).padStart(2, "0")}-${name}.png`);
  console.log(JSON.stringify({ step: name, ...(await c.evaluate(state)) }));
}
const clickLink = (href) => c.evaluate(`document.querySelector('a.mdlink[href="${href}"]').click()`);
await clickLink(LINKS[0][1]);
await shot("made-up-video", 6000);
await c.evaluate(`document.querySelector(".vw-video")?.click()`);
await shot("made-up-video-picked-first-match", 7000);
await c.evaluate(`document.querySelector('.vw-btn[aria-label="Back"]').click()`);
await shot("made-up-video-back-to-matches", 2000);
await clickLink(LINKS[1][1]);
await shot("search", 5000);
await c.evaluate(`document.querySelector(".vw-video")?.click()`);
await shot("search-picked-first", 7000);
await clickLink(LINKS[2][1]);
await shot("channel", 5000);
await clickLink(LINKS[3][1]);
await shot("real-video", 6000);
process.exit(0);
