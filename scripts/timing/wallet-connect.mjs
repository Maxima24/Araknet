// node wallet-connect.mjs <origin> <cdpPort> — use a fresh browser profile. Times /wallet's first visit
// (Create → node up → connected to Araknet's node) and a return visit (reload → connected).
import { connect } from "./cdp.mjs";
const [origin, port] = process.argv.slice(2);
const c = await connect(Number(port));
await c.send("Page.enable"); await c.send("Runtime.enable");
const connected = `document.querySelector('.walletstrip')?.innerText.includes("connected") && !document.querySelector('.walletstrip')?.innerText.includes("connecting")`;
let t = Date.now();
await c.send("Page.navigate", { url: origin + "/wallet" });
await c.waitFor(`document.body.innerText.includes("Create a Fiber wallet in this browser")`, 120000);
const pageMs = Date.now() - t;
await c.evaluate(`[...document.querySelectorAll('button')].find(e=>e.textContent.includes("Create a Fiber wallet in this browser")).click()`);
t = Date.now();
await c.waitFor(`document.body.innerText.includes("CKB testnet address")`, 120000);
const upMs = Date.now() - t;
await c.waitFor(connected, 120000);
const firstMs = Date.now() - t;
t = Date.now();
await c.send("Page.reload", {});
await c.waitFor(connected, 120000);
const againMs = Date.now() - t;
console.log(JSON.stringify({ origin, pageReadyS: pageMs / 1000, firstVisit_nodeUpS: upMs / 1000, firstVisit_connectedS: firstMs / 1000, returnVisit_connectedS: againMs / 1000 }));
process.exit(0);
