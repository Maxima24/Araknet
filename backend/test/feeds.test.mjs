// Sites that show servers a bot check but publish their content openly: which addresses go to
// which open copy, and what is read out of it. Small hand-written answers; no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { feedListing, mediumFeed, mediumResult, npmPackage, npmText, parseFeed, stackArticle, stackQuestion } from "../src/feeds.js";

test("Stack Exchange questions on every site go to the API; other pages don't", () => {
  assert.match(stackQuestion("https://stackoverflow.com/questions/927358/how-do-i-undo").question, /questions\/927358\?site=stackoverflow&filter=withbody$/);
  assert.equal(stackQuestion("https://unix.stackexchange.com/q/4126").site, "unix");
  assert.equal(stackQuestion("https://askubuntu.com/questions/12/x").siteName, "Ask Ubuntu");
  for (const u of ["https://stackoverflow.com/tags", "https://meta.stackexchange.com/questions/1", "https://evil.com/questions/1", "https://stackoverflow.com/questions/abc"])
    assert.equal(stackQuestion(u), null, u);
});

test("a question and its answers become one article, with who wrote what and the licence", () => {
  const se = stackQuestion("https://stackoverflow.com/questions/1/x");
  const q = JSON.stringify({ items: [{ title: "How do I &quot;undo&quot;?", body: "<p>Help</p>", score: 5, answer_count: 3, tags: ["git"], owner: { display_name: "Ann &amp; Bo" }, content_license: "CC BY-SA 4.0" }] });
  const a = JSON.stringify({ items: [{ body: "<p>Use reset</p>", score: 9, is_accepted: true, owner: { display_name: "Cy<script>" } }] });
  const art = stackArticle(q, a, se);
  assert.equal(art.title, 'How do I "undo"?');
  assert.equal(art.byline, "Ann & Bo");
  assert.match(art.contentHtml, /Accepted answer by Cy&lt;script&gt; · 9 votes/);
  assert.match(art.contentHtml, /2 more answers on the site/);
  assert.match(art.contentHtml, /CC BY-SA 4\.0/);
  assert.match(art.text, /Use reset/);
  assert.equal(stackArticle('{"items":[]}', a, se), null);
});

test("npm package pages, scoped or not, and the package as Markdown", () => {
  const p = npmPackage("https://www.npmjs.com/package/@nervosnetwork/ckb-sdk-core/v/0.1.0");
  assert.equal(p.name, "@nervosnetwork/ckb-sdk-core");
  assert.equal(p.meta, "https://registry.npmjs.org/@nervosnetwork%2fckb-sdk-core/latest");
  assert.equal(npmPackage("https://www.npmjs.com/search?q=x"), null);
  const md = npmText(JSON.stringify({ name: "react", version: "19.0.0", description: "UI", license: "MIT", repository: { url: "git+https://github.com/facebook/react.git" } }), "# React", p);
  assert.equal(md.title, "react 19.0.0 · npm");
  assert.match(md.body, /\[Repository\]\(https:\/\/github\.com\/facebook\/react\)/);
  assert.match(md.body, /npm install react/);
  assert.match(md.body, /# React$/);
});

const rss = `<?xml version="1.0"?><rss xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Stories by V</title>
<item><title><![CDATA[ERC 4337 &amp; more]]></title><link>https://medium.com/infinitism/erc-4337-d75c9d94dc4a?source=rss-1</link><guid>https://medium.com/p/d75c9d94dc4a</guid><dc:creator>V</dc:creator><pubDate>Fri, 30 Sep 2022 10:00:00 GMT</pubDate><category>ethereum</category><content:encoded><![CDATA[<p><img src="https://cdn-images-1.medium.com/x.png"></p><p>Full text</p>]]></content:encoded></item>
<item><title>Bad</title><link>javascript:alert(1)</link></item></channel></rss>`;

test("Medium: tags, people and publications are feeds; a post is found in its feed", () => {
  assert.deepEqual(mediumFeed("https://medium.com/tag/blockchain"), { feed: "https://medium.com/feed/tag/blockchain", post: null });
  assert.deepEqual(mediumFeed("https://medium.com/@v/erc-4337-d75c9d94dc4a"), { feed: "https://medium.com/feed/@v", post: "d75c9d94dc4a" });
  assert.deepEqual(mediumFeed("https://alice.medium.com/a-post-0123456789ab"), { feed: "https://alice.medium.com/feed", post: "0123456789ab" });
  assert.equal(mediumFeed("https://medium.com/search?q=x"), null);
  const post = mediumResult(rss, { post: "d75c9d94dc4a" }, "u");
  assert.equal(post.kind, "article");
  assert.equal(post.byline, "V");
  assert.match(post.text, /Full text/);
  assert.equal(mediumResult(rss, { post: "ffffffffffff" }, "u"), null); // older than the feed
  const list = mediumResult(rss, { post: null }, "https://medium.com/@v");
  assert.equal(list.items.length, 1);
  assert.deepEqual(list.items[0], {
    title: "ERC 4337 & more", url: "https://medium.com/infinitism/erc-4337-d75c9d94dc4a",
    image: "https://cdn-images-1.medium.com/x.png", by: "V", facts: ["30 Sept 2022"], tags: ["ethereum"], state: "",
  });
});

test("Atom feeds read too; anything else isn't a feed", () => {
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Blog</title><entry><title>Post one</title><link rel="alternate" href="https://b.org/1"/><id>1</id><author><name>Al</name></author><updated>2026-12-01T00:00:00Z</updated></entry></feed>`;
  const f = parseFeed(atom);
  assert.equal(f.title, "Blog");
  assert.equal(feedListing(f, "https://b.org/feed", "b.org").items[0].url, "https://b.org/1");
  assert.equal(parseFeed("<html><body>hi</body></html>"), null);
});
