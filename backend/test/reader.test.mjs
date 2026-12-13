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
