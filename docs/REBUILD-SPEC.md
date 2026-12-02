# Command Centre: functional spec for the rebuild

Source of truth: `source/index.html` (version 13, "leadership mode", 2,028 lines). Every `Lnnn` below is a line in that file.
Data examples: `data/` (folder path = db path, file name = doc id). Access rules: `rules.json`.
Purpose: rebuild the same behaviour as React pages in TanStack Start + Supabase. This describes **what the page does today**, including its quirks. Quirks are flagged **[quirk]** so you can decide whether to copy or fix them.

---

## 0. Architecture in one paragraph

A single IIFE (L225–2027) holds all state in one object `S` (L234–253), subscribes to db collections with `onSnapshot` (L1884–1891, L1971–2025), merges them into derived arrays (`S.projects`, `S.milestones`, `S.tasks`, `S.removed`; L1902–1960) and re-renders the whole `#app` HTML string on every change (`render()`, L551–566). Interaction is event delegation on `data-act` (click, L1659), `data-chg` (change, L1765), `data-form` (submit, L1807) and `data-flow` (input, L1761). Writes are optimistic: local state is mutated, `render()` runs, then the db write is sent; failures only show a flash: `Couldn't save (<code>). Reload and try again.`

UI preferences stored in `localStorage` with the `cc.` prefix (L257): `mode`, `tab`, `personId`, `teamId`, `teamTab`, `projectId`. Everything else in `S` is in-memory (`open` task rows, `pf` project filters, `editing`, `blocking`, `picking`, `evSub`, `evSel`, `flow`, `forceMonday`, etc.).

---

## 1. Time zone and date conventions (L227–263, L320)

| Item | Rule |
|---|---|
| Business time zone | `TZ = "Asia/Manila"` (L227). |
| `TODAY` | `new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date())` → `YYYY-MM-DD` in Manila (L229). Computed **once at page load** [quirk: never rolls over at midnight if the page stays open]. `window.__CC_TODAY` overrides it for tests. |
| Date-only fields | `due`, `originalDue`, `revisedDue`, `activeFrom`, `workStart`, project `start`/`target`, event `start`/`end`, focus `date`: plain `YYYY-MM-DD` strings. Compared as strings (`a.date > TODAY`). |
| Timestamps | `at`, `createdAt`, `updatedAt`, `completedAt`, `removedAt`, `statusAt`, `approvedAt`, `roleAt`: ISO 8601 UTC from `new Date().toISOString()`. |
| `dayDiff(d)` (L261) | `Math.round((Date.parse(d.slice(0,10)+"T00:00:00Z") - Date.parse(TODAY+"T00:00:00Z")) / 864e5)`; `null` if `d` is falsy. Negative = past. |
| `addDays(d, n)` (L320) | UTC calendar arithmetic on `YYYY-MM-DD`, returns `YYYY-MM-DD`. |
| `fmtDate(d)` (L262) | `toLocaleDateString("en-AU", { weekday:"short", day:"numeric", month:"short", timeZone:"UTC" })` on the date part → e.g. `Wed 2 Dec` (**no year**). Callers append the year where needed (events: `+ " " + ev.start.slice(0,4)`). |
| `fmtTime(iso)` (L263) | `toLocaleString("en-AU", { timeZone: TZ, day:"numeric", month:"short", hour:"numeric", minute:"2-digit" })` → e.g. `2 Dec, 1:05 pm` (Manila). |
| `isWeekend(d)` (L1327) | UTC day 0 or 6. |
| `isMonday()` (L1605) | `S.forceMonday` or UTC weekday of `TODAY` = 1. |
| **[quirk] timestamps treated as dates** | `dayDiff(t.completedAt)` (L604), `weekAgo(iso)` → `dayDiff(iso.slice(0,10))` (L623), `fmtDate(t.completedAt)` (L344) use the **UTC** date part of an ISO timestamp, not the Manila date. Work completed 00:00–07:59 Manila counts as the previous day. Fix in the rebuild by converting to Manila date first. |

---

## 2. Roles, identity and permissions

### 2.1 Identity (L1987–2025)
- `claude.use("user").me()` → `{ id, isOwner, name }`. `claude.use("db")` → db.
- `S.isOwner = acct.isOwner`; `S.isAdmin = S.isOwner` initially; `S.myId = acct.id`; `S.signedIn = !!acct.id || isOwner` (L1991).
- Not owner and no `id` → "No access yet" screen (L1993, L1514).
- People list comes only from `meta/snapshot.people` (L1995–2000). **The page cannot add/edit people.** Owner's person = first person with `admin: true` (`admin()`, L267) → Monica.
- `claims/<accountId>` → `{ personId, role }`. `claimOf(uid)` returns the personId only if that person exists (L1895). `roleOf(uid)` = `"admin"` if `role === "admin"`, else `"team"` (L1894).
- On every `claims` snapshot (L2005–2014), for a non-owner: `S.myClaim = claimOf(myId)`; if role admin → `S.isAdmin = true`, mode restored from storage (default `admin`), `startAdmin()` subscribes to admin data; if demoted → `isAdmin=false`, `mode="team"`.
- `me()` (L417): owner → `admin()` person; anyone else → `person(S.myClaim)`.

### 2.2 Three roles

| | Owner (Monica) | Approved admin (`claims.role="admin"`) | Team member (`claims.role="team"`) | Signed in, not approved |
|---|---|---|---|---|
| Views | Admin + Team (toggle) | Admin + Team (toggle) | Team only (toggle hidden, L553) | Claim screen (L1518) |
| Admin data loaded (`startAdmin`, L1971) | yes | yes | no | no |
| Writes shared `tasks`/`projects`/`milestones`/`mgmt/*` | yes | yes | **never** | no |
| Writes `member/<own account>` | n/a | n/a | yes (only path) | no (`memberWrite` refuses without `myClaim`, L523) |
| Approve/decline sign-ins, set role, remove link | **only owner** (L1663, L1669, L1681; buttons hidden for others L926/L938) | no (shows "Monica approves") | no | — |
| Log label `byLabel()` (L420–424) | `Monica (Admin)` | `<FirstName> (Admin)` e.g. `Joshua (Admin)` | full name e.g. `Albert Adalid` | — |

`byLabel()`:
```js
if (S.isAdmin) return (p ? p.name.split(" ")[0] : "Admin") + " (Admin)";
return p ? p.name : "Team member";
```

### 2.3 DB rules (`rules.json`)
Levels: view (Viewer/Commenter) < interact (Contributor; not offered on this account) < admin (Editor) < owner.

| Path | Read | Write |
|---|---|---|
| `""` (default) | interact | admin |
| `mgmt` | admin | admin |
| `checkins` | owner | owner |
| `linkreq` | admin | admin |
| `linkreq/{self}` | interact | interact |
| `member` | interact | owner |
| `member/{self}` | interact | interact |

Leadership-mode caveat (L919, L1650): because everyone using the page must be an Editor, every Editor can technically read `mgmt/*`. "Team member" isolation is enforced **by the page**, not by the rules. In Supabase, implement real RLS: team role can read standard rows only, write only their own overlay rows; only owner writes `claims`.

### 2.4 Team member overlay model (`member/<accountId>`)
Team members never write shared records. Each writes one doc (L521–547):

```ts
member/<accountId> = {
  personId: string,            // set from S.myClaim on every write (L527)
  updatedAt: ISO,
  status: { [taskId]: { status, blockedReason, at: ISO } },
  log:    { [taskId]: [{ at: ISO, text: string(≤300) }] },
  notes:  { [taskId]: [{ text: string(≤4000), at: ISO }] },
  tasks:  { [ownTaskId]: { title, description, projectId, milestoneId, due, priority, createdAt, removed?, removedAt? } },
  focus?: { date: "YYYY-MM-DD", ids: string[] | null, at: ISO }
}
```
- Writes are whole-doc `set` of a deep copy of `S.myDoc` with the mutation applied, serialised through a promise queue (L522–532).
- Own-task id: `"m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)` (L1853).
- `memberPatch` (L533–547) guards: task must be assigned to `S.myClaim` and not restricted, else flash `You can only update your own tasks.`; removal only for own un-adopted tasks, else `Only tasks you added yourself can be removed. Ask Monica.`

**Merge rules (`mergeTasks`, L1911–1960)** — applied for every member doc whose account has an approved claim (`claimOf(md.id)`):
1. Own tasks: added if id not already a shared task, has non-empty title. Sanitised: `projectId` kept only if it's a **standard** (non-restricted) project, `milestoneId` only if a standard milestone, `due` only if `YYYY-MM-DD`, `priority` only if valid else `normal`; always `status:"not_started"`, `source:"team"`, `createdByPerson: pid`, `restricted:false`, `_raw:null`, `_mine: md.id === S.myId`, log `[{ by: <name>, text:"Added this task" }]`.
2. Status overlay: applied only if task exists, not restricted, `t.personId === pid` (the claimed person), status valid, **and `x.at > base`** where `base = t._statusAt || raw.statusAt || createdAt`. Sets `status`, `blockedReason` (blocked only, ≤1000), `completedAt = x.at` and `completedBy = <person name>` when done, `_statusAt = x.at`, `updatedAt/updatedBy`.
3. Log entries: appended (last 200), `by = person name`, text ≤300.
4. Notes: appended (last 200), `by = person name`, `internal:false`.
5. All logs re-sorted by `at`. `S.tasks` = not removed; `S.removed` = removed.

**Admin "adoption" of a team task** (L471–479): the first Admin `update()` on a task with no `_raw` writes a full new doc `tasks/<sameId>` with `source:"team"`, `createdBy:null`, `createdByPerson`, and a log of `[{by:<person>, text:"Added this task"}, <admin entry>]`. After that the member can no longer edit title/description or remove it (`ownTask` false), but **can still change its status** via the overlay.

**Admin edits preserve a member's status** (L463–466): if the task has an overlay status (`t._statusAt`) and the patch doesn't set `status`, the patch also writes `status`, `blockedReason`, `completedAt`, `completedBy`, `statusAt = t._statusAt` — baking the overlay into the shared doc. When Admin does set a status, `statusAt = entry.at`, so older overlay entries stop applying.

### 2.5 Restricted (management-only) data
- Storage: `mgmt/restricted/projects`, `mgmt/restricted/milestones`, `mgmt/restricted/tasks` (L1224–1226). Loaded only by `startAdmin()` (L1973–1975). Merge sets `restricted = true` and `_path` on everything from those paths; standard ones get `restricted = false` (L1903–1917).
- A task is restricted either because its project is (`viaProject: true`) or on its own (imported, e.g. 9 of Monica's tasks; **no UI creates a stand-alone restricted task**).
- Hiding rules:
  - Team members never load them.
  - Admin in Team mode (preview): `tasksOf` drops `t.restricted` when `S.mode !== "admin"` (L314); `milestonesOf` drops restricted milestones (L277); `focusFor` drops them (L410); `teamWorkView` drops them (L1575); `projectSelect` lists only non-restricted projects (L1592); team task milestone options `standardOnly` (L1599).
  - In Admin mode they appear everywhere with badge `Management only` (task, L766) / `Restricted · management only` (project card, L989), eyebrow `Restricted project · management only` (L1050). Delegate form lists them as `<name> (restricted)` (L909).
- Moving a project in/out of restricted (`moveProject`, L1257–1271): copies the project, **all** its milestones, and its tasks (to restricted: tasks not already restricted; to standard: only tasks with `viaProject`) to the other collection with `{restricted, viaProject}` set; then deletes the originals. Tasks restricted on their own stay restricted. Project log: `Made restricted (management only)` / `Made visible to the team`. Flash: `Restricted: only you can see this project now` / `The team can see this project now`.

### 2.6 Preview ("See their worklist as they see it") and on-behalf logging
- People → `See <First>'s worklist as they see it →` (L711) sets `mode="team"`, `teamId=<person>` (L1734). Admin Team mode shows a picker `Preview the worklist as` (L1538) defaulting to `me()`.
- Banner (L557): `Previewing <Name>'s worklist. Anything you change is recorded as <byLabel> for <First>, never as them.` Otherwise `Signed in as <byLabel>. Leadership mode: Admin information is shared with the approved admins only.`; team: `Signed in as <Name>.`; no claim: `Signed in with your Claude account.`; no access: `No access to this page's data.`
- `onBehalf()` (L425): `S.isAdmin && S.mode==="team" && S.teamId && S.teamId !== me().id ? S.teamId : null`.
- `logEntry(text)` (L426): `{ at, by: byLabel(), text, asAdmin: S.isAdmin, internal: false, onBehalfOf? }`.
- `who(l)` (L431): `(l.by || "Someone") + (l.onBehalfOf ? " for " + first(l.onBehalfOf) : "")` → e.g. `Monica (Admin) for Albert`. Used for `updatedBy`, `completedBy`, `removedBy`, note/log display.
- In preview, Admin still writes shared records directly (not member docs), and admin-only controls are hidden because `taskBody` checks `S.mode === "admin"` (L778), but status/notes remain (L803). Admin can edit/remove a team-added task in that person's preview when `source==="team" && createdByPerson===teamId` (L853–855).

### 2.7 Sign-in flow
- Unapproved, signed-in user: claim screen (L1518–1531): select own name → `linkreq/<myAccountId>` `set({ personId, at })` (L1820–1825). Flash `Sent. Monica will approve it.` Then "Waiting for approval" card with `I chose the wrong name` (sets `S.changeReq`, shows the form again; re-submitting overwrites the request).
- Not signed in: `Sign in to Claude with your own account to see your worklist.`
- Owner approves (L1668–1678): `claims/<accountId>` `set({ personId, role: "admin"|"team", at, approvedBy: byLabel(), requestedAt })` then deletes `linkreq/<id>`. Decline: just deletes the request. Flash `Approved: <Name> as an admin|as a team member` / `Request declined`. Approve buttons only render if the requested person exists.
- Change role (L1680–1687): `claims/<id>` `update({ role, roleAt, roleBy: byLabel() })`. Flash `<Name> is now an admin|a team member`.
- Remove link (L1662–1667): delete `claims/<id>`.
- Account display names via `userApi.profiles(ids)` (L1961–1969); fallback `Name not available`.

---

## 3. Shared computed values (exact formulas)

### 3.1 Enumerations (L230–232, L273, L945–946)
- Task status `STATUS`: `not_started` "Not started", `in_progress` "In progress", `blocked` "Blocked", `done` "Done".
- Priority `PRIO`: `critical`, `high`, `normal`, `low`. Weight `W = { critical: 3, high: 2, normal: 1, low: 0.5 }`; unknown → 1.
- Milestone status `MS`: `not_started`, `in_progress`, `blocked`, `awaiting_approval` "Awaiting approval", `complete` "Done", `done` "Done"; also `cancelled` (filtered out everywhere). `msDone(m) = complete || done`.
- Project state `PSTATUS`: `draft`, `active`, `on_hold` "On hold", `completed`; `cancelled` is filtered but not selectable.
- Project health `HEALTH`: `on_track` "On track", `at_risk` "At risk", `off_track` "Off track".
- `followUp.kind`: `decision` | `action` (anything not "decision" displays as action).
- Task `source`: `hub` (imported from Project Hub), `admin`, `team`, `workflow`. Project `source`: `hub`, `admin`, `workflow`. Milestone `source`: `hub`, `admin`, `workflow`, `team`.

### 3.2 Open / overdue / due soon
```js
isOpen(t) = t.status !== "done"                               // L311
late(t)   = isOpen(t) && t.due && dayDiff(t.due) < 0          // L315  (overdue)
```
- Overdue is always against `due` (for workflow tasks `due === originalDue`; `revisedDue` never changes `due`).
- "Due soon" varies by screen: Team overview KPI/attention = `0 ≤ dayDiff(due) ≤ 2` (L603); person stats `week` and project "Due in the next 7 days" = `0 ≤ n ≤ 7` (L364, L1151); Future-work safety net `n ≤ 7` (L335).
- `dueText(t)` (L343–352): done → `Done <fmtDate(completedAt)>` or `Done`; no due → `No due date`; past + `needsConfirmation` → `Past due <date> · needs confirmation`; past → `Overdue N day(s) (<date>)` + ` · revised to <date>` if `revisedDue`; 0 → `Due today`; 1 → `Due tomorrow`; else `Due <date>`. Badge red if `late(t)`.

### 3.3 Sort order of tasks `order(a,b)` (L353–356)
Status rank blocked 0, in_progress 1, not_started 2, done 3 → then priority weight desc → then `due` asc (missing = "9999").

### 3.4 Future work / Active-from (L317–342)
```js
leadDays(pr) = (v null/undefined/""/NaN) ? 7 : clamp(Number(v), 0, 365)   // pr.activationLeadDays
msActiveFrom(m) =
   m.activeFrom ? { date: m.activeFrom, src: "Set on the milestone" }
 : m.workStart  ? { date: addDays(m.workStart, -leadDays(project(m.projectId))),
                    src: l + " days before work starts (" + fmtDate(m.workStart) + ")" }
 : null
activation(t) = t.activeFrom ? { date: t.activeFrom, src: "Set on this task" } : msActiveFrom(milestone(t))
mustShow(t)   = late(t) || t.status === "blocked" || t.followUp?.kind === "decision"
                || (dayDiff(t.due) !== null && dayDiff(t.due) <= 7)
isScheduled(t)= isOpen(t) && activation(t) && activation(t).date > TODAY && !mustShow(t)
msScheduled(m)= msActiveFrom(m)?.date > TODAY && !msDone(m)
```
- Exceptions (never held back): overdue (including past-due "needs confirmation" items, since `late` uses `due`), blocked, waiting on a decision, due within 7 days.
- Done tasks are never scheduled.
- **[quirk]** The imported standard milestones use a field `start`, not `workStart`; the page ignores `start`, so only milestones with `workStart`/`activeFrom` schedule anything (currently Lifestyle Tradie Q2–Q4 and generated workflow projects).
- "Working views" use `tasksOf(pid)` = `personId === pid && !isScheduled(t) && (admin mode || !t.restricted)` (L314). Includes done tasks. Used by People, Workload, person cards, focus, check-in, Team "My work". Projects and Future work use all tasks. Overview counts use `S.tasks` filtered with `!isScheduled`.

### 3.5 Person stats `stats(pid)` (L357–368)
On `all = tasksOf(pid)`, `open = all.filter(isOpen)`:
- `open`, `ns`, `ip`, `bl` (counts by status among open), `done = all.length - open.length` (**all-time**, [quirk] labelled "done (14 days)" at L713 but not filtered), `overdue = open.filter(late)`, `week = open with 0 ≤ dayDiff(due) ≤ 7`, `hi = open with priority critical|high`.
- **Load**: `load = Σ over open (W[priority] || 1) + (late(t) ? 1 : 0)`.

### 3.6 Workload labels (L370–371)
```js
loadLabel(l) = l === 0 ? ["No open tasks","none"] : l < 4 ? ["Low task load","light"]
             : l < 8 ? ["Medium task load","mod"] : ["High task load","heavy"]
maxLoad() = Math.max(8, max over all people of stats(p.id).load)   // bar width = min(100, load/maxLoad*100)%
```
Colours: none grey, light green, mod amber, heavy red.

### 3.7 Suggested today's focus (L373–395)
```js
score(t): s = 0
  n < 0          → s += 100 + min(-n, 30); why "Overdue 1 day" / "Overdue N days"
  else n ≤ 2     → s += 60;  why "Due today" | "Due tomorrow" | "Due in 2 days"
  else n ≤ 7     → s += 35;  why "Due this week"
  else n ≤ 14    → s += 15;  why "Due within 2 weeks"
  critical → +50 "Critical"; high → +30 "High priority"; low → −10 (no reason text)
  in_progress → +20 "Already in progress"
  milestoneId → +10 "Part of a milestone"
  no reasons → "Next in line (no due date or priority set)"
suggested(pid):
  list = tasksOf(pid) with status not_started|in_progress, scored,
         sorted by score desc, then due asc ("9999" if none)
  strong = count(score ≥ 30)
  n = list.length ≤ 3 ? list.length : min(5, max(3, strong))
  return list.slice(0, n)
```
Blocked tasks are excluded; a line says `N blocked task(s) need unblocking first; they're not counted as focus.`

### 3.8 Chosen focus (L396–414, L1829–1843)
- Candidates for `pid` today: `focus/<pid>_<TODAY>` (written by Admin) and any member doc whose claimed person is `pid` with `focus.date === TODAY`. Latest `at` wins. If the winner's `ids` is not an array (i.e. `null` from "Use the suggestion"), the suggestion is used.
- Items: first 5 ids that still exist in `S.tasks`, are assigned to `pid` and (team mode) not restricted. **[quirk]** done or scheduled tasks are not filtered out of a chosen focus.
- Header subtitle: chosen → `Set by <who|you> at <fmtTime>`; else `Suggested from priority, due dates and status` + (editable `. Adjust it if it's not right.` | `. Not yet confirmed by <First>.`).

### 3.9 Daily check-in text (L1603–1639)
Not stored anywhere; prepared and copied to clipboard for Flock.
- State `S.flow = { key: pid+"_"+TODAY, rating, edited:{}, today, week }`, reset when key changes.
- `today` default (until user edits the box): focus items as `- <title>` lines.
- `week` default (until edited): open, non-blocked `tasksOf(pid)` sorted by `order`, keeping `status === "in_progress" || dayDiff(due) ≤ 7` (includes overdue). If none → the focus items. Lines `- <title>`.
- Output:
```js
parts = []
if (isMonday()) parts.push("This week:\n" + week.trim())
parts.push("Today's priorities:\n" + today.trim())
if (rating) parts.push(rating + "/10")
return parts.join("\n\n")
```
- Rating buttons 1–10. Copy: `navigator.clipboard.writeText`, flash `Copied. Paste it into Flock.`; fallback selects the box: `Selected. Press Cmd+C (or Ctrl+C) to copy, then paste into Flock.`; if no rating, also `Tip: pick your rating out of 10 first`.
- Admin-only toggle `Preview the Monday version` / `Show today's version` (`S.forceMonday`).

### 3.10 Overview sets (L597–604)
```js
open      = S.tasks.filter(t => isOpen(t) && !isScheduled(t))        // all people, incl. restricted, incl. unassigned
sched     = scheduledTasks()
blocked   = open.filter(status === "blocked")
overdue   = open.filter(t => late(t) && !t.needsConfirmation)
toConfirm = open.filter(t => late(t) && t.needsConfirmation)
soon      = open.filter(0 ≤ dayDiff(due) ≤ 2)
doneWk    = S.tasks.filter(t => status==="done" && completedAt && dayDiff(completedAt) ≥ -7)
attention = blocked ++ overdue(not blocked) ++ toConfirm(not blocked) ++ soon(not late, not blocked)   // L617, no extra sort
```
- **New from the team** (L623–631): `S.tasks` with `source === "team"` and `dayDiff(createdAt.slice(0,10)) ≥ -7`; `S.milestones` with `source === "team"` and same rule. Count = both.
- **You're waiting on** (L646–658): `tasksOf(me().id)` open with a `followUp`, grouped by `followUp.personId`, each item `<title> (decision|action)`.

### 3.11 Project computations (L947–977, L1111, L1145–1157)
```js
projTasks(id) = S.tasks.filter(projectId === id)              // not removed; includes scheduled & done
projMs(id)    = S.milestones.filter(projectId === id && status !== "cancelled")
counts(ts)    = { total, done, in_progress, not_started, blocked, overdue: count(late), pct: total ? round(done/total*100) : null }
gaps(pr): "No outcome written" (!goal) · "No lead" · "No start date" · "No end date" (!target)
          · "No milestones" · "No tasks" · "Status not reviewed" (!health[pr.id] || !health.reviewed)
milestone at risk = !msDone(m) && m.due && dayDiff(m.due) ≤ 7 && (c.total === 0 || c.done < c.total)
```
- Progress counts every task in the project, scheduled included.
- Health: `mgmt/health.byProject[projectId] = { health, reviewed, at, by }`. Badge: missing → `Status not set`; else label + ` (default, not reviewed)` when `!reviewed`.

---

## 4. Screens

Header: logo, `Command Centre`, mode toggle `Admin | Team view` (only for admins, L210–213, L553). Yellow "Prototype" bar with status text (§2.6) and `How access works` (toggles the About panel, L1641–1655). Loading states: `Loading…`; after 10 s `This is taking longer than usual. Check you're signed in to Claude, then reload.` (L1878); `No team data loaded yet.` if snapshot has no people; `Open this page from its Claude link.` without `window.claude`.

### 4.1 Admin tabs (order, L582)
`Team overview` · `People` · `Projects` · `Events & workflows` · `Future work` · `Workload & delegate` · `Sign-ins`. Count pills: Future work = `scheduledTasks().length`; Sign-ins = pending `linkreq` count (L583). Hidden: meeting inbox (`mgmt/inbox` is not even loaded).

#### A1. Team overview (L597–669)
1. Eyebrow `fmtDate(TODAY)`, title.
2. KPIs: `Open tasks`, `Overdue` (red if >0), `Past due · needs confirmation` (only if >0), `Blocked`, `Due in the next 2 days`, `Done in the last 7 days`.
3. Scheduled callout if any: `<n> scheduled task(s) kept out of today's workload until they're due to start · next activates <earliest activation date>` + `Future work →`.
4. **Needs your attention**: task rows with person (order in §3.10). Empty: `Nothing blocked, overdue or due in the next two days.`
5. **New from the team** (only if any): count, explainer, milestone cards (editable: status select + Remove/Confirm remove/Keep) then task rows.
6. **Everyone**: legend; person cards for people with ≥1 task in `tasksOf` (done included), sorted by load desc then name. Card (L679–690): name, role, stacked status bar (ns/ip/bl/done), `open / not started / in progress / blocked / done` numbers, `<n> overdue`, `Top focus: <first focus item>`, `Next due: <dueText of earliest-due open task>`. Then `No tasks recorded yet (n):` linked names + `Their work isn't captured here yet, so this doesn't mean they have capacity.`
7. **You're waiting on** (if any): card per person.
8. **Removed tasks (n)** collapsible (if any): sorted `removedAt` desc; `<title>` / `<person> · removed by <removedBy> · <fmtTime>`; `Restore`.

#### A2. People (L692–757)
- Left rail (all people sorted by name): name, open count coloured by load label, subline `N open · N blocked · N overdue` or `No open tasks`. On ≤820px a `<select>` `Name (N open)`.
- Default selection: first person (alphabetical) with any task, else first person.
- Detail: eyebrow role, name, `See <First>'s worklist as they see it →`; numbers `open, not started, in progress, blocked, done (14 days)` [quirk: all-time], `overdue` (if any), `due in 7 days`.
- Today's focus (read-only here).
- Groups (tasks sorted by `order`): `Blocked` (hidden if empty), `In progress`, `Not started`, `Done in the last 14 days` [quirk: all done tasks, no 14-day filter]. Empty group: `None.`
- `Milestones` (count): `milestonesOf(pid)` = owner is pid, not cancelled, not scheduled, (admin mode or not restricted) (L276–279). Empty: `No milestones yet. Add one for a bigger piece of work, then link tasks to it.` Team-added milestones get Admin status select + remove here (not in Projects).
- `Projects they lead`: projects with `leadId === pid` (`<name> · <goal>`). Empty: `Not leading a project yet. Tasks without a project show as "day-to-day".`

#### A3. Projects list (L979–1001)
- Lists `S.projects` (sorted by name, L1904) with status not `completed`/`cancelled`. `+ New project` opens the form inline.
- Card: name; health badge; state badge if not active; restricted badge; `Lead:`; `Dates: <start|No start> → <target|no end date>`; progress bar (done/ip/blocked/ns) + `<pct>% complete · d of t tasks done` (or `No tasks yet`); `milestones, tasks, done, in progress, not started, blocked, scheduled (if >0)`; `Missing: <gaps joined " · ">`.
- Empty: `No active projects yet.` Footer `Completed: <names>`.

#### A4. Project page (L1047–1099)
`← All projects`, eyebrow (`Project` / `Restricted project · management only`), name, `Edit project`.
- **Overview**: Outcome, Description, Lead, Start, End/target (`(passed)` or `· N days to go`), State; health badge + `Change status…` select; `Set by <by> · <time> · management only` if reviewed. **Progress** card: bar, `N milestones (n done)`, in progress, not started, blocked, overdue; `Missing information:`; **Project notes** (management only, newest first, add form).
- **Needs attention** (L1145–1171), grid of cards, each with count, first 8 items + `and N more`: `Overdue tasks`, `Blocked tasks`, `Due in the next 7 days`, `Tasks without an owner`, `Milestones at risk (due within 7 days or overdue, work outstanding)`, `Milestones with outstanding tasks`, `Milestones with no tasks yet`, `Milestones without an owner or due date`. Task line `<title> · <person|Unassigned> · <dueText>`; milestone line `<name> · due <date>|no due date · <owner|no owner>`. Empty: `Nothing overdue, blocked, due soon or unowned.` Plus static collapsible "Review: are any deliverables not captured yet?" with illustrative stage list.
- **Milestones (n)** + `+ Add milestone`; each block (L1108–1129): status badge (awaiting_approval shows as in-progress colour), due badge (red if past and not done), `At risk`, `Added by <First>` (team), `Scheduled · active from <date>` or `Active since <date>`; name, description, deliverable, `Owner: … · d of t tasks done · n blocked · n outstanding`; buttons `Open (n)`/`Hide tasks`, `Edit`; progress bar; when open, tasks sorted by `order` and `+ Add task to this milestone`. Empty: `No milestones for this project yet. …`. Footer: `N task(s) in this project aren't linked to a milestone. …`.
- **Who's doing what**: table per assignee (incl. Unassigned) sorted by name: Done, In progress, Not started, Blocked, Overdue, Progress bar; `(lead)` marker; row click → People.
- **All tasks (n)** + `+ Add task`; filters (L1173–1187): Group by (status | person | milestone | priority | due), Status (All | All open | each status), Person (Everyone | each assignee | Unassigned=`none`), Milestone (All | No milestone | each), Priority, Show (`All (full plan)` | `Active only` = open & not scheduled | `Scheduled only`). `Clear filters` keeps grouping. Group order: status blocked→in_progress→not_started→done; priority critical→low; due buckets `Overdue`, `Due within 7 days`, `Due within 30 days`, `Later`, `No due date`, `Done`; person/milestone alphabetical by label. Empty: `No tasks match these filters.` / `No tasks in this project yet.`
- **Project history**: `pr.log` newest first `<time> · <who>: <text>`; empty text explains tasks keep their own history.

#### A5. Events & workflows — see §6.

#### A6. Future work (L865–883)
- Intro text; `Only you can see this tab.`
- List = `scheduledTasks()` sorted by activation date, then due.
- Table: Activates, In (`N days`), Project (`Day-to-day` if none), Milestone (`—`), Task, Owner, Original due (`t.due` or `No due date`). Row click opens the task row below and scrolls to it.
- Then sections `Activates <date> (n) · in N days` with full task rows (all editing works).
- Empty: `No scheduled work. Set Work starts or Active from on a milestone (Projects → milestone → Edit) to schedule its tasks.`

#### A7. Workload & delegate (L885–912)
- Table, all people sorted by load desc then name: Person (+role), Load (bar + label), Open, Critical/high, Overdue, Blocked, Due in 7 days (blank when 0), Top focus. Row click → People.
- Callout `Fewest open tasks right now: <names>` = people with `open > 0 && load < 4`.
- **Delegate a new task** form — see §5.1.

#### A8. Sign-ins (L915–941)
Explainer + leadership-mode callout. **Waiting for approval (n)**: Claude account name + first 10 chars of id, `Asks to be <Name>` (warning `⚠ Already linked to <other accounts>` if another claim has that person), When, buttons (owner only). Empty: `No requests waiting.` **Approved sign-ins (n)**: account, linked person, role badge `Admin`/`Team member`, `<time> · <approvedBy>`, `Make team member|Make admin`, `Remove`. Empty: `No one is linked yet.`

### 4.2 Team view (L1532–1602)
Rendered for team members (always) and for admins in Team mode (preview).
- Admin: preview picker card. Team member without claim → claim screen. Person missing → `Pick a person to preview their worklist.` / `Your name isn't on the team list here. Ask Monica.`
- Header: eyebrow date, `Hi <First>`, `<n> open task(s), <n> overdue, <n> blocked.` or `You have no open tasks.`
- Tabs `My work` | `Team work` (stored as `teamTab`).

**My work**
1. Daily check-in (§3.9).
2. Today's focus (editable): `Adjust`/`Cancel` → picker of `tasksOf(pid)` not_started/in_progress sorted by `order`, pre-checked current focus, `Suggested` badge on suggested ones, `Pick up to 5 for today.`, `Save today's focus`, `Use the suggestion`.
3. `+ Add a task` → "New task for me" form (§5.2).
4. `My milestones` (same `milestonesOf`; non-editable).
5. `My tasks` groups (non-empty only): `Blocked`, `In progress`, `To do`, `Done recently` [quirk: all done tasks]. Empty: `Nothing assigned to you yet.`

**Team work** (L1574–1590): tasks not restricted, open, not scheduled, with a personId. One `<details>` per person (name-sorted; own one open, `(you)`), summary `N open · N in progress · N blocked`; items: status badge, title, `where · dueText`, blocked reason. Read-only. Empty: `No open team work right now.`

### 4.3 Task row and detail (L759–851) — shared component
**Row head**: status badge, priority badge (not for normal), due badge (not for done), `Management only` (admin mode, restricted), `Added by <First>` (source team), `Scheduled · active from <date>` (admin mode, scheduled); title (struck through when done); meta `<Person> · ` (when `showPerson`) + `where(t)` (`Project › Milestone`, `Milestone: X (no project yet)`, or `No project yet · day-to-day`) + ` · Blocked: <reason>` + ` · Marked done by <completedBy>`. Admin mode: quick `Remove` button on the row.

**Body**: description or `No description yet.`; key/value list: Assigned to, Project (+goal), Project lead, Milestone (`name · due <date> · d of t tasks done`), then **either** `Original due` (+ rule) and `Revised target … · agreed by <revisedBy>` (workflow tasks: `originalDue !== undefined`) **or** `Due`; `Source` (+owner in source, ⚠ flag) when `sourceLabel`; admin-only `Active from` (`Active now (no activation date)` / `<date> · Scheduled · in N days` / `Showing early (overdue, blocked, decision or due within 7 days)` / `Active since <date>` + src); Priority; `Waiting on <Name> (decision needed|action needed)`; `Depends on: Not tracked yet`.

**Controls** if `canUpdate = S.isAdmin || (t.personId === S.myClaim && !t.restricted)` else `Only <Name> or Admin can update this task.` Label `Update for <First> (recorded as <byLabel>)` when an admin updates someone else's task. Status buttons; needs-confirmation line + admin button `Confirm: not done yet (overdue)`; blocked-reason form; admin-mode fields: `Revised target (original stays)` (workflow tasks) or `Due date`, `Priority`, `Reassign to` (`Name · N open`), `Active from (this task only)` + hint `Leave blank to follow the milestone (<date>).`, `Edit title and description`.

**Notes and progress**: public notes + (admin mode) internal notes, sorted by `at`; `<who> · <time>` + ` · internal, Admin only`. Form: textarea (required) + admin checkbox `Internal (Admin only, hidden from the team view)`.

**Remove**: admin mode or `ownTask` (team member edit/remove button row).

**Activity**: `t.log` newest first, `<time> · <who>: <text>` (internal entries hidden in team mode).

---

## 5. User actions: fields, validation, writes, log text

Log entry shape on tasks: `{ at, by, text, asAdmin, internal: false, onBehalfOf? }` (team overlay entries become `{ at, by: <name>, text }`). Project log entries: `{ at, by, text }` only (L1220–1223). Every admin task update also writes `updatedAt`, `updatedBy = who(entry)` and the whole new `log` array.

| # | Action | Who / where | Fields & validation | Write | Log text (exact) | Flash |
|---|---|---|---|---|---|---|
| 5.1 | **Delegate a new task** (L1864–1875) | Admin, Workload tab | Task (required, ≤300, trimmed), Description (≤4000), Assign to (required; else flash `Choose who it's for`), Priority (default normal), Due, Project (incl. restricted) | `add` to `tasks` or `mgmt/restricted/tasks` (if project restricted; then `restricted:true, viaProject:true`). Doc: title, description, personId, createdBy=me().id, projectId, milestoneId:null, due, status:not_started, priority, blockedReason:"", completedAt:null, completedBy:"", restricted, followUp:null, notes:[], log, source:"admin", createdAt, updatedAt, updatedBy | `Created and assigned to <Full Name>` | `Assigned to <Name>`; form resets. On choosing a person, helper text: `<Name> has N open (H critical/high, O overdue, B blocked) · <Low task load> load. Current focus: a; b; c.` [quirk: "task load load"] |
| 5.2 | **Add a task (team)** (L1844–1863) | Team "My work" | Task (required ≤300), Details (≤4000), Due, Priority, Milestone (open, non-cancelled, standard milestones; person's own first), Project (standard only). If a milestone is chosen its project overrides the project select. | Member: `member/<acct>.tasks[<mId>] = {title, description, projectId, milestoneId, due, priority, createdAt}` | member log: none at creation (merge synthesises `Added this task`) | `Task added` |
| 5.2b | Add a task in a preview | Admin, Team mode | same | `add` to `tasks`: fields + `personId=<previewed>`, `createdBy=me().id`, `source:"admin"`, `onBehalfOf=<previewed>`, status not_started etc. | `Added this task` (with `onBehalfOf`) | `Task added for <First> (recorded as <byLabel>)` |
| 5.3 | **Add task in project / milestone** (L1290–1301) | Admin, Project page | Task (required ≤300), Description (≤4000), Assign to (optional), Milestone (project's), Priority, Due | `add` to `taskCol(pr)`; restricted project → `restricted:true, viaProject:true`; `source:"admin"` | `Created and assigned to <Name>` or `Created (no owner yet)` | `Task added` + ` for <First>` |
| 5.4 | **Change status** (L487–496, L1736–1740) | Admin or assignee | Clicking the current status does nothing; `Blocked` toggles reason form | Admin: patch `{status, blockedReason ("" unless blocked), completedAt (ISO if done else null), completedBy (who() if done else ""), statusAt}`. Team: `member.status[taskId] = {status, blockedReason, at}` | done: `Marked done` or, Admin mode on someone else's task, `Marked done on <First>'s behalf`; blocked: `Marked blocked: <reason>`; else `Status changed to <Label>` | done: `Done. Nice work.` or `Done, recorded as <byLabel> for <First>`; else `Saved: <Label>` |
| 5.5 | **Blocked reason** | same | `reason` text required (HTML `required`), sliced to 1000 | as 5.4 with status blocked | `Marked blocked: <reason>` | `Saved: Blocked` |
| 5.6 | **Add note** (L497–516) | Admin or assignee | text required, trimmed, ≤4000; Internal checkbox (admin mode only) | Admin public: `notes` += `{text, by, at, internal:false, onBehalfOf?}` via `update()`. Internal: `mgmt/internal/notes/<taskId>` `set({taskId, notes:[…all]})`, note `internal:true`, **no task log**. Team: `member.notes[taskId]` += `{text, at}` (no log) | Admin public: `Added a progress note` | `Note added` / `Internal note added (Admin only)` |
| 5.7 | **Edit title/description** (L1813, L858) | Admin (admin mode) or ownTask | Title required ≤300 trimmed; description ≤4000 | Admin: `update()`; team own task: `member.tasks[id].title/description` | `Edited the title or description` | — |
| 5.8 | **Remove task** (L443–450) | Admin (row button or body), team only own un-adopted tasks | no confirmation; Undo in flash (6 s) | patch `{removed:true, removedAt, removedBy: who(...)}`; team: `member.tasks[id].removed=true, removedAt` | `Removed this task` | `Removed: <title ≤60>` + Undo |
| 5.9 | **Restore task** (L451–457) | Admin (Removed list / Undo) | — | patch `{removed:false, removedAt:null, removedBy:""}` | `Restored this task` | `Restored: <title ≤60>` |
| 5.10 | Due date (L1803) | Admin mode, non-workflow tasks | date or empty | `{due}` | `Due date changed to <fmtDate>` / `Due date removed` | — |
| 5.11 | Revised target (L1785–1789) | Admin mode, workflow tasks | date or empty | `{revisedDue, revisedSource:"agreed"|null, revisedBy: byLabel()|null}`; `due`/`originalDue` untouched | `Revised target set to <date> (original due <date|none> kept)` / `Revised target removed` | — |
| 5.12 | Priority (L1804) | Admin mode | enum | `{priority}` | `Priority changed to <Label>` | — |
| 5.13 | Reassign (L1805) | Admin mode | person; ignored if unchanged | `{personId}` | `Reassigned from <Old|Unassigned> to <New>` | `Reassigned to <Name>` |
| 5.14 | Task Active from (L1799–1802) | Admin mode | date or empty | `{activeFrom}` | `Active from set to <date>` / `Task's own active-from date removed (follows the milestone)` | `Scheduled: shows in the workload from <date>` / `Active now` / `Follows the milestone again` |
| 5.15 | Confirm not done (L1697) | Admin mode, past-due `needsConfirmation` task | — | `{needsConfirmation:false}` | `Confirmed not done: now overdue against the original date` | — |
| 5.16 | **Today's focus** (L1829–1843) | Admin (any person, incl. preview) or member (self) | up to 5 ids (extra dropped, flash `Kept the first 5`); "Use the suggestion" saves `ids:null` | Admin: `focus/<pid>_<TODAY>` `set({personId, date, ids, at, by, onBehalfOf?})`. Member: `member.focus = {date, ids, at}` | none | `Today's focus saved` / `Back to the suggestion` |
| 5.17 | **New / edit project** (L1227–1254) | Admin | Name required ≤160; Outcome ≤2000; Description ≤5000; Lead; Start; End (error `The end date can't be before the start date` if target < start); State (default active); Activation lead days (blank → 7, clamp 0–365); Restricted checkbox | Create: `add` to `projects` or `mgmt/restricted/projects` with `source:"admin", priority:"normal", createdAt, restricted?`. Edit: `update` changed fields + `log`, `updatedAt`; then `moveProject` if restricted flag changed | Create: `Created this project` + ` (restricted)`. Edit: `Changed <list>` with names name, outcome, description, lead, start date, end date, state, activation lead + ` (lead: <Name|none>)` if lead changed (activation lead change from unset→7 is ignored) | `Project created` / `Project saved` |
| 5.18 | **New / edit milestone** (L1272–1289) | Admin, Project page | Name required ≤160; Description ≤5000; Deliverable ≤2000; Owner; Due; Status (not_started, in_progress, awaiting_approval, complete); Work starts; Active from. No date validation. | Create: `add` to `milestones` or `mgmt/restricted/milestones` with `projectId, source:"admin", createdAt, sort = current count, restricted?`. Edit: `update`. Both carry `updatedAt, updatedBy` | On **project** log: `Added milestone: <name>` / `Edited milestone: <name>` | `Milestone added` / `Milestone saved` |
| 5.19 | Team-milestone status / remove (L1791–1797, L1722–1730) | Admin, People/overview cards for `source:"team"` milestones | status not_started/in_progress/blocked/done; remove needs Confirm | status: `update({status, updatedAt, updatedBy})`. Remove: each linked task `update({milestoneId:null})`, then delete milestone doc | tasks: `Milestone removed, task kept` | `Milestone: <Label>` / `Milestone removed; its tasks were kept` |
| 5.20 | **Project health** (L1302–1308) | Admin | on_track/at_risk/off_track | `mgmt/health` `set({byProject: {...all, [id]: {health, reviewed:true, at, by}}})` (whole map) | project log `Status set to <Label>` | `Status: <Label>` |
| 5.21 | Project note (L1309–1314) | Admin | text required ≤4000 | `mgmt/projnotes/notes/<projectId>` `set({projectId, notes:[…{text, by, at}]})` | none | `Note added (management only)` |
| 5.22 | Sign-in request / approve / decline / role / remove | §2.7 | | | | |
| 5.23 | Workflow draft / approve / discard | §6.4 | | | | |

---

## 6. Events & workflows (Admin)

### 6.1 Data: `mgmt/eventref` (single doc, loaded in `startAdmin`, L1977–1980)
```ts
SRC:   { [code: "CAL"|"FLOW"|"LEAD"|"LOV"|"SHEET"|"TEST"|"WWF"]: string }   // source document names
TIERS: { [id: "small"|"medium"|"big"|"plat"]: { label, leadDays: number|null, leadText, rule, src } }
        // small 28 "4 weeks"; medium 35 "5 weeks"; big 100 "100 days"; plat null "—"
ETYPES: [{ id, label, tier: tierId|null, wf: wfId|null, info }]            // 22 types; wf only for ww, dd, conf
COMPS: { [code]: label }  // CALL, EML, GFX, LIV, LST, ONL, PHY, REC, REG, SOC, SPK
WF: { [id: "conf"|"dd"|"ww"]: {
        label, type, monthly?: true, notes?: string[],
        yearly?: [{ t, when, src }], sheetOnly?: [{ t, when, src }],
        stages: [{ name, scope?: "month"|"session",
          steps: [{ id, t /*title*/, txt /*timing text*/, c /*COMPS code*/, src, owner?, desc?, flag?, gate?,
                    when: { k: "before"|"day"|"after"|"first"|"month1"|"prev26"|"q4prev", d?: number } }] }] } }
CAL_EVENTS: [{ key, title, type /*ETYPES id*/, start: "YYYY-MM-DD", end?: "YYYY-MM-DD", src /*SRC code*/ }]   // 12 events
```
Other event docs: `mgmt/eventtypes` `{ tiers: { [typeId]: tierId } }` (Admin tier overrides, L1776–1781); `mgmt/drafts/events/<proposalKey>` (§6.4).

Workflows in the export: **conf** 11 stages / 45 steps (C01 `q4prev`; 90/70/60/40/30/21/7 days before; promo series 30→day; day; 1 day after), **dd** 5 stages / 21 steps (42, 28, 21, 14, 7, 1 days before; day; 2/3/7 days after), **ww** monthly: `Month set-up` (scope month; prev26, first−35/28/21/14, month1) and `Each session` (scope session; 28/14/7/2 before, day, 1/2 after).

Helpers: `tierOf(typeId)` = override in `S.evTypeTier` if defined else `etype.tier` (L1325). `srcLabel(s)` (L1326) replaces each token `SHEET|TEST|LEAD|FLOW|WWF|CAL|LOV` with the last ` · ` segment of `SRC[token]`, then `BB Events Management Sheet` → `Events sheet` (e.g. `SHEET R26` → `Sheet1 R26`, `LEAD R5` → `LEAD TIME R5`).

### 6.2 Sub-tabs (L1372–1446)
`Calendar events` (default) · `Event types & tiers` · `Shared components` · `Workflows` · `To confirm`. Loading: `Loading the event reference (stored privately for Admin)…`.
- **Calendar events**: callout (2027 Master Calendar V2), table in CAL_EVENTS order: Date (`fmtDate(start) – fmtDate(end) YYYY`), event + source, type label, `Tier label · leadText` or `Needs review`, workflow status (`No workflow yet` if tier but no wf, `Type needs review` if neither; `Approved · project created` / `Draft` / `Not generated`), button `Preview workflow` or `Open`.
- **Event types & tiers**: tier cards (label, lead time, rule, member types, source); types table; tier column is a select only when the sheet has no tier or it's overridden (`Needs review` + tiers; `set by you`). Writes `mgmt/eventtypes` (flash `Tier set` / `Back to Needs review`).
- **Shared components**: per component, rows across `dd`, `ww`, `conf` (hard-coded order) with Workflow, Step, Timing, Owner (`Not stated`), Source.
- **Workflows**: per WF: label + step count, notes, stages (scope `(once per session)`/`(once per month)`), step lines with timing, component, owner, source, ⚠ flag; yearly set-up and spreadsheet-only lists.
- **To confirm**: every step flag; WF notes matching `/confirm|differ|longer/i`; plus fixed rows (owners, unclassified event types list, 2027 data source).

### 6.3 Generating a proposal `proposal(ev)` (L1331–1369)
```js
wf = WF[etype(ev.type).wf]; if none → null
sessions = [ev]; key = ev.key
name = ev.title + " · " + fmtDate(ev.start) + (ev.end ? " – " + fmtDate(ev.end) : "") + " " + year
if (wf.monthly) {                       // Workshop Wednesday
  sessions = CAL_EVENTS of type "ww" in the same YYYY-MM, sorted by start
  key  = "ww-month-" + YYYY-MM
  name = "Workshop Wednesday · " + "<Month YYYY>"   // en-AU long month
}
first = sessions[0].start; monthStart = first.slice(0,8) + "01"
due(when, s):
  before → addDays(s.start, -d)
  day    → s.start
  after  → addDays(s.end || s.start, +d)
  first  → addDays(first, -d)
  month1 → monthStart
  prev26 → 26th of the month before monthStart
  else (q4prev) → null                      // no date; "date to confirm"
per stage: targets = scope === "session" ? sessions : [sessions[0]]
  per target × step → task {
    key: step.id + (scope==="session" ? "-" + s.start : ""),
    title: step.t + (scope==="session" && sessions.length > 1 ? " · " + fmtDate(s.start) : ""),
    comp, rule: step.txt, due, ownerRole: step.owner||"", desc, src, flag, gate,
    past: due && due < TODAY, weekend: due && isWeekend(due) }
  stage.workStart = earliest dated task due; stage.due = latest
tier = TIERS[tierOf(wf.type)]; prepStart = tier.leadDays ? addDays(first, -tier.leadDays) : null
earliest = min stage.workStart; leadConflict = prepStart && earliest && earliest < prepStart
```
- No weekend/holiday adjustment; weekend dates only flagged `Weekend`.
- Preview stage header: `Work starts <date> · active from <workStart − lead> (scheduled|active now)` or `No dated steps`.
- Summary: `N tasks · M milestones · P already past their original date (will show as Needs confirmation)`; tier line `<label> · lead time <leadText> → prep starts <date>`; warning `⚠ The earliest step (<date>) is before the tier's prep start: lead time to confirm.`; gate badge `Gate: speakers confirmed`.

### 6.4 Preview → draft → approve (L1449–1511, L1700–1710, L1782–1784)
1. **Preview** (no draft): eyebrow `Preview · nothing saved yet`; button `Save as draft for review`.
2. **Save draft**: `mgmt/drafts/events/<proposalKey>` `set({ status:"draft", evKey, owners:{}, excluded:{}, leadDays:7, createdAt, createdBy: byLabel() })`. Flash `Draft saved. Only you can see it until you approve it.` Eyebrow `Draft · not visible to the team`.
3. **Edit draft** (each change merges and `set`s the whole draft): include checkbox per task → `excluded[taskKey]=true`; `Assign to` per task → `owners[taskKey]=personId`; Activation lead (0–365) → `leadDays`. **[quirk]** the lead input is enabled in plain preview too, and changing it creates a draft doc without `status`, which the UI then treats as a draft.
4. **Approve & create project** (`approveDraft`): deterministic ids, so retrying won't duplicate.
   - `projects/wf-<key>` (always standard, never restricted): `{ name, goal:"", description: "Generated from the <wf.label> workflow for the calendar event \"<title>\" (<start>[ to <end>]).", leadId: me().id, start: sessions[0].start, target: ev.end || last session start, status:"active", priority:"normal", source:"workflow", workflow: wfId, event: {key,title,start,end|null,source: SRC label}, activationLeadDays: lead, createdAt, log:[{at,by,text:"Created from the <wf.label> workflow (approved draft)"}] }`.
   - Per stage `i` with ≥1 included task: `milestones/wf-<key>-m<i+1>` (index from the full stage list, so gaps are possible) `{ projectId, name: stage.name, description:"", deliverable:"", ownerId:null, due: latest included due, workStart: earliest included due, activeFrom:null, status:"not_started", sort:i, source:"workflow", createdAt }`.
   - Per included task: `tasks/wf-<key>-<taskKey>` `{ title, description: step.desc, personId: owners[key]||null, createdBy, projectId, milestoneId, due, originalDue: due, revisedDue:null, status:"not_started", priority:"normal", blockedReason:"", completedAt:null, completedBy:"", restricted:false, followUp:null, notes:[], needsConfirmation: past, ownerRole, component, sourceRef: step.src, sourceLabel: srcLabel(src), sourceFlag: flag, rule: step.txt, log:[{…, text:"Created from the <wf.label> workflow (<srcLabel>)", asAdmin:true}], source:"workflow", hub:null, createdAt, updatedAt, updatedBy }`.
   - Then draft `{ status:"approved", projectId, approvedAt }`. Flash `Approved: <name> created`. Approved view: inputs disabled, `Open the project →`.
   - Activation afterwards: task has no `activeFrom`; milestone `workStart` − project `activationLeadDays` (§3.4). Past-due steps are `late` and therefore always visible, shown as `Past due … · needs confirmation` until confirmed not done (5.15) or marked done.
5. **Discard draft**: delete the draft doc; flash `Draft discarded`.

---

## 7. Data model per collection

Types: `id` = doc id; `date` = `YYYY-MM-DD`; `ts` = ISO UTC string; `pid` = person id (uuid from snapshot).

| Collection (db path) | Fields |
|---|---|
| `meta/snapshot` | `people: [{ id, name, role (job description text), admin: bool, confidentialCount (unused) }]`, `snapshotAt: ts` |
| `projects/<id>`, `mgmt/restricted/projects/<id>` | `name`, `goal`, `description`, `leadId: pid|null`, `deliveryLeadId` (unused), `start: date|null`, `target: date|null`, `status: draft|active|on_hold|completed(|cancelled)`, `priority: normal|high` (not editable in UI), `activationLeadDays: number` (default 7), `source: hub|admin|workflow`, `restricted?: true`, `workflow?`, `event?: {key,title,start,end,source}`, `log: [{at,by,text}]`, `createdAt`, `updatedAt` |
| `milestones/<id>`, `mgmt/restricted/milestones/<id>` | `projectId`, `name`, `description`, `deliverable`, `ownerId: pid|null`, `due: date|null`, `status: not_started|in_progress|blocked|awaiting_approval|complete|done|cancelled`, `workStart: date|null`, `activeFrom: date|null`, `start` (imported; **ignored**), `sort: number`, `source`, `restricted?`, `createdAt`, `createdByPerson?` (team), `updatedAt`, `updatedBy` |
| `tasks/<id>`, `mgmt/restricted/tasks/<id>` | `title`, `description`, `personId: pid|null`, `projectId|null`, `milestoneId|null`, `due: date|null`, `status`, `statusAt: ts`, `priority`, `blockedReason`, `completedAt: ts|null`, `completedBy: string` (who label), `restricted: bool`, `viaProject?: bool`, `followUp: {kind: decision|action, personId}|null`, `notes: [{text, by, at, internal:false, onBehalfOf?}]`, `log: [{at, by, text, asAdmin, internal, onBehalfOf?}]`, `removed?`, `removedAt?`, `removedBy?`, `activeFrom?: date`, `source`, `createdBy: pid|null`, `createdByPerson?` (team), `onBehalfOf?` (pid), `createdAt`, `updatedAt`, `updatedBy`, `hub`/`hubNotes` (imported, unused). Workflow tasks add `originalDue`, `revisedDue`, `revisedSource: "agreed"|null`, `revisedBy`, `needsConfirmation: bool`, `ownerRole`, `component`, `sourceRef`, `sourceLabel`, `sourceFlag`, `rule` |
| `focus/<pid>_<date>` | `personId`, `date`, `ids: string[]|null`, `at`, `by`, `onBehalfOf?` |
| `member/<accountId>` | see §2.4 |
| `claims/<accountId>` | `personId`, `role: admin|team`, `at`, `approvedBy`, `requestedAt`, `roleAt?`, `roleBy?` |
| `linkreq/<accountId>` | `personId`, `at` |
| `mgmt/health` | `byProject: { [projectId]: { health: on_track|at_risk|off_track, reviewed: bool, at, by } }` (imported defaults `by:"Project Hub default", reviewed:false`) |
| `mgmt/internal/notes/<taskId>` | `taskId`, `notes: [{text, by, at, internal:true, onBehalfOf?}]` |
| `mgmt/projnotes/notes/<projectId>` | `projectId`, `notes: [{text, by, at}]` |
| `mgmt/eventref` | §6.1 |
| `mgmt/eventtypes` | `tiers: {[typeId]: tierId}` |
| `mgmt/drafts/events/<key>` | `status: draft|approved`, `evKey`, `owners`, `excluded`, `leadDays`, `createdAt`, `createdBy`, `projectId?`, `approvedAt?` |
| `mgmt/inbox` | meeting-inbox items (`kind`, `title`, `owner`, `when`, `flags`, `triage`); **not loaded or shown** |
| `checkins/<id>` | legacy `{personId, days:{[date]:{at, mood, today, week}}}`; **not used** |

Suggested Supabase mapping: one table per collection; `member` overlays become rows (`task_status_overrides`, `task_member_notes`, `task_member_log`, `member_tasks`, `focus`) keyed by user and task — or, better, give team members RLS-limited direct writes to the status/notes/log of tasks assigned to their linked person and drop the overlay merge. Restricted data can be one table with a `restricted` column plus RLS, instead of separate storage paths and the copy-and-delete move.

---

## 8. Things to decide or fix in the rebuild (summary of [quirk]s)
1. `TODAY` fixed at load; timestamps converted to dates in UTC rather than Manila (§1).
2. "Done (14 days)" / "Done in the last 14 days" / "Done recently" show all done tasks (L713, L718, L1564).
3. Imported milestones carry `start`, but scheduling reads `workStart` only.
4. Chosen focus can contain done or scheduled tasks (L409–411).
5. Workflow preview's lead input creates a status-less draft (L1462, L1782).
6. Delegate helper text says "… task load load" (L1772).
7. Team members' notes and own-task creation are not logged in their overlay; Admin internal notes and project notes are not logged either.
8. Project log entries lack `asAdmin`/`onBehalfOf`.
9. `q4prev` steps get no due date (C01), so their stage milestone has no `workStart`/`due`.
10. Approved admins can see everything (leadership mode); real isolation needs RLS.
