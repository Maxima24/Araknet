// The side-panel reader fetches URLs that come from users and model answers, so the server
// must never be talked into reaching its own machine or private networks (our Fiber nodes'
// RPC listens on 127.0.0.1), and nothing a page contains may run in Araknet's origin.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as reader from "../src/reader.js";

const refused = (fn) => assert.throws(fn, (e) => e instanceof reader.ReaderRefusal);

test("worst case: loopback, private, link-local and disguised local addresses are refused", () => {
  for (const u of [
    "http://127.0.0.1:8227/", "http://127.0.0.1/", "http://[::1]/", "http://10.0.0.5/", "http://192.168.1.1/",
    "http://172.16.0.1/", "http://169.254.169.254/latest/meta-data/", "http://100.64.0.1/", "http://0.0.0.0/",
    "http://2130706433/", "http://0x7f.0.0.1/", "http://127.1/", "http://[::ffff:127.0.0.1]/", "http://[fe80::1]/",
  ]) refused(() => reader.checkUrl(u));
});

test("worst case: only http(s) on standard ports, never credentials", () => {
  for (const u of [
    "file:///etc/passwd", "javascript:alert(1)", "data:text/html,<b>x</b>", "ftp://example.org/x",
    "https://user:pass@example.org/", "https://example.org:8227/", "http://example.org:22/", "not a url", "",
  ]) refused(() => reader.checkUrl(u));
  assert.equal(reader.checkUrl("https://example.org/a#frag").href, "https://example.org/a");
  assert.equal(reader.checkUrl("https://example.org:443/").href, "https://example.org/");
});

test("best case and worst case: address classification, including IPv4 inside IPv6", () => {
  assert.equal(reader.isPublicAddress("1.1.1.1"), true);
  assert.equal(reader.isPublicAddress("2606:4700:4700::1111"), true);
  for (const a of ["127.0.0.1", "::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::10.0.0.1", "fd00::1", "224.0.0.1", "nonsense"])
    assert.equal(reader.isPublicAddress(a), false, a);
});

test("worst case: a host name that resolves to this machine is refused at connect time", async () => {
  await assert.rejects(() => reader.read("http://localhost/"), (e) => e instanceof reader.ReaderRefusal);
});

test("worst case: scripts, handlers, frames, forms and javascript: links never survive sanitizing", () => {
  const html = `<div><p onclick="steal()">Hello <a href="javascript:alert(1)">bad</a> <a href="/rel">rel</a></p>
    <script>alert(1)</script><iframe src="https://evil.example"></iframe><form><input></form>
    <img src="/pic.png" onerror="x()"><img src="data:image/png;base64,AAAA"><style>body{}</style></div>`;
  const out = reader.sanitizeArticle(html, "https://news.example.org/story");
  for (const bad of ["<script", "onclick", "onerror", "<iframe", "<form", "<input", "javascript:", "<style", "data:image"])
    assert.ok(!out.includes(bad), `${bad} survived`);
  assert.ok(out.includes('href="https://news.example.org/rel"'), "relative link made absolute");
  assert.ok(out.includes('referrerpolicy="no-referrer"'), "images don't leak the referrer");
});

test("best case: a readable article is extracted with title and clean content", () => {
  const para = "Fiber settles payments off chain between two parties. ".repeat(12);
  const html = `<!doctype html><html lang="en"><head><title>Channels explained</title></head><body>
    <nav>menu</nav><article><h1>Channels explained</h1><p>${para}</p><p>${para}</p><script>x()</script></article></body></html>`;
  const a = reader.extractArticle(html, "https://docs.example.org/channels");
  assert.match(a.title, /Channels explained/);
  assert.ok(a.contentHtml.includes("Fiber settles payments"));
  assert.ok(!a.contentHtml.includes("<script"));
  assert.equal(a.lang, "en");
});

test("best case and worst case: embedding is detected from the site's own headers", () => {
  assert.equal(reader.framable({}), true);
  assert.equal(reader.framable({ "x-frame-options": "DENY" }), false);
  assert.equal(reader.framable({ "content-security-policy": "default-src 'self'; frame-ancestors 'none'" }), false);
  assert.equal(reader.framable({ "content-security-policy": "frame-ancestors *" }), true);
  assert.equal(reader.framable({ "content-security-policy": "default-src 'self'" }), true);
});

test("best case and worst case: what a link is, from its type or (for a generic type) its name", () => {
  const k = (t, p = "/x") => reader.kindOf(t, p);
  assert.equal(k("text/html"), "html");
  assert.equal(k("application/xhtml+xml"), "html");
  assert.equal(k("application/pdf"), "pdf");
  assert.equal(k("application/octet-stream", "/report.PDF"), "pdf");
  assert.equal(k("image/svg+xml"), "media");
  assert.equal(k("video/mp4"), "media");
  assert.equal(k("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "office");
  assert.equal(k("application/vnd.ms-powerpoint"), "office");
  assert.equal(k("application/octet-stream", "/q3.xlsx"), "office");
  for (const t of ["text/plain", "text/csv", "text/markdown", "application/json", "application/ld+json", "application/rss+xml", "text/x-python"])
    assert.equal(k(t), "text", t);
  assert.equal(k("", "/notes.md"), "text");
  assert.equal(k("application/zip", "/a.zip"), "other");
  assert.equal(k("application/octet-stream", "/setup.exe"), "other"); // never shown as text
});

test("best case: a text file's layout follows its type, then its name", () => {
  assert.equal(reader.textFormat("text/csv"), "csv");
  assert.equal(reader.textFormat("text/plain", "/data.tsv"), "tsv");
  assert.equal(reader.textFormat("application/vnd.api+json"), "json");
  assert.equal(reader.textFormat("text/plain", "/README.md"), "markdown");
  assert.equal(reader.textFormat("text/plain", "/rfc2616.txt"), "plain");
});

test("best case and worst case: a page with no article still gets a card from its meta tags", () => {
  const html = `<html><head><title>Fallback</title>
    <meta content="Swap &amp; earn" property="og:title">
    <meta property="og:description" content="Trade tokens &#8212; fast.">
    <meta property="og:image" content="/img/card.png"><meta property="og:site_name" content="Uniswap"></head><body><div id="root"></div></body></html>`;
  assert.deepEqual(reader.pagePreview(html, "https://app.uniswap.org/"), {
    title: "Swap & earn", description: "Trade tokens — fast.", image: "https://app.uniswap.org/img/card.png", siteName: "Uniswap",
  });
  const bare = reader.pagePreview(`<title> Just a title </title><meta property="og:image" content="javascript:alert(1)">`, "https://www.example.org/a");
  assert.deepEqual(bare, { title: "Just a title", description: "", image: "", siteName: "example.org" });
  assert.equal(reader.pagePreview("<div>nothing here</div>", "https://example.org/"), null);
});

test("best case: an Internet Archive timestamp reads as a date", () => {
  assert.equal(reader.archiveTime("20251103141502"), "2025-11-03T14:15:02Z");
});

test("a bot check sent as an ordinary page is recognised; a page that merely mentions one is not", () => {
  assert.equal(reader.isBotCheck('<html><head><title>Just a moment...</title></head><body><script src="/cdn-cgi/x"></script></body></html>'), true);
  assert.equal(reader.isBotCheck('<html><script src="https://ct.captcha-delivery.com/c.js"></script></html>'), true);
  assert.equal(reader.isBotCheck("<html><title>Access Denied</title><body>Reference #18.abc</body></html>"), true);
  assert.equal(reader.isBotCheck("<html><title>How Cloudflare's 'Just a moment...' page works</title><p>An article.</p></html>"), false);
  assert.equal(reader.isBotCheck(`<title>Just a moment...</title>${"x".repeat(70_000)}`), false); // a big page is a real page
});
