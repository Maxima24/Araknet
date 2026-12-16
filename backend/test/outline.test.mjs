// A page that is a list of links (a front page, a section, a list of events) shown as its
// headlines. Small hand-written pages; no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pageOutline } from "../src/outline.js";

const story = (i, extra = "") =>
  `<article class="card"><img data-src="/img/${i}.jpg" src="data:image/gif;base64,R0lGOD"><h3><a href="/news/${i}">Headline number ${i} about something that happened today</a></h3>${extra}</article>`;

test("headlines in the page body, with their pictures; menus, header and footer left out", () => {
  const html = `<html><body>
    <header><a href="/login">Sign in to your account to read more news today</a></header>
    <nav><a href="/tech">Technology news and all the latest gadgets reviews</a></nav>
    <main>${[1, 2, 3, 4, 5, 6, 7].map((i) => story(i)).join("")}
      <a href="/promo">A sidebar promotion that is long enough to look like a headline</a>
      <a href="https://elsewhere.com/x">An advert pointing to another site entirely for sure</a>
      <a href="/news/1">Headline number 1 about something that happened today</a>
      <a href="javascript:alert(1)">A script link that is long enough to be a headline</a>
    </main>
    <footer><a href="/about">About this newspaper and the people who make it</a></footer></body></html>`;
  const items = pageOutline(html, "https://www.news.co.id/section");
  assert.equal(items.length, 7); // only the headlines: there are enough of them
  assert.deepEqual(items[0], {
    title: "Headline number 1 about something that happened today",
    url: "https://www.news.co.id/news/1",
    image: "https://www.news.co.id/img/1.jpg",
    by: "", facts: [], tags: [], state: "",
  });
  assert.ok(items.every((i) => !/login|tech|about|promo|elsewhere|javascript/.test(i.url)));
});

test("a page that mostly points to other sites (a list of events) gets those, by their headings", () => {
  const ev = (i) => `<a href="https://hack${i}.org/"><img src="https://cdn.ev.io/${i}.png"><h3>Hack Event ${i} 2026</h3><p>JUN ${i}</p></a>`;
  const items = pageOutline(`<body><main>${[1, 2, 3, 4, 5, 6].map(ev).join("")}</main></body>`, "https://events.example.io/season");
  assert.equal(items.length, 6);
  assert.equal(items[0].title, "Hack Event 1 2026");
  assert.equal(items[0].url, "https://hack1.org/");
  assert.equal(items[0].image, "https://cdn.ev.io/1.png");
});

test("too few headlines is not a list", () => {
  assert.deepEqual(pageOutline(`<body>${story(1)}${story(2)}<p>An ordinary article.</p></body>`, "https://a.com/x"), []);
  assert.deepEqual(pageOutline(`<body><div id="root"></div><script>app()</script></body>`, "https://a.com/"), []);
});
