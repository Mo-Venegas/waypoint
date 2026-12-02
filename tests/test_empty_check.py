"""Guard test: the empty-database check must never seed over a full database.

Why: if onData() ever decides a full database is empty, seedFromFile() writes the
seed.json over the owner's live cards.

How: runs the real src/ in headless Chromium with a fake window.claude whose database
we control, and counts every write (set/delete) and every fetch of seed.json.
Each "full" scenario makes the database look empty or unreachable for a while
(cached empty snapshots, cached "missing" answers, errors), then answers for real.
A pass means zero writes and zero seed fetches, and the page shows the data.
Two control scenarios prove the test can see seeding when the database really is empty.

Run from the waypoint folder:  python3 tests/test_empty_check.py
Exit code 0 = all pass. Needs Playwright for Python.
Touches nothing outside this machine: no artifact, no planner database.
"""
import functools, http.server, json, os, pathlib, sys, threading
from playwright.sync_api import sync_playwright

# WAYPOINT_SRC lets you point the test at a deliberately broken copy, to prove it catches the bug.
SRC = pathlib.Path(os.environ.get("WAYPOINT_SRC") or pathlib.Path(__file__).resolve().parent.parent / "src")
FULL = json.loads((SRC / "seed.json").read_text())  # stands in for a full database

# A fake of the 7 calls app.js makes: claude.use("db"/"downloads"),
# db.collection(c).onSnapshot/get, db.doc(path).get/set/delete, snap.exists/metadata/docs.
FAKE = r"""
(() => {
  const cfg = window.__CFG;
  const W = window.__W = { sets: [], deletes: [], mainGets: 0 };
  const COLS = ["cards", "pages", "notes", "log", "meta"];
  const data = {};
  COLS.forEach(c => data[c] = Object.assign({}, cfg.full ? (cfg.db[c] || {}) : {}));
  const docs = c => Object.keys(data[c]).map(id => ({ id, exists: true, data: () => JSON.parse(JSON.stringify(data[c][id])) }));
  const snap = (c, empty, cache) => ({ docs: empty ? [] : docs(c), metadata: { fromCache: cache } });
  const later = (ms, f) => setTimeout(f, ms);
  const db = {
    collection: c => ({
      onSnapshot(cb) {
        if (cfg.snapshots === "cache-empty-then-full") {
          later(50, () => cb(snap(c, true, true)));
          later(cfg.fullAfter, () => cb(snap(c, false, false)));
        } else if (cfg.snapshots === "never") {
          /* live updates never arrive */
        } else later(50, () => cb(snap(c, false, false)));
        return () => {};
      },
      get: () => new Promise(r => later(30, () => r(snap(c, false, false))))
    }),
    doc: path => {
      const [c, id] = path.split("/");
      return {
        get() {
          const step = cfg.mainGet[Math.min(W.mainGets++, cfg.mainGet.length - 1)];
          return new Promise((res, rej) => later(30, () => {
            if (step === "error") return rej({ code: "unavailable" });
            const cache = step.startsWith("cache");
            const exists = step.endsWith("exists") && !!data[c][id];
            res({ exists, metadata: { fromCache: cache }, data: () => data[c][id] });
          }));
        },
        set(d) { W.sets.push(path); data[c][id] = d; return Promise.resolve(); },
        delete() { W.deletes.push(path); delete data[c][id]; return Promise.resolve(); }
      };
    }
  };
  window.claude = { use: name => Promise.resolve(name === "db" ? db : {}) };
})();
"""

# name, config, expect seeding?, wait ms
CLOUD = [
    ("full: snapshots cached-empty, server answers 'exists' straight away",
     dict(full=True, snapshots="cache-empty-then-full", fullAfter=6000, mainGet=["server-exists"]), False, 8000),
    ("full: two cached 'missing' answers, then server 'exists'",
     dict(full=True, snapshots="cache-empty-then-full", fullAfter=9000, mainGet=["cache-missing", "cache-missing", "server-exists"]), False, 11000),
    ("full: errors from the server, then 'exists'",
     dict(full=True, snapshots="cache-empty-then-full", fullAfter=12000, mainGet=["error", "error", "server-exists"]), False, 14000),
    ("full: server only ever answers from cache; live data arrives late",
     dict(full=True, snapshots="cache-empty-then-full", fullAfter=7000, mainGet=["cache-missing"]), False, 9000),
    # Never-arriving snapshots mean onData() never runs: the page waits on "Loading..." and
    # writes nothing. That is the safe outcome, so this one checks only for no writes.
    ("full: live updates never arrive (page may wait, must not write)",
     dict(full=True, snapshots="never", fullAfter=0, mainGet=["server-exists"], waitOnly=True), False, 4000),
    ("full: normal boot",
     dict(full=True, snapshots="full", fullAfter=0, mainGet=["server-exists"]), False, 3000),
    ("CONTROL empty: server says 'missing' (not cached), so it must seed",
     dict(full=False, snapshots="full", fullAfter=0, mainGet=["server-missing"]), True, 5000),
]


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=str(SRC))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def page_for(browser, url, init=None, storage=None):
    ctx = browser.new_context(viewport={"width": 1280, "height": 800}, storage_state=storage)
    ctx.route("**/fonts.g*/**", lambda r: r.abort())  # offline-safe, faster
    p = ctx.new_page()
    errs, seeds = [], []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.on("request", lambda r: r.url.endswith("/seed.json") and seeds.append(r.url))
    if init:
        p.add_init_script(init)
    p.goto(url)
    return ctx, p, errs, seeds


def main():
    srv = serve()
    url = f"http://127.0.0.1:{srv.server_address[1]}/"
    fails = 0
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for name, cfg, expect_seed, wait in CLOUD:
            cfg = dict(cfg, db=FULL)
            ctx, p, errs, seeds = page_for(br, url, "window.__CFG=" + json.dumps(cfg) + ";" + FAKE)
            p.wait_for_timeout(wait)
            w = p.evaluate("window.__W")
            title = p.evaluate("document.getElementById('wsname').innerText")
            seeded = bool(seeds) or bool(w["sets"]) or bool(w["deletes"])
            if expect_seed:
                ok = seeded and "meta/main" in w["sets"]
            else:
                ok = not seeded and not errs and (cfg.get("waitOnly") or title == FULL["meta"]["main"]["name"])
            fails += not ok
            print(("PASS" if ok else "FAIL"), "|", name, f"| writes={len(w['sets'])} deletes={len(w['deletes'])}"
                  f" seedFetch={len(seeds)} serverChecks={w['mainGets']} title={title!r} errors={errs}")
            ctx.close()

        # Local mode (no window.claude): a browser that already holds data must not seed.
        full_blob = json.dumps({c: FULL.get(c, {}) for c in ["cards", "pages", "notes", "log", "meta"]})
        origin = url.rstrip("/")
        storage = {"cookies": [], "origins": [{"origin": origin, "localStorage": [{"name": "waypoint:v1", "value": full_blob}]}]}
        for name, st, expect_seed in (("local: browser already holds data", storage, False),
                                      ("CONTROL local: empty browser, so it must seed", None, True)):
            ctx, p, errs, seeds = page_for(br, url, storage=st)
            p.wait_for_timeout(2500)
            ok = bool(seeds) == expect_seed and not errs
            fails += not ok
            print(("PASS" if ok else "FAIL"), "|", name, f"| seedFetch={len(seeds)} errors={errs}")
            ctx.close()
        br.close()
    srv.shutdown()
    print("ALL PASS" if not fails else f"{fails} FAILED")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
