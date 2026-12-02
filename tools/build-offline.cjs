// Builds offline/command-centre-offline.html: the real page plus a stand-in database loaded with the exported data.
// Usage (from the export folder): node tools/build-offline.cjs
// Opens as the owner (Admin). Changes made offline stay in that browser only and never reach the live page.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), dataDir = path.join(root, "data");
const seed = {};
(function walk(dir, rel) {
  for (const f of fs.readdirSync(dir)) {
    if (f.startsWith(".")) continue;
    const full = path.join(dir, f), r = rel ? rel + "/" + f : f;
    if (fs.statSync(full).isDirectory()) walk(full, r);
    else if (f.endsWith(".json")) seed[r.slice(0, -5)] = JSON.parse(fs.readFileSync(full, "utf8"));
  }
})(dataDir, "");
const rules = JSON.parse(fs.readFileSync(path.join(root, "rules.json"), "utf8")).capabilities.db.rules;
const mock = `<script>
(function () {
  var SEED = ${JSON.stringify(seed).replace(/</g, "\\u003c")}, RULES = ${JSON.stringify(rules)};
  var KEY = "cc-offline-db";
  function load() { try { var x = localStorage.getItem(KEY); if (x) return JSON.parse(x); } catch (e) {} return JSON.parse(JSON.stringify(SEED)); }
  var DB = load(), subs = [];
  window.ccOfflineReset = function () { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); };
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} subs.forEach(function (s) { s(); }); }
  function snapDoc(p) { var d = DB[p]; return { exists: !!d, id: p.split("/").pop(), data: function () { return JSON.parse(JSON.stringify(d || {})); } }; }
  function coll(c) { return {
    onSnapshot: function (cb) { var run = function () { cb({ docs: Object.keys(DB).filter(function (k) { return k.indexOf(c + "/") === 0 && k.slice(c.length + 1).indexOf("/") < 0; }).map(snapDoc) }); }; subs.push(run); setTimeout(run, 5); return function () {}; },
    add: function (d) { var id = "x" + Math.random().toString(36).slice(2, 12); return doc(c + "/" + id).set(d).then(function () { return { id: id }; }); },
    doc: function (id) { return doc(c + "/" + id); } }; }
  function doc(p) { return {
    onSnapshot: function (cb) { var run = function () { cb(snapDoc(p)); }; subs.push(run); setTimeout(run, 5); return function () {}; },
    get: function () { return Promise.resolve(snapDoc(p)); },
    set: function (d) { DB[p] = JSON.parse(JSON.stringify(d)); save(); return Promise.resolve(); },
    update: function (d) { if (!DB[p]) return Promise.reject({ code: "not-found" }); Object.assign(DB[p], JSON.parse(JSON.stringify(d))); save(); return Promise.resolve(); },
    delete: function () { delete DB[p]; save(); return Promise.resolve(); } }; }
  var dbApi = { collection: coll, doc: doc };
  var userApi = { me: function () { return Promise.resolve({ id: "offline-owner", isOwner: true, name: "Monica (offline copy)" }); }, profiles: function () { return Promise.resolve({}); } };
  window.claude = { use: function (n) { return Promise.resolve(n === "db" ? dbApi : n === "user" ? userApi : null); } };
})();
</script>`;
const page = fs.readFileSync(path.join(root, "source", "index.html"), "utf8");
fs.mkdirSync(path.join(root, "offline"), { recursive: true });
fs.writeFileSync(path.join(root, "offline", "command-centre-offline.html"),
  "<!doctype html><html><head><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1,viewport-fit=cover\"></head><body>" +
  '<div style="background:#7a1f1f;color:#fff;font:600 13px system-ui;padding:6px 16px">Offline copy of the Command Centre (exported 2 Dec 2026). Changes here stay in this browser and never reach the live page. <a href="#" onclick="ccOfflineReset();return false" style="color:#fff">Reset to the exported data</a></div>' +
  mock + page + "</body></html>");
console.log("Built offline/command-centre-offline.html with " + Object.keys(seed).length + " records");
