// Builds local test copies of the Command Centre with a mock db that enforces the same path rules as the live page.
const fs = require("fs"), path = require("path");
const SP = process.argv[2], OUT = process.argv[3], SRC = process.argv[4];
const LIVE = path.join(SP, "live");
const LT = "9d9452ac-d52b-4f71-bd89-33f456adb633";
const ALBERT = "4f56eeff-03fe-4f7e-9fd8-5d5e0ffa1436", FLO = "d6006bff-32f3-4ef0-839b-a18294291b71";
function readDir(d) { const x = path.join(LIVE, d); return fs.readdirSync(x).filter(f => !f.startsWith(".") && f.endsWith(".json")).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(x, f)))]); }
const seed = {};
seed["meta/snapshot"] = JSON.parse(fs.readFileSync(path.join(LIVE, "meta/snapshot.json")));
for (const [id, d] of readDir("projects")) seed[(id === LT ? "mgmt/restricted/projects/" : "projects/") + id] = Object.assign(d, id === LT ? { restricted: true } : {});
for (const [id, d] of readDir("milestones")) seed[(d.projectId === LT ? "mgmt/restricted/milestones/" : "milestones/") + id] = Object.assign(d, d.projectId === LT ? { restricted: true } : {});
for (const [id, d] of readDir("tasks")) seed["tasks/" + id] = d;
for (const [id, d] of readDir("mgmt/restricted/tasks")) seed["mgmt/restricted/tasks/" + id] = Object.assign(d, d.projectId === LT ? { viaProject: true } : {});
seed["mgmt/eventref"] = JSON.parse(fs.readFileSync(path.join(SP, "eventref.json")));
seed["checkins/sim-x"] = { personId: "x", days: {} };
seed["claims/u_albert"] = { personId: ALBERT, at: "2026-12-01T05:00:00.000Z", approvedBy: "Monica (Admin)" };
seed["claims/u_flo"] = { personId: FLO, at: "2026-12-01T05:00:00.000Z", approvedBy: "Monica (Admin)" };
// the live attribution fix
const fb = seed["tasks/8syngb0gylz0djwu5uet"]; delete fb.createdByPerson; fb.source = "admin"; fb.onBehalfOf = ALBERT; fb.updatedBy = "Monica (Admin) for Albert";
fb.log = fb.log.map(l => Object.assign(l, { by: "Monica (Admin)", onBehalfOf: ALBERT, asAdmin: true, text: l.text + " (in Albert's preview)" }));
const RULES = [{ path: "", read: "interact", write: "admin" }, { path: "mgmt", read: "admin", write: "admin" }, { path: "checkins", read: "owner", write: "owner" },
  { path: "linkreq", read: "admin", write: "admin" }, { path: "linkreq/{self}", read: "interact", write: "interact" },
  { path: "member", read: "interact", write: "owner" }, { path: "member/{self}", read: "interact", write: "interact" }];
const ROLES = {
  owner: { id: "u_owner", name: "Monica Villarias", isOwner: true, level: "owner" },
  albert: { id: "u_albert", name: "Albert A. (Claude account)", isOwner: false, level: "interact" },
  florence: { id: "u_flo", name: "Florence N. (Claude account)", isOwner: false, level: "interact" },
  newbie: { id: "u_new", name: "Lyn Y. (Claude account)", isOwner: false, level: "interact" },
  dale: { id: "u_dale", name: "Dale B. (Claude account)", isOwner: false, level: "admin" },
  editor: { id: "u_ed", name: "Some Editor", isOwner: false, level: "admin" },
  viewer: { id: "u_view", name: "Link viewer", isOwner: false, level: "view" },
  anon: null
};
const mock = (role) => `<script>
var __q = new URLSearchParams(location.search).get("today"); if (__q) window.__CC_TODAY = __q;
(function () {
  var ROLE = ${JSON.stringify(ROLES[role])}, RULES = ${JSON.stringify(RULES)}, SEED = ${JSON.stringify(seed)};
  var LV = { view: 1, interact: 2, admin: 3, owner: 4 };
  function load() { try { var x = localStorage.getItem("mockdb"); if (x) return JSON.parse(x); } catch (e) {} localStorage.setItem("mockdb", JSON.stringify(SEED)); return JSON.parse(JSON.stringify(SEED)); }
  var DB = load(); window.__db = function () { return DB; }; window.__reset = function () { localStorage.removeItem("mockdb"); location.reload(); };
  function rule(p) {
    var segs = p.split("/"), best = RULES[0], bestLen = -1;
    RULES.forEach(function (r) { var rs = r.path ? r.path.split("/") : []; if (rs.length > segs.length) return;
      for (var i = 0; i < rs.length; i++) { var want = rs[i] === "{self}" ? (ROLE && ROLE.id) : rs[i]; if (want !== segs[i]) return; }
      if (rs.length > bestLen) { best = r; bestLen = rs.length; } });
    return best;
  }
  function ok(p, kind) { if (!ROLE) return false; return LV[ROLE.level] >= LV[rule(p)[kind]]; }
  function deny() { return Promise.reject({ code: "permission-denied" }); }
  var subs = [];
  function save() { localStorage.setItem("mockdb", JSON.stringify(DB)); fire(); }
  function fire() { subs.forEach(function (s) { try { s(); } catch (e) { console.error(e); } }); }
  window.addEventListener("storage", function (e) { if (e.key === "mockdb") { DB = load(); fire(); } });
  function snapDoc(p) { var id = p.split("/").pop(); var d = DB[p]; return { exists: !!d, id: id, data: function () { return JSON.parse(JSON.stringify(d || {})); } }; }
  function coll(c) {
    if (c.split("/").length % 2 !== 1) throw new Error("bad collection path " + c);
    return {
      onSnapshot: function (cb, err) {
        if (!ok(c, "read")) { setTimeout(function () { err && err({ code: "permission-denied" }); }, 5); return function () {}; }
        var run = function () { cb({ docs: Object.keys(DB).filter(function (k) { return k.indexOf(c + "/") === 0 && k.slice(c.length + 1).indexOf("/") < 0; }).map(snapDoc) }); };
        subs.push(run); setTimeout(run, 5); return function () {};
      },
      add: function (data) { var id = "x" + Math.random().toString(36).slice(2, 12); return doc(c + "/" + id).set(data).then(function () { return { id: id }; }); },
      doc: function (id) { return doc(c + "/" + id); }
    };
  }
  function doc(p) {
    if (p.split("/").length % 2 !== 0) throw new Error("bad doc path " + p);
    return {
      onSnapshot: function (cb, err) { if (!ok(p, "read")) { setTimeout(function () { err && err({ code: "permission-denied" }); }, 5); return function () {}; }
        var run = function () { cb(snapDoc(p)); }; subs.push(run); setTimeout(run, 5); return function () {}; },
      get: function () { return ok(p, "read") ? Promise.resolve(snapDoc(p)) : deny(); },
      set: function (d) { if (!ok(p, "write")) return deny(); DB[p] = JSON.parse(JSON.stringify(d)); save(); return Promise.resolve(); },
      update: function (d) { if (!ok(p, "write")) return deny(); if (!DB[p]) return Promise.reject({ code: "not-found" }); Object.assign(DB[p], JSON.parse(JSON.stringify(d))); save(); return Promise.resolve(); },
      delete: function () { if (!ok(p, "write")) return deny(); delete DB[p]; save(); return Promise.resolve(); }
    };
  }
  var NAMES = { u_owner: "Monica Villarias", u_albert: "Albert A. (Claude account)", u_flo: "Florence N. (Claude account)", u_new: "Lyn Y. (Claude account)", u_ed: "Some Editor", u_dale: "Dale B. (Claude account)" };
  var dbApi = ROLE ? { collection: coll, doc: doc } : null;
  var userApi = ROLE ? { me: function () { return Promise.resolve({ id: ROLE.id, isOwner: ROLE.isOwner, name: ROLE.name }); },
    profiles: function (ids) { var m = {}; ids.forEach(function (i) { if (NAMES[i]) m[i] = { name: NAMES[i] }; }); return Promise.resolve(m); } } : null;
  window.claude = { use: function (n) { return Promise.resolve(n === "db" ? dbApi : n === "user" ? userApi : null); } };
  window.__mockdb = { coll: coll, doc: doc, ok: ok };
})();
</script>`;
const page = fs.readFileSync(SRC, "utf8");
for (const role of Object.keys(ROLES)) {
  fs.writeFileSync(path.join(OUT, "zz-" + role + ".html"), "<!doctype html><html><head><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"></head><body>" + mock(role) + page + "</body></html>");
}
console.log("built", Object.keys(ROLES).join(", "));
