// YouTube lists in the side panel: which addresses are lists, and what is read out of a page.
// The pages here are small hand-written stand-ins for YouTube's markup, so no network is used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVideoList, youtubeList } from "../src/youtube.js";

test("search, channel, playlist and hashtag addresses are lists; single videos and other sites are not", () => {
  assert.equal(youtubeList("https://www.youtube.com/results?search_query=fiber+network").kind, "search");
  assert.equal(youtubeList("https://m.youtube.com/results?search_query=a%20b").query, "a b");
  assert.equal(youtubeList("https://youtube.com/@NervosNetwork/featured").fetch, "https://www.youtube.com/@NervosNetwork/videos");
  assert.equal(youtubeList("https://www.youtube.com/channel/UCabc123").kind, "channel");
  assert.equal(youtubeList("https://www.youtube.com/playlist?list=PLabc-1_2").kind, "playlist");
  assert.equal(youtubeList("https://www.youtube.com/hashtag/ckb").query, "#ckb");
  for (const u of [
    "https://www.youtube.com/watch?v=aqz-KE-bpKQ", "https://www.youtube.com/", "https://www.youtube.com/results",
    "https://example.com/results?search_query=x", "https://www.youtube.com/playlist?list=a%22b", "not a url",
  ])
    assert.equal(youtubeList(u), null, u);
});

const page = (data, og = "") =>
  `<html><head>${og ? `<meta property="og:title" content="${og}">` : ""}</head><body>` +
  `<script>var ytInitialData = ${JSON.stringify(data)};</script></body></html>`;

test("videos come out of all three markups, in order, once each, with bad ids dropped", () => {
  const data = {
    contents: [
      { videoRenderer: { videoId: "aaaaaaaaaaa", title: { runs: [{ text: "First " }, { text: "video" }] },
        ownerText: { runs: [{ text: "A channel" }] }, lengthText: { simpleText: "9:22" },
        viewCountText: { simpleText: "82 views" }, publishedTimeText: { simpleText: "13d ago" } } },
      { lockupViewModel: { contentId: "bbbbbbbbbbb", contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
        metadata: { lockupMetadataViewModel: { title: { content: "Second" },
          metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: "323" }, accessibilityLabel: "323 views" }] }] } } } },
        contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: "10:39" } }] } }] } } } },
      { lockupViewModel: { contentId: "PLnotavideo", contentType: "LOCKUP_CONTENT_TYPE_PLAYLIST" } },
      { shortsLockupViewModel: { onTap: { innertubeCommand: { reelWatchEndpoint: { videoId: "ccccccccccc" } } },
        overlayMetadata: { primaryText: { content: "A short" }, secondRow: { metadataParts: [{ text: { content: "87 views" } }] } } } },
      { videoRenderer: { videoId: "aaaaaaaaaaa", title: { runs: [{ text: "First video again" }] } } },
      { videoRenderer: { videoId: "bad id<script>", title: { runs: [{ text: "x" }] } } },
    ],
  };
  const out = parseVideoList(page(data, "Nervos &amp; friends"), youtubeList("https://www.youtube.com/@x"), "https://www.youtube.com/@x");
  assert.equal(out.kind, "videos");
  assert.equal(out.title, "Nervos & friends");
  assert.deepEqual(out.videos.map((v) => v.id), ["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"]);
  assert.deepEqual(out.videos[0], { id: "aaaaaaaaaaa", title: "First video", channel: "A channel", length: "9:22", meta: "82 views · 13d ago" });
  assert.equal(out.videos[1].length, "10:39");
  assert.equal(out.videos[1].meta, "323 views");
  assert.equal(out.videos[2].length, "Short");
});

test("a search is titled by its words; a page without YouTube's data gives null", () => {
  const list = youtubeList("https://www.youtube.com/results?search_query=fiber");
  assert.equal(parseVideoList(page({}), list, "u").title, "YouTube: fiber");
  assert.equal(parseVideoList("<html>consent page</html>", list, "u"), null);
});
