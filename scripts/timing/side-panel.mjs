// node side-panel.mjs <origin> <cdpPort> <screenshotDir> — puts a saved chat whose answer lists
// links of every kind, clicks each one, and reports what the side panel shows 12 s later. Then it
// silences one live site to check Reader stands in, and leaves /wallet to check isolation is left.
// Start Chrome with --disable-features=IsolateOrigins,site-per-process so the silencing reaches frames.
import { connect } from "./cdp.mjs";
const [origin, port, outDir] = process.argv.slice(2);
const c = await connect(Number(port));
await c.send("Page.enable"); await c.send("Runtime.enable"); await c.send("Network.enable"); await c.send("Network.setCacheDisabled", { cacheDisabled: true });
const LINKS = [
  ["Indiginews", "https://indiginews.com/"],
  ["A video", "https://www.youtube.com/watch?v=aqz-KE-bpKQ"],
  ["NYT", "https://www.nytimes.com/"],
  ["Guardian", "https://www.theguardian.com/world"],
  ["A picture", "https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.jpg"],
  ["An MP4", "https://www.w3schools.com/html/mov_bbb.mp4"],
  ["A PDF", "https://arxiv.org/pdf/1706.03762"],
  ["GitHub", "https://github.com/nervosnetwork/fiber"],
  ["BBC", "https://www.bbc.com/news"],
  ["Wikipedia", "https://en.wikipedia.org/wiki/Indigenous_peoples"],
  ["CNN", "https://www.cnn.com/"],
  ["Reddit", "https://www.reddit.com/r/worldnews/"],
  ["Detik", "https://news.detik.com/"],
];
await c.send("Page.navigate", { url: origin + "/chat" });
await c.waitFor(`document.readyState==="complete" && !!localStorage.getItem("araknetUser")`, 60000);
const user = await c.evaluate(`localStorage.getItem("araknetUser")`);
const answer = "Here are the links:\n\n" + LINKS.map(([n, u]) => `- [${n}](${u})`).join("\n");
const chat = { id: "panel-test", title: "Links test", sessionId: user + ".paneltest", nextN: 2, createdAt: Date.now(), turns: [{ n: 1, q: "Show me some links", a: answer, at: Date.now(), settledAt: Date.now() }] };
await c.evaluate(`localStorage.setItem("araknetChats", ${JSON.stringify(JSON.stringify({ chats: [chat] }))})`);
await c.send("Page.reload");
await c.sleep(1500);
await c.waitFor(`[...document.querySelectorAll("button,a")].some(b=>b.textContent.trim()==="Links test")`, 30000);
await c.evaluate(`[...document.querySelectorAll("button,a")].find(b=>b.textContent.trim()==="Links test").click()`);
await c.waitFor(`!!document.querySelector('a.mdlink[href="https://github.com/nervosnetwork/fiber"]')`, 20000);
const state = `(()=>{const q=(s)=>document.querySelector(s);const frames=[...document.querySelectorAll(".vw-body iframe")].map(f=>(f.getAttribute("src")||(f.srcdoc?"reader":"?")).slice(0,60)+(f.style.display==="none"?" (hidden)":""));
 return {panelTitle:(q(".vw-head h2,.vw-title")?.textContent||"").trim().slice(0,50), frames, error:q(".vw-error-line")?.textContent||"", hint:q(".vw-hint p")?.textContent||"", img:!!q(".vw-media img"), imgLoaded:!!q(".vw-media img")?.naturalWidth, video:!!q(".vw-media video"), pdfCanvas:document.querySelectorAll(".vw-body canvas").length, isolated:self.crossOriginIsolated}})()`;
let i = 0;
async function openLink(name, waitMs = 12000) {
  const href = LINKS.find(([n]) => n === name)[1];
  await c.evaluate(`document.querySelector('a.mdlink[href="${href}"]').click()`);
  await c.sleep(waitMs);
  const s = await c.evaluate(state);
  const file = `${outDir}/${String(++i).padStart(2, "0")}-${name.replace(/\W+/g, "-").toLowerCase()}.png`;
  await c.shot(file);
  console.log(JSON.stringify({ link: name, ...s }));
}
for (const [name] of LINKS) {
  await openLink(name);
  const here = await c.evaluate(`!![...document.querySelectorAll(".vw-error button")].find(b=>b.textContent.trim()==="Show the site here")`);
  if (here) {
    await c.evaluate(`[...document.querySelectorAll(".vw-error button")].find(b=>b.textContent.trim()==="Show the site here").click()`);
    await c.sleep(9000);
    const s = await c.evaluate(state);
    await c.shot(`${outDir}/${String(++i).padStart(2, "0")}-${name.toLowerCase()}-shown-here.png`);
    console.log(JSON.stringify({ link: name + " → Show the site here", ...s }));
  }
}

// the live site never answers: Reader should stand in by itself
await c.send("Fetch.enable", { patterns: [{ urlPattern: "*indiginews.com*", resourceType: "Document" }] });
c.on((m) => { if (m.method === "Fetch.requestPaused") {/* never answered: the frame stays silent */} });
console.log("-- indiginews again, with the live site silenced --");
await openLink("Indiginews", 11000);
await c.send("Fetch.disable");

// leaving /wallet must leave cross-origin isolation behind
await c.send("Page.navigate", { url: origin + "/wallet" });
await c.waitFor(`document.readyState==="complete" && self.crossOriginIsolated && [...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Activity")`, 60000);
await c.evaluate(`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Activity").click()`);
await c.sleep(4000);
console.log(JSON.stringify({ afterLeavingWallet: await c.evaluate(`({path:location.pathname, isolated:self.crossOriginIsolated, reloads:performance.getEntriesByType("navigation")[0]?.type})`) }));
process.exit(0);
