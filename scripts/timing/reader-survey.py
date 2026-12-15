import json, sys, time, urllib.parse, urllib.request
API = sys.argv[1]
urls = [
 "https://indiginews.com/",
 "https://www.bbc.com/news",
 "https://en.wikipedia.org/wiki/Indigenous_peoples",
 "https://www.kompas.com/",
 "https://news.detik.com/",
 "https://www.theguardian.com/world",
 "https://www.nytimes.com/",
 "https://www.reuters.com/world/",
 "https://medium.com/",
 "https://github.com/nervosnetwork/fiber",
 "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
 "https://x.com/NervosNetwork",
 "https://www.reddit.com/r/worldnews/",
 "https://arxiv.org/pdf/1706.03762",
 "https://www.un.org/development/desa/indigenouspeoples/wp-content/uploads/sites/19/2018/11/UNDRIP_E_web.pdf",
 "https://docs.nervos.org/",
 "https://www.cnn.com/",
 "https://www.aljazeera.com/",
]
for u in urls:
    t = time.time()
    try:
        r = urllib.request.urlopen(API + "/api/reader?url=" + urllib.parse.quote(u, safe=""), timeout=40)
        d = json.load(r)
        extra = f"framable={d.get('framable')} title={str(d.get('title'))[:40]!r} text={len(json.dumps(d.get('blocks') or d.get('html') or d.get('content') or ''))}"
        print(f"{d.get('kind','?'):8} {time.time()-t:5.1f}s {u[:60]:60} {extra}")
    except urllib.error.HTTPError as e:
        body = e.read()[:160].decode(errors="replace")
        print(f"HTTP{e.code}  {time.time()-t:5.1f}s {u[:60]:60} {body}")
    except Exception as e:
        print(f"ERR      {time.time()-t:5.1f}s {u[:60]:60} {e}")
