# Calendar → Command Centre: integration plan (read-only)

Status: **proposal for Monica's review, 1 Dec 2026. Nothing has been built or changed.**
The Lovable calendar (https://bb-ops-calendar.lovable.app) stays the source of truth for events. The Command Centre turns selected events into projects and work.

---

## 1. What I found in the calendar (read-only inspection)

How I looked: I opened the public page, switched between the 2026 and 2027 views, opened one event's details and the Download menu, and read the page's public code files. I edited nothing and didn't sign in. A direct query of the calendar's database was blocked by a safety check, so I didn't pursue it. Anything that would need that query is marked *not verified*.

### What the calendar shows
- **Views:** a public **Read-only view** with Month and Year views and a year selector (2026–2031).
- **Calendar selector:** Master Calendar, Operations, Members, Aus, NZ, Team. Each event has a **"Shows in"** list (for example, Masters Retreat shows in Operations, Members, Aus and NZ).
- **Groups and event types:** 4 groups (Live Programs, Travel & Availability, Marketing & Campaigns, Internal & Operations) and 34 event types. Examples: Deep Dive, Business Blueprint (Platinum & Gold), Masterclass Days, Round Table Days, Int'l Conference, Workshop Wednesday, Dale Direct, Wealth Building Summit, iGROW, Masters Retreat, Masters Retreat Balesin, NZ Events, AUS Events, Fast Track, NZ Fast Track, Tour, 1Brain Launch, Adventure Club, Marketing Campaign, Product Launch, FB Ads Window, Weekly Newsletter, Monthly Members Update, Internal Meeting, Big Team Meeting, Quarterly Focus, public holidays.
- **Event details:** date, title, event type, "Shows in" calendars, time or "All days", and location. Code fields also allow a description, a link with a button label, a speaker and a short label. Example: *MASTERS Retreat '26 (TBC)*, 2–4 Dec 2026, "All days · TBC", no description.
- **Download:** **PDF and Word only.** There's no calendar feed (iCal), no CSV and no API on the public page.
- **Team sign in:** editing is behind a sign-in.

### Where the data lives (from the public code)
- **Backend:** the app runs on Lovable with a **Supabase database** behind it.
- **Two kinds of event:**
  1. **Built-in events written into the app's code**, for **2026 only**. These are 18 one-off events with readable keys, such as `conf-feb`, `conf-fiji`, `conf-jul`, `conf-nov`, `masters`, `igrow` and `workweek-oct`, plus recurring ones the code generates, such as Workshop Wednesday. When someone "deletes" a built-in event, it's recorded in an `event_deletions` table rather than removed.
  2. **Events added in the app**, stored in a `custom_events` table. Fields: `id, series_id, title, date, end_date, time, location, category, day_categories, description, url, action_label, speaker, short, show_in, team_kind, owner_id, person_name, leave_status, revision`.
- **Event types** come from an `event_categories` table.
- **Multi-day events** are stored once with an end date, then shown day by day.
- **`revision`** goes up when an event changes. That's useful for spotting changes.
- **Staff leave:** the same events table holds team **leave** (`person_name`, `leave_status`). That's personal data, and the Command Centre must never read it.

### 2027 is not in the calendar yet
- The Lovable calendar's public 2027 view shows almost nothing: only Adventure Club in September–October.
- Your **Master Calendar V2 2027** PDF (updated 25 Nov 2026) has the full year: conferences on 1–4 Feb, 26–29 Jul and 8–11 Nov; Balesin Fast Track and Elite in April; iGROW on 26–28 Apr; NZ and AUS sales events; Deep Dives; Workshop Wednesdays; and more.
- So either 2027 hasn't been entered in Lovable yet, or it's hidden from the public view. **Until 2027 is in the calendar, there's nothing for the Command Centre to read.**

### Not verified (needs the Lovable developer)
- Whether `custom_events` can be read without signing in, and what the database's access rules allow.
- Whether an event's `id` stays the same when its date or title is edited. The code saves by `id`, which suggests it does.
- What `event_categories` holds, and the full list of category codes (I saw codes such as `conference`, `masterclass`, `dale`, `blueprint`, `roundtable`).
- How "TBC", "confirmed" and "cancelled" are meant to be recorded. Today "TBC" is only part of the title.
- What `team_kind` and `show_in` values exist.

---

## 2. How the Command Centre should read the calendar (without changing it)

| Option | How | Developer needed? | Verdict |
|---|---|---|---|
| **A. Read-only events feed** | The developer adds one read-only endpoint (a database view or small function) listing **operational events only**: no leave, no personal data. Fields: `event_key, series_id, title, event_type, start_date, end_date, time, location, shows_in, status (confirmed / tentative / cancelled), revision, updated_at`. The Command Centre reads it with a read-only key. | Yes, small | **Recommended long term.** Safe, stable, nothing in the calendar changes. |
| B. Direct read of the database table | A read-only database key on `custom_events` | Yes | Not recommended: the table also holds staff leave. |
| C. **"Check the calendar" on request** | When you ask, I open the public calendar page, read the events, and propose new or changed event projects for you to approve. | No | **Use now** while A is set up. Slower and manual, but zero risk. |
| D. Calendar feed (iCal) | The developer adds an iCal subscription link | Yes | Fine, but has fewer fields than A (no type or status). |

**Recommendation:** start with **C** for the prototype, and ask the developer for **A**. Either way the calendar is only ever read.

**Matching an event to a project:** each event project stores the calendar's **event key** (the `id`, or the built-in key such as `masters`). It also stores the event's dates and `revision` as they were last seen. The key is the link; the title and dates can change freely.

### Questions for the Lovable developer
1. Can you add a read-only events feed (option A) that **excludes leave and personal data**?
2. Does an event's `id` stay the same when its date, title or type changes? How are multi-day series identified (`series_id`)?
3. Can events have a **status** field (confirmed / tentative / cancelled) instead of "TBC" in the title?
4. When an event is deleted, can it be marked cancelled (or appear in the feed as deleted) rather than disappearing?
5. Will the hard-coded 2026 events move into the database, and when will 2027 be entered?
6. What's the full list of event-type codes, and which ones count as "events that need a project"?

---

## 3. How the pieces fit together

```
Calendar event (source of truth: date, type, status)
   │  event key, e.g. conf-feb-2027
   ▼
Event project in the Command Centre (one per event that needs work)
   │  e.g. "Conference In-Person, Feb 2027" · event 1–4 Feb · lead · status
   ▼
Milestones = workflow stages
   │  60 days before · 30 · 14 · 7 · Event day · After the event
   ▼
Tasks = the steps in each stage, each with a calculated due date
   │  owner (if the workflow defines one) · priority (if defined)
   ▼
Team members (each sees their tasks, with the project and stage, in their worklist)
```

- **Not every event becomes a project.** Only event types that have a workflow do: likely conferences, the Int'l Conference, Masters Retreat, Fast Track, Tour, iGROW and Wealth Building Summit. Routine items (Workshop Wednesday, Deep Dive, newsletters, holidays) stay calendar-only unless you give them a workflow.
- **One set of tasks:** People and Projects keep sharing the same task records, as they do today.

---

## 4. Reusable event workflows and backward scheduling

### A workflow template (one per event type)
| Field | Example | Required? |
|---|---|---|
| Applies to event types | Conference In-Person | yes |
| Stages (become milestones) | 60 days before, 30, 14, 7, Event day, After | yes |
| Step (becomes a task) | "Confirm venue and AV" | yes |
| Stage it belongs to | 60 days before | yes |
| When | 60 days **before the start**, or 7 days **after the end** | yes |
| Owner | a role ("Event coordinator") or a person | optional |
| Priority | High | optional |
| Instructions or 1Brain link | link to the system | optional |

- **Where the steps come from:** **we don't invent them.** The first templates have to come from your existing systems: the 1Brain event SOPs, the Event content system checklists, and past conference run sheets. I can draft a template from those for you to edit and approve. Steps with no owner stay **unassigned** and are flagged.
- **Owners by role:** a role like "Event coordinator" is matched to a real person when you approve each event, so a template doesn't go stale when people change.

### Calculating the dates
- **Before the event:** due date = event **start** date − offset. **After the event:** event **end** date + offset.
- **Weekends and holidays:** configurable, not hard-coded (see CALENDAR-STEP-1.md §3). The default is to leave dates as they are until the real workflows have been reviewed.
- **Late starts:** if an event is added late and some due dates have already passed, those tasks are flagged in the review so you can choose "due today", pick a date, or skip.
- **Time zone:** Asia/Manila, consistent with Project Hub. AU and NZ events use date-only deadlines.

### Worked example: the real Feb 2027 conference, with an *illustrative* workflow
The event is from your 2027 PDF: Conference In-Person, Mon 1 – Thu 4 Feb 2027. The stages below are examples, not an agreed workflow.

| Stage | Rule | Due |
|---|---|---|
| 60 days before | 1 Feb − 60 | Thu 3 Dec 2026 |
| 30 days before | 1 Feb − 30 = Sat 2 Jan | **Fri 1 Jan 2027** (weekend rule; it's also New Year's Day, so it needs a holiday rule) |
| 14 days before | 1 Feb − 14 | Mon 18 Jan 2027 |
| 7 days before | 1 Feb − 7 | Mon 25 Jan 2027 |
| Event day | start | Mon 1 Feb 2027 |
| After the event | 4 Feb + 7 | Thu 11 Feb 2027 |

The 60-day stage is due this Thursday. This example also shows why holiday handling matters.

### Review before anything goes live
- **New event projects go through the Inbox,** as meeting suggestions do today. You see the project, its stages and its tasks with calculated dates.
- **Before approving,** you can rename or remove steps, assign owners and adjust dates.
- **Nothing reaches the team until you approve.**

---

## 5. When the calendar changes

Each generated task remembers three things:
- its **rule** (for example "14 days before start")
- whether its date is **calculated** or **set by hand**
- the event dates it was calculated from

| Calendar change | What the Command Centre proposes | Safeguards |
|---|---|---|
| **Date moved** | Recalculate open tasks whose dates are still calculated | **Done tasks untouched.** **Hand-set dates flagged, not changed** unless you tick them. Notes and history are kept. Tasks whose new date is already past are flagged. |
| **Title or type changed** | Update the project's event details; if the type changed, flag "workflow may not fit" | No tasks change automatically |
| **Marked TBC (tentative)** | Keep or create the project as **draft (date TBC)**, with no tasks assigned yet | Becomes active only when confirmed and approved |
| **Cancelled or deleted** | Propose putting the project **on hold** or **cancelled** and cancelling open tasks | **Nothing is deleted.** Completed work, notes and history stay. |
| **New event of a workflow type** | Propose a new event project (see section 4) | Goes to your review first |

- **One review card:** changes appear as "Event changes to review" on the project and in "Needs your attention", with **Apply all**, **choose**, or **ignore**.
- **Nothing is applied silently.**

---

## 6. The project view (Masters Retreat example)

The Projects tab already covers most of what you asked for: progress, milestones with status, tasks by milestone, who's doing what, done, outstanding, overdue and blocked. For event projects I'd add:
- **Event header:** "Masters Retreat '26 · 2–4 Dec 2026 · TBC · 1 day to go · linked to calendar, last checked …"
- **Stages in date order** (60 → 30 → 14 → 7 → Event day → After), each with its date, progress, and outstanding or blocked tasks.

**Dependencies:** the agreed decisions (DECISIONS.md) allow **milestone dependencies within a project only, with no task dependencies**. For events that fits naturally: a stage can depend on the one before it, which is simple and enough. Task-to-task dependencies would be a change to an agreed decision, and I'd recommend against it to keep things light.

**Team view: nothing new.** Team members just see their tasks with the project, stage and due date, as today.

---

## 7. Smallest changes to the current Command Centre prototype

1. **Event link on a project:** event key, title, start and end dates, type, status and "last checked". Shown on the project card and page header with a days-to-go countdown.
2. **Due-date source on tasks:** each task remembers its rule (offset and before or after) and whether its date is calculated or manual. Editing a date by hand marks it manual.
3. **Workflow templates:** a small owner-only list of templates (stages and steps, as in section 4), edited in a simple Admin screen. No team access.
4. **Upcoming events panel** (inside Projects): calendar events whose type has a workflow, with "Create project from workflow". This creates a **draft** project for review in the Inbox.
5. **"Event changes to review" card:** on the project page and in "Needs your attention", with the safeguards from section 5.

**Data:** for the prototype, I load events into it when you ask (option C). No live connection, and nothing in Lovable changes.

**What isn't needed:** no new calendar, no changes to Lovable, no new fields for the team, and no changes to Project Hub until you approve this direction. Those would come later as a separate phase: workflow tables, the event link and due-date rules, and a scheduled read-only sync.

---

## 8. What I need from you

1. **Which event types should become projects?**
2. **One real workflow to start with,** ideally the in-person Conference: its stages and steps. Point me to the 1Brain SOP or run sheet, and I'll draft it for you to edit.
3. **Default owners by role,** where they're fixed.
4. **Weekend and holiday rule:** move to the previous Friday? Which holiday calendar (AU, PH, both)?
5. **Lovable developer:** send them the questions in section 2.
