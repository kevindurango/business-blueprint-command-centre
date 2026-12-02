# Calendar integration: step 1 (before building)

Status: **for Monica's review, 1 Dec 2026. Nothing is being implemented yet.**
This builds on `CALENDAR-INTEGRATION-PLAN.md`. Agreed principles: the Lovable calendar stays the source of truth and isn't modified or duplicated. Only categories Monica chooses become projects. Workflows come from our SOPs, 1Brain systems and run sheets, with nothing invented. Weekend and holiday rules are configurable, not hard-coded. Dependencies stay simple. Monica reviews and approves all generated work. We start with one event type, Conference.

---

## 1. What we need from the Lovable developer (ready to forward)

> Hi, we'd like the Business Blueprint Command Centre to **read** events from the ops calendar so it can plan the work behind each event. Nothing in the calendar would change; this is read-only. Could you help with the following?
>
> **A. A read-only events feed**
> 1. One read-only endpoint (for example a Supabase view or a small edge function) that returns events as JSON.
> 2. Access with a **separate read-only key or token**, not the publishable key and not a sign-in. It should be able to read the feed and nothing else.
> 3. **Leave out all personal data:** no events from the *Travel & Availability* group (Dale Travel, Dean Travel, Team Away, Team Birthday, Team on Leave, Travel), and no `owner_id`, `person_name` or `leave_status`.
> 4. **One row per event**, not one per day: a start date and an end date, plus the per-day types (`day_categories`) for multi-day events.
> 5. Cover **12 months back and 24 months ahead**.
> 6. Include the **built-in 2026 events** that are currently hard-coded in the app, or tell us if you plan to move them into the database.
>
> **B. Fields for each event**
>
> | Field | Notes |
> |---|---|
> | `event_key` | A permanent ID that **never changes** when the date, title or type is edited |
> | `series_id` | If events belong to a series |
> | `title`, `short` | |
> | `event_type` (category code) and `event_type_label` | |
> | `day_types` | Per-day categories for multi-day events |
> | `start_date`, `end_date` | Dates only, plus the time zone the dates refer to |
> | `time`, `location` | |
> | `shows_in` | Which calendars it appears in |
> | `status` | **confirmed / tentative (TBC) / cancelled**. Today "TBC" is only part of the title. |
> | `revision`, `updated_at` | So we can tell when something changed |
> | `deleted` (or `cancelled_at`) | Deleted or cancelled events should stay in the feed, marked, instead of disappearing |
>
> **C. How to recognise a Conference**
> In-person conferences (for example 16–19 Feb 2026, 1–4 Feb 2027) are stored with *Masterclass / Business Blueprint / Round Table* day types rather than a "Conference" type. Could events carry a **program or event-type tag** (for example `conference_in_person`, `intl_conference`, `masters_retreat`, `fast_track`, `tour`), so we can match an event to its workflow without guessing from the title?
>
> **D. Questions**
> 1. Does an event's `id` stay the same when it's edited? Is it unique across years?
> 2. What's the full list of category codes, and their labels and groups?
> 3. When will the **2027** events (Master Calendar V2, updated 25 Nov) be entered? The public 2027 view is nearly empty today.
> 4. How are recurring events (for example Workshop Wednesday) stored, and should they appear in the feed?
> 5. Will you tell us before changing field names or removing fields?
> 6. Can you share a sample response (5–10 events, including one multi-day, one TBC and one cancelled) so we can test against it?

---

## 2. Event categories in the calendar (choose which become projects)

These come from the calendar's public code: 41 categories in 4 groups. I've marked a **suggestion** for each; the decision is yours.

**Key:**
- **Project?** = Yes (needs a full workflow), Maybe (decide), No (stays a calendar entry).
- **Never** = must never be read (personal data).

### Live Programs (26)
| Category | Suggestion | Why |
|---|---|---|
| **Conference (in-person)**, recorded as Masterclass / Business Blueprint / Round Table days, 3× a year | **Yes, first** | Biggest repeatable event, with run sheets |
| Int'l Conference (e.g. Fiji, Balesin) | Yes, later | Large, with travel |
| Masters Retreat | Yes, later | Multi-day event |
| Masters Retreat Balesin | Yes, later | Multi-day, overseas |
| Fast Track | Maybe | Program run |
| NZ Fast Track | Maybe | |
| Tour | Maybe | Multi-city run |
| NZ Events | Maybe | Sales events in several cities |
| AUS Events | Maybe | Sales events in several cities |
| iGROW in the Philippines | Maybe | Multi-day, overseas |
| Wealth Building Summit $$$ | Maybe | |
| 1Brain Launch | Maybe | One-off launch |
| Adventure Club | Maybe | |
| BB Charity Bike Ride | Maybe | Yearly |
| BIG S'Cool Walk | Maybe | Yearly |
| Masterclass Days (Platinum Only) | No | Part of a conference |
| Business Blueprint (Platinum & Gold) | No | Part of a conference |
| Round Table Days (Platinum Only) | No | Part of a conference |
| Online Round Table Day (Platinum Only) | No | Routine |
| Deep Dive | No | Routine monthly |
| Workshop Wednesday | No | Routine weekly |
| AI Monthly | No | Routine |
| Dale Direct (Platinum Only) | No | Routine |
| A-Team Meetings | No | Routine |
| Work Week @ WrkPod | No | Calendar only |
| Main Public Holiday (AU) / XMAS | No | Holidays (could feed the holiday rule) |

### Marketing & Campaigns (5)
| Category | Suggestion |
|---|---|
| Product Launch | Maybe |
| Marketing Campaign | Maybe |
| FB Ads Window | No |
| Weekly Newsletter | No |
| Monthly Members Update | No (recurring task, not a project) |

### Internal & Operations (3)
| Category | Suggestion |
|---|---|
| Internal Meeting | No |
| Big Team Meeting | No |
| Quarterly Focus | No |

### Travel & Availability (7): **Never**
Dale Travel, Dean Travel, Team Away, Public Holiday, Team Birthday, Team on Leave, Travel. These are personal and availability data. Public Holiday could feed the holiday rule later, through the feed only, with nothing personal.

---

## 3. The first Conference workflow: structure and source documents

### What a workflow template holds
| Part | Fields | Notes |
|---|---|---|
| **Template** | name, which events it applies to (the conference tag from §1C), anchor dates (start / end), date-rule setting | One template per event type |
| **Stage** (becomes a milestone) | name, when it starts and ends relative to the event, owner role (optional), depends on stage (optional) | Stages come from the run sheet, not from a fixed 60/30/14/7 list. Those numbers are only a starting guess to confirm. |
| **Step** (becomes a task) | title, stage, **when** (N days before the start or after the end), owner role (optional), priority (optional), instructions or 1Brain link, **source** (which SOP or run sheet line it came from) | Every step must cite its source; no source, no step |
| **Step dependency** | "only after step X" | Field exists but **empty by default**; used only for genuine cases found in the SOPs |

### Date rules (configurable, nothing hard-coded)
- **Weekend handling:** *leave as is* (default until decided) / *previous working day* / *next working day*.
- **Holidays:** *none* (default) / AU / PH / NZ, or a custom list.
- **Per step override:** a step can say "exact date, don't adjust" (for example, event-day tasks).
- **Late starts:** if a calculated date has already passed when the project is created, the step is flagged for review.

### How we validate it (dry run, nothing goes to the team)
1. I draft the template from the source documents below. Each step shows its source.
2. You review and edit it: remove steps, merge them, set owner roles.
3. **Dry run** against the real **1–4 Feb 2027 conference** (from your Master Calendar V2). The preview shows every stage and task with calculated dates, flags and owners.
4. You adjust, then approve the template.
5. Only then: generate the Feb 2027 conference project, review it and approve, and the tasks go to the team.

### Task-to-task dependencies: finding genuine cases
While drafting, I'll list any step that truly can't start until a specific other step is done. Typical candidates in event work are:
- final registration numbers before catering and name badges
- speakers confirmed before the program is printed
- venue confirmed before AV

**Nothing is assumed;** each case must appear in the SOPs. If they're few, stage-level dependencies plus an "after: <step>" note may be enough, with no dependency engine.

### Source documents we need (please provide or point me to them)
1. **Run sheet(s)** from a recent in-person conference (ideally the 9–12 Nov 2026 one): event-day schedule, who does what.
2. **Pre-event checklist or countdown** if one exists (for example "8 weeks out / 4 weeks / 2 weeks / week of").
3. **1Brain SOPs for conference prep:** venue and AV, registrations and rego reports, member communications and emails, speakers and program, catering, printing and banners, Zoom or online stream, merchandise, travel and accommodation.
4. **Event content checklists:** quotes, videos, stories, shot list, footage folder (the "Event content system" project already covers this).
5. **Post-event SOPs:** follow-ups, surveys, highlight reel, content upload, debrief.
6. **The conference team and roles** for the last conference. This links to your open decision with Dale, *"February conference team: same as last time?"*, due 4 Dec.
7. Any **email templates, sequences or forms** used for conferences.

I can **search 1Brain read-only** and list the systems I find for each item, for you to confirm which are current.

---

## 4. Smallest changes to the existing Command Centre artifact

Only what's needed for **one** working Conference workflow. **The team view doesn't change.**

| # | Change | Where | Who sees it |
|---|---|---|---|
| 1 | **Event link on a project:** event key, title, start and end dates, type, status (confirmed / TBC / cancelled), last checked. Shown on the project card and page header with a days-to-go countdown. | Project record and page | Admin (team sees only the project name and dates, as today) |
| 2 | **Due-date rule on tasks:** stage, N days before or after, start or end anchor, and **calculated vs manual**. Editing a date by hand marks it manual, so it's protected. | Task record | Admin |
| 3 | **Date-rule settings:** weekend handling and holidays, with the defaults above | Owner-only settings | Admin |
| 4 | **Workflow template (Conference only):** a readable view of stages and steps with their sources, and a **Dry run** that previews a project against an event | Owner-only | Admin |
| 5 | **Generate draft project → review → approve.** Draft tasks stay owner-only until approved, then go to the team's worklists. | Projects tab | Admin; team only after approval |
| 6 | **"Event changes to review" card:** when an event's date changes, it proposes new dates for open, calculated tasks only. Done tasks and manual dates are left alone and flagged. | Project page and Needs attention | Admin |

**Data for testing:** until the developer's feed exists, I load the event details in by hand (the 1–4 Feb 2027 conference). Item 6 can be tested by "moving" that event in the prototype. No live connection, and no change to Lovable or Project Hub.

---

## 5. Decisions needed from you
1. Which categories (§2) become projects. Conference first is assumed.
2. Send §1 to the Lovable developer.
3. Provide or point me to the source documents (§3), or say "search 1Brain" and I'll list candidates.
4. Default weekend and holiday handling once you've seen the dry run (left as "as is" until then).
