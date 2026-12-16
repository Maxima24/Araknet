// Devpost in the side panel: which addresses are its list and its hackathons, and what is read
// out of its public feed. The feed answers here are small hand-written stand-ins; no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { devpostHackathon, devpostList, hackathonFrom, hackathonSearches, parseHackathons } from "../src/devpost.js";

test("the hackathon list keeps its search and filters; other addresses are not the list", () => {
  const l = devpostList("https://devpost.com/hackathons?search=ai&status[]=open&challenge_type[]=online&page=2");
  const api = new URL(l.fetch);
  assert.equal(api.origin + api.pathname, "https://devpost.com/api/hackathons");
  assert.equal(api.searchParams.get("search"), "ai");
  assert.deepEqual(api.searchParams.getAll("status[]"), ["open"]);
  assert.equal(api.searchParams.get("per_page"), "24");
  assert.equal(l.page, 2);
  assert.equal(l.search, "ai");
  assert.equal(new URL(devpostList("https://devpost.com/hackathons?bad%20key=x&x=" + "y".repeat(200)).fetch).searchParams.has("x"), false);
  for (const u of ["https://devpost.com/software", "https://evil.com/hackathons", "https://devpost.com.evil.com/hackathons", "nope"])
    assert.equal(devpostList(u), null, u);
});

test("hackathon addresses are <name>.devpost.com, but not Devpost's own sites", () => {
  assert.equal(devpostHackathon("https://codegeist2026.devpost.com/"), "codegeist2026");
  assert.equal(devpostHackathon("https://Syntax-Summit.devpost.com/rules"), "syntax-summit");
  for (const u of ["https://devpost.com/hackathons", "https://help.devpost.com/", "https://www.devpost.com/", "https://x.devpost.com.evil.com/"])
    assert.equal(devpostHackathon(u), null, u);
  assert.equal(hackathonSearches("dev-woc").length, 1);
  assert.match(hackathonSearches("devwoc", "Dev Winter of Creativity")[1], /search=Dev%20Winter%20of%20Creativity/);
});

const H = {
  id: 1, title: "Codegeist 2026", url: "https://codegeist2026.devpost.com/", open_state: "open",
  thumbnail_url: "//d112y698adiu2z.cloudfront.net/x/medium_square.png", organization_name: "Atlassian",
  displayed_location: { location: "Online" }, submission_period_dates: "Oct 27 - Dec 22, 2026",
  time_left_to_submission: "7 days left", prize_amount: "$<span data-currency-value>120,000</span>",
  prizes_counts: { cash: 7, other: 1 }, registrations_count: 10936,
  themes: [{ name: "Machine Learning/AI" }, { name: "Enterprise" }],
};

test("the feed becomes cards with plain facts, and a next page while more remain", () => {
  const list = devpostList("https://devpost.com/hackathons");
  const out = parseHackathons(
    JSON.stringify({
      hackathons: [H, { ...H, url: "javascript:alert(1)" }, { ...H, title: "", url: "https://b.devpost.com/" },
        { ...H, url: "https://c.devpost.com/", title: "No prizes", prize_amount: "$0", prizes_counts: { other: 3 }, open_state: "ended" }],
      meta: { total_count: 50, per_page: 24 },
    }),
    list,
    "https://devpost.com/hackathons",
  );
  assert.equal(out.kind, "listing");
  assert.equal(out.items.length, 2);
  assert.deepEqual(out.items[0], {
    title: "Codegeist 2026", url: "https://codegeist2026.devpost.com/",
    image: "https://d112y698adiu2z.cloudfront.net/x/medium_square.png", by: "Atlassian",
    facts: ["Online", "Oct 27 - Dec 22, 2026", "7 days left", "$120,000 in prizes", "10,936 taking part"],
    tags: ["Machine Learning/AI", "Enterprise"], state: "open",
  });
  assert.deepEqual(out.items[1].facts.slice(2), ["3 non-cash prizes", "10,936 taking part"]); // ended: no time left
  assert.equal(out.next, "https://devpost.com/hackathons?page=2");
  assert.equal(parseHackathons("<html>Just a moment...</html>", list, "u"), null);
});

test("a hackathon is found in a search only at its own address", () => {
  const text = JSON.stringify({ hackathons: [{ ...H, url: "https://other.devpost.com/" }, H] });
  const one = hackathonFrom(text, "codegeist2026", "https://codegeist2026.devpost.com/rules");
  assert.equal(one.items.length, 1);
  assert.equal(one.title, "Codegeist 2026");
  assert.match(one.note, /Internet Archive has no copy/);
  assert.equal(hackathonFrom(text, "devwoc", "u"), null);
});
