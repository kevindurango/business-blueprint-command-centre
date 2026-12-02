# Future work visibility: Scheduled vs Active (proposal)

Status: **for Monica's review, 1 Dec 2026. Nothing is implemented.**

---

## 1. Why future tasks show up today

I inspected `prototype/index.html` (the Command Centre) and Project Hub's Today and This Week pages.

- **The Command Centre has no date-based visibility.** Every task that isn't done or removed counts as current work. The same task list feeds:
  - **Team overview:** person cards, open counts, load labels.
  - **People:** open counts in the side list, plus Blocked / In progress / Not started groups. Every open task appears, whatever its date.
  - **Workload:** load = every open task, weighted by priority, so far-future tasks make people look busier than they are.
  - **Team worklist:** every assigned open task.
  - **Today's focus:** picks from all open tasks. Future tasks score low but can still appear as "next in line" when someone has few tasks.
  - **Check-in "This week":** falls back to the person's open tasks when nothing is due this week, so future tasks can leak into the check-in text.
  - **Projects:** every task. That's correct for a project plan, but nothing marks future work as future.
- **Project Hub Today** (`my-work.ts`) shows every open task assigned to you, with no date filter. That's why Lifestyle Tradie Q2–Q4 appear there.
- **Project Hub This Week** is still a placeholder ("dashboard in Phase 4"), so there's nothing to fix there yet.
- **What's missing:** nothing records *when a task becomes relevant.* There's only a due date, and due dates alone can't express "show this from 18 Jan".

---

## 2. The simplest proposed logic

### One new date: "Active from" (optional)
- **Set on a milestone** (most common). Its tasks inherit it, so one date controls a whole quarter or stage.
- **Optionally set on a single task** to override the milestone's date.
- **Nothing else changes:**
  - status keeps its existing values (not started / in progress / blocked / done)
  - original due date, owner, project, milestone and notes stay as they are
  - no duplicate tasks, no new statuses to manage

### Which view state a task is in (worked out, never stored)

| View state | Rule |
|---|---|
| **Completed** | Status = done |
| **Archived** | Project completed or cancelled, or the task was removed (the existing Removed list) |
| **Scheduled** | Open, has an "Active from" date, today is before it, **and no exception applies** |
| **Active** | Everything else that's open |

### Exceptions that always show as Active, even before "Active from"
- **Overdue** (original due date passed and not done).
- **Blocked.**
- **Needs confirmation** (past due, completion unknown). This applies once that status from the Conference work exists.
- **Waiting on a decision** (follow-up marked "decision needed").
- **Safety net:** due within the next 7 days. This catches a mistyped "Active from" date so nothing urgent can hide.

### How "Active from" gets set (no manual work for the team)
- **Workflows and recurring projects:** calculated when the project is generated, as *work start − activation lead*.
- **Activation lead:** starts at **7 days**. It's configurable per project or workflow and defaults to 7.
- **One-off tasks:** no "Active from", so they're active immediately, as today.
- **Admin can edit it any time** in the Future work view.
- **The team never activates anything.** It happens automatically on the date.

---

## 3. Lifestyle Tradie quarterly commission

**What "starts" for each quarter?** Literally, **Q2 (Nov–Jan) started on 1 Nov 2026**, so "one week before Q2 starts" was 25 Oct. Q2 would already be active and nothing would change. The quarter's **work** starts in its **last week** (your note: the clean-up happens in the last week of the quarter), so the activation should anchor on that:

| Quarter | Work starts (last week of quarter) | **Active from** (7 days before) | Tasks it reveals (original due dates unchanged) |
|---|---|---|---|
| Q1 Aug–Oct 2026 | already under way | **Active now** | Stripe clean-up (Wed 2 Dec), email Tracy (Thu 3 Dec), pay invoice (no date) |
| Q2 Nov 2026–Jan 2027 | Mon 25 Jan 2027 | **Mon 18 Jan 2027** | clean-up (29 Jan), email (4 Feb), pay (15 Feb) |
| Q3 Feb–Apr 2027 | Mon 26 Apr 2027 | **Mon 19 Apr 2027** | clean-up (30 Apr), email (6 May), pay (14 May) |
| Q4 May–Jul 2027 | Mon 26 Jul 2027 | **Mon 19 Jul 2027** | clean-up (30 Jul), email (5 Aug), pay (16 Aug) |

- **Other tasks in this project stay active:** follow up with Tracy (8 Dec), follow up with Dale, write the quarterly system, ask Wenz about the columns. They're one-off tasks with no "Active from".
- **Result:**
  - **Today:** your Today page, People view and workload show only Q1 plus the one-off tasks. **Nine tasks** (Q2–Q4) move to Future work.
  - **On 18 Jan:** Q2's three tasks appear in your active work automatically.
  - **If Q2's clean-up is somehow still open after 29 Jan,** it shows as overdue no matter what.
- **If you prefer the literal "quarter start" rule,** say so. But Q2 would then show now, which is what you're trying to avoid.

---

## 4. Other projects and recurring work

| Kind of work | How "Active from" is set | Example |
|---|---|---|
| **Event workflow** (Conference) | Per stage milestone: stage date − lead (7 days) | Feb 2027 conference, 30-day stage (Sat 2 Jan): active from Sat 26 Dec. The 3-week stage (11 Jan): active from 4 Jan. |
| **Big preparation steps** | A longer lead on that stage or task (for example 21 days) | Brand kit or venue work needs more than a week's notice |
| **Promo series** (C18–C29) | Each task: its own due date − lead | The 2-week email (18 Jan) is active from 11 Jan |
| **Recurring quarterly** (Lifestyle Tradie) | Per quarter milestone: work start − 7 days | As in §3 |
| **Yearly program** (Workshop Wednesday, later) | Per month milestone: month's work start − lead | The "end of month" members-page update shows the week before |
| **One-off and day-to-day tasks** | None, so active immediately | As today |
| **Feb 2027 conference, past-due steps** | Exceptions apply, so shown as **Needs confirmation**, never hidden | C02–C13 stay visible |

- **No duplicates:** recurring work is created once, for the whole cycle, and stays put until its window opens.

---

## 5. Admin and team views

| View | Default (active work) | Future work |
|---|---|---|
| **Team overview** | Totals, Needs attention, person cards and load use **active only** | A small line: "9 scheduled tasks · next activates Mon 18 Jan · **Future work →**" |
| **People** | Side-list counts and task groups: **active only** | A collapsed "Scheduled (n), next activates …" row at the bottom of the person, for Admin only |
| **Workload** | Load and counts from **active only** | Optional "scheduled" count column for planning |
| **Projects** | Shows **all** tasks (it's the plan), with scheduled ones marked "Scheduled · active from 18 Jan" | Filter: *Active only / All*. Progress still counts every task. |
| **Team worklist** | **Active only.** Scheduled tasks don't appear, so nothing to learn | — |
| **Today's focus and check-in** | Pick from **active only** | — |
| **Future work (new Admin tab)** | — | Every scheduled task, grouped by activation date: project, milestone, owner, active from, original due. You can edit the owner, details or "Active from" before it goes live. |
| **Project Hub Today** (later, permanent app) | Same rule: active only | Future work moves to a management page |

- **Activation only changes visibility.** It never changes the original due date, owner, project or status.
- **The team sees less clutter** and nothing new to learn.
- **You keep full visibility** through Future work and Projects.

---

## 6. Existing pieces to reuse
- **Task records and Admin controls** (status, reassign, dates, notes, remove) work as they are inside Future work. No new forms.
- **Milestones** already exist for every quarter and stage, so they're the natural place for one "Active from" date.
- **The Removed tasks list** (a collapsible list with Restore) is the pattern for the collapsed "Scheduled" rows.
- **Project page grouping and filters** (by status, person, milestone, priority, due) can drive the Future work list.
- **"Needs attention" logic** (overdue, blocked, due soon) already covers most of the exceptions.
- **The Conference workflow's status rules** (Needs confirmation, original vs revised dates) plug straight in: past-due steps are always visible.
- **Project Hub's Today query** (`getMyWork`) needs only one extra condition when this moves to the permanent app.

---

## 7. Decisions for you
1. **Anchor for quarterly work:** *work start − 7 days* (Q2 from 18 Jan 2027), or literally *quarter start − 7 days* (Q2 already active)?
2. **Default lead:** 7 days for everything, with longer leads only where a workflow says so?
3. **Safety net:** keep "due within 7 days always shows" as a guard against mistyped dates?
4. **Scheduled tasks in People:** a collapsed row for Admin, or hidden entirely there (Future work only)?
5. **Project progress:** count scheduled tasks in the % (the full plan) or only active ones?
