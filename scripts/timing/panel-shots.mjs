// node panel-shots.mjs <origin> <cdpPort> <screenshotDir> [linksJson] — puts a saved chat whose answer links
// the kinds the side panel learned on Dec 16, clicks each, and screenshots what the panel shows.
// A site that turns the reader away is shot twice: while it waits for the Internet Archive, then
// with the copy. Chrome as in README.md (headless, --remote-debugging-port, a fresh profile).
import { connect } from "./cdp.mjs";
const [origin, port, outDir] = process.argv.slice(2);
const c = await connect(Number(port));
await c.send("Page.enable"); await c.send("Runtime.enable");
await c.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
// optional 4th argument: a JSON list of [name, url, [shot times in ms]] to use instead
const LINKS = process.argv[5] ? JSON.parse(process.argv[5]) : [
  // pick a refused site the server hasn't fetched in the last 10 minutes, or the copy is cached
  ["StackOverflow", "https://stackoverflow.com/questions/11227809/why-is-processing-a-sorted-array-faster-than-processing-an-unsorted-array", [4000, 16000]],
  ["A CSV file", "https://people.sc.fsu.edu/~jburkardt/data/csv/addresses.csv", [5000]],
  ["A Word file", "https://filesamples.com/samples/document/docx/sample1.docx", [8000]],
  ["A TikTok", "https://www.tiktok.com/@tiktok/video/7106594312292453675", [7000]],
  ["Uniswap", "https://app.uniswap.org/", [4000]],
];
await c.send("Page.navigate", { url: origin + "/chat" });
await c.waitFor(`document.readyState==="complete" && !!localStorage.getItem("araknetUser")`, 60000);
const user = await c.evaluate(`localStorage.getItem("araknetUser")`);
const answer = "Here are the links:\n\n" + LINKS.map(([n, u]) => `- [${n}](${u})`).join("\n");
const chat = { id: "panel-shots", title: "Links test", sessionId: user + ".panelshots", nextN: 2, createdAt: Date.now(), turns: [{ n: 1, q: "Show me some links", a: answer, at: Date.now(), settledAt: Date.now() }] };
await c.evaluate(`localStorage.setItem("araknetChats", ${JSON.stringify(JSON.stringify({ chats: [chat] }))})`);
await c.send("Page.reload");
await c.sleep(1500);
await c.waitFor(`[...document.querySelectorAll("button,a")].some(b=>b.textContent.trim()==="Links test")`, 30000);
await c.evaluate(`[...document.querySelectorAll("button,a")].find(b=>b.textContent.trim()==="Links test").click()`);
await c.waitFor(`!!document.querySelector('a.mdlink')`, 20000);
const state = `(()=>{const q=(s)=>document.querySelector(s);return {hint:(q(".vw-hint p")?.textContent||"").trim().slice(0,140), error:q(".vw-error-line")?.textContent||"", frames:[...document.querySelectorAll(".vw-body iframe")].map(f=>(f.getAttribute("src")||"reader").slice(0,70)), table:!!q(".vw-table"), card:(q(".vw-card h3,.vw-card-title")?.textContent||"").trim().slice(0,60)}})()`;
let i = 0;
for (const [name, href, waits] of LINKS) {
  const t0 = Date.now();
  await c.evaluate(`document.querySelector('a.mdlink[href="${href}"]').click()`);
  for (const at of waits) {
    await c.sleep(Math.max(0, at - (Date.now() - t0)));
    const file = `${outDir}/${String(++i).padStart(2, "0")}-${name.replace(/\W+/g, "-").toLowerCase()}-${Math.round(at / 1000)}s.png`;
    await c.shot(file);
    console.log(JSON.stringify({ link: name, atMs: Date.now() - t0, ...(await c.evaluate(state)) }));
  }
}
process.exit(0);
