# Command Centre: full export

Exported 2 Dec 2026 from the live Claude artifact **Project Hub Command Centre**
(https://claude.ai/artifact/BPGwpb8fXuE8K3uthuiTh9), **version 13** (version id 1796115949-e6c5, "leadership mode").

This folder is the whole project: the page code, the access rules, every record in its database, an offline copy you
can open and use, screenshots, the planning documents behind it, and the tools used to test it.

> **Confidential.** `data/` and `offline/` contain everything in the Command Centre, including restricted projects
> (Lifestyle Tradie), management-only tasks and team sign-ins. Don't share this folder or the zip outside leadership.
> It is excluded from git (`.gitignore`).

---

## What's in the folder

| Path | What it is |
|---|---|
| `source/index.html` | The page's complete code (HTML, CSS and JavaScript in one file). This is the file Claude publishes. |
| `live-page/index.html` | The page exactly as served by Claude for version 13: the same code inside Claude's standard page wrapper. Kept as proof the source matches what's live. |
| `rules.json` | The database access rules and capabilities the live page is published with. |
| `data/` | Every database record (84 documents), one JSON file per record, in folders that mirror the database paths. |
| `offline/command-centre-offline.html` | A working copy of the Command Centre with all the exported data built in. Opens as Admin. |
| `screenshots/` | 11 screenshots of the Admin and Team views, taken from the offline copy. |
| `docs/` | Planning documents: Future work visibility, calendar integration plan and step 1, and the Conference workflow draft. |
| `tools/` | `build-offline.cjs` rebuilds the offline copy from `data/`; `test-harness-build.cjs` and `serve.cjs` are the local access-test harness used to test the Admin, team member, Editor and link-viewer experiences. |

---

## Opening the offline copy

1. Double-click `offline/command-centre-offline.html` (Chrome or Firefox work best).
2. It opens as Monica (Admin) with all exported data. The red bar at the top confirms it's the offline copy.
3. Everything works: tabs, projects, Future work, Events & workflows, Team view preview, editing.
   Changes are kept only in that browser and **never reach the live page**. "Reset to the exported data" in the red bar undoes them.
4. Fonts load from Google Fonts, so without internet the page uses fallback fonts (layout still works).

To rebuild it after changing `data/` or `source/`: `node tools/build-offline.cjs` (needs Node.js).

---

## What the Command Centre does

**Admin view** (Monica, plus anyone approved as an admin)
- **Team overview:** open, overdue, blocked and due-soon counts; Needs your attention; New from the team; everyone's cards; who you're waiting on; removed tasks with restore.
- **People:** each person's tasks by status, today's focus, milestones and projects they lead; "See their worklist as they see it".
- **Projects:** every project with progress, gaps and health; a project page with overview, needs attention, milestones, who's doing what, all tasks (filter and group), project notes (management only) and history. Projects can be marked **Restricted**, which moves the project, its milestones and tasks into management-only storage.
- **Events & workflows:** 2027 calendar events (from the 2027 Master Calendar V2), event types and tiers (LEAD TIME sheet), shared components, the Deep Dive, Workshop Wednesday and Conference workflows, items to confirm, and the preview → draft → approve flow that generates a project with milestones and tasks (original due dates kept, revised targets separate, past steps flagged "needs confirmation").
- **Future work:** tasks not active yet, grouped by their Active-from date (milestone work start minus the project's activation lead, default 7 days, or set on the task). Overdue, blocked, decision and due-within-7-days work is never held back.
- **Workload & delegate:** task load per person (Low / Medium / High task load = open tasks weighted by priority), and a form to assign new work.
- **Sign-ins:** approve or decline sign-in requests as admin or team member, change roles, remove links.

**Team view** (each approved team member)
- **My work:** daily check-in text to copy into Flock (Mondays: this week + today; other days: today; ends with the rating, e.g. "8/10"), today's focus (suggested, adjustable), add a task, my milestones, my tasks by status with status, blocked reason and notes.
- **Team work:** everyone's current standard work, read-only. Restricted and scheduled work never appears.

---

## Access model (version 13, leadership mode)

**Sharing.** Private: only Monica and the people she invites. Claude sharing offers Viewer, Commenter and Editor
on this account (no Contributor), so anyone who needs to use the page must be an Editor.

**Database rules** (`rules.json`):

| Path | Read | Write | Meaning |
|---|---|---|---|
| everything (default) | Contributor and above | Editor and above | Viewers and Commenters see no data at all |
| `mgmt/…` | Editor and above | Editor and above | Restricted projects, management-only tasks, internal notes, project status and notes, event reference, drafts |
| `checkins/…` | owner only | owner only | Old check-in storage, kept private (no longer used) |
| `linkreq/…` | Editor and above | Editor and above | Sign-in requests (each person can read and write only their own) |
| `member/…` | Contributor and above | owner | Team members' own records (each person can write only their own) |

**People and roles**
- The **page owner** (Monica) is always Admin and is the only one who can approve sign-ins, choose admin or team member, and remove links.
- **Admins** (approved with role "admin"; currently Joshua Taylor and Irvin Garcia) get the full Admin view. Their changes are logged under their own name, e.g. "Joshua (Admin)", and "for Albert" when made in someone's preview.
- **Team members** (role "team") never write shared tasks. They save only to their own record (`member/<their account>`): status, blocked reason, notes, tasks they add and today's focus. The page applies a status change only for tasks assigned to the person Monica approved for that account.
- **Leadership-mode limit:** every Editor can technically read Admin information under these rules, so only people trusted as admins should be Editors until the team setup is agreed.

---

## Data model (`data/`)

Each file is one record; the folder path is the database path and the file name is the record id.

| Database path | Records | Contents |
|---|---|---|
| `meta/snapshot` | 1 | `people` (id, name, role, admin flag) and `snapshotAt` |
| `projects/<id>` | 9 | name, goal, description, leadId, start, target, status, priority, activationLeadDays, source, log |
| `milestones/<id>` | 9 | projectId, name, description, deliverable, ownerId, due, status, workStart, activeFrom, sort, source |
| `tasks/<id>` | 29 | title, description, personId, projectId, milestoneId, due, status, statusAt, priority, blockedReason, completedAt/By, notes, log, removed, source, createdBy, onBehalfOf; workflow tasks also originalDue, revisedDue, needsConfirmation, component, sourceRef, rule |
| `mgmt/restricted/projects/<id>` | 1 | Lifestyle Tradie partnership (restricted) |
| `mgmt/restricted/milestones/<id>` | 4 | Lifestyle Tradie Q1–Q4 milestones |
| `mgmt/restricted/tasks/<id>` | 25 | Management-only tasks (16 Lifestyle Tradie, marked `viaProject`; 9 of Monica's own restricted tasks) |
| `mgmt/eventref` | 1 | Event reference: sources, tiers, event types, components, workflows (dd, ww, conf), 2027 calendar events |
| `mgmt/health` | 1 | Project status per project (management only) |
| `mgmt/inbox` | 1 | Meeting inbox preview (tab hidden until it has a working flow) |
| `claims/<account id>` | 2 | Approved sign-ins: personId, role, approvedBy, at |
| `checkins/<id>` | 1 | Legacy check-in record (no longer used) |

Empty at export time: `focus`, `member`, `linkreq`, `mgmt/internal/notes`, `mgmt/projnotes/notes`, `mgmt/drafts/events`, `mgmt/eventtypes`.

Every change is logged on the record (`log`: at, by, text, asAdmin, onBehalfOf).

---

## Restoring or moving the Command Centre

To recreate it as a new artifact (for example in another Claude account), in a Claude Code session signed in to that account:
1. Publish `source/index.html` as a new artifact with the capabilities in `rules.json`.
2. Write each file in `data/` to the same database path in the new artifact (for example with the ArtifactData tool's batch writes, 50 at a time).
3. Don't copy `claims/`: account ids differ between Claude accounts, so people request access again and are re-approved.
4. Share it, then check the access rules at Viewer, Contributor and Editor level before inviting anyone.

---

## Version history (from the build sessions)

| Version | What changed |
|---|---|
| up to 10 | Admin and Team views, Projects, Future work visibility, Events & workflows (Events Management Sheet, Conference and Workshop Wednesday flowcharts), Lifestyle Tradie project |
| 11 | Pilot security fixes: link viewers locked out, approved sign-ins, team writes to their own record only, Admin attribution, restricted projects, Team work view, event reference moved out of the page source, Project Hub sync wording, meeting inbox and check-in storage removed, task-load labels |
| 12 | Restricted storage moved to valid database paths (`mgmt/restricted/projects` and `/milestones`) |
| 13 | Leadership mode: multiple approved admins with their own attribution; owner-only approvals and roles |
