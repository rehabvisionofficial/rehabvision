# RehabVision 2.0 — implementation progress

Working file for the `rehabvision-2.0` branch. Contains no passwords, tokens or patient data.

## Baseline

- Branch `rehabvision-2.0`, isolated worktree, cut from `rehabvision/main` @ `2159ac6` (production remote, 5 commits ahead of
  local `main` @ `6b02173`: website redesign, recorded coach voice). No other branch had unmerged work; no stashes; main checkout was clean.
- Baseline checks before any change: backend 167/167, frontend 119/119, build OK, lint 0 errors (warnings only).
- `.env` files were deliberately NOT copied: the existing one may point at live services.

## Status

| Phase (section of the brief) | State |
|---|---|
| Baseline, map, root causes | done |
| Data: program versions, schedule, results with ids, names kept, migration without rewriting | done |
| Patient: Today, routine, camera, report, progress, messages, care team, settings | done |
| Clinic: review list, patient workspace, program editor, templates, notes, print, five-step exercise creator | done |
| Reminders: in the app; browser notifications | done; needs keys on the server; real delivery not tested |
| Public website, demo, privacy pages, help, 8 languages | done; translations need native speakers |
| Tests, browser checks, accessibility, independent review | done; see below |
| Production | **not touched**: nothing pushed, deployed, merged or sent |

**Next action:** a person reads the diff, then follows "Going live" in `docs/REHABVISION_2.0.md`, starting with a copy of the real database.

## Check results (last run)

- Backend `npm test` 200/200 · `npm run test:integration` 17/17 (real API, stand-in for MongoDB in memory) · frontend `npm test` 159/159 · lint 0 errors · build OK.
- Layout 360–1920 px, phone landscape, 200% zoom and 320 px: no sideways scrolling (Western Armenian Care team at 320 px: 7 px over).
- axe (WCAG 2.2 AA) on patient, clinic and public pages: no violations. Keyboard focus visible. Tours: patient 5/5 steps, clinic 25/25.

## Acceptance scenarios

| # | Evidence |
|---|---|
| 1 Invite | valid, wrong and used codes; strangers get 404 (integration; browser) |
| 2 Same program on both sides | integration; publishing without clearance is stopped with a reason (browser) |
| 3 Two of three this week | integration + shared rules; the same save twice changes nothing |
| 4 Stop with pain → review → reply | browser: report 7/10, review item, session opened in one click, seen, reply, read; the private note in none of the answers sent to the patient |
| 5 Changed target, side, renamed/deleted exercise, stale editor | integration + browser: old results keep 90°, second editor refused with the draft kept |
| 6 12 for 6, 0/0, late uploads | integration |
| 7 Camera denied, missing, lost, model failure, tab switch, reload, offline | browser, with a **simulated** camera and leg |
| 8 Reminders | integration with a **pretend** sender (two workers, retry, expired device); browser: blocked, not supported and not asked yet; nothing asked on opening |
| 9 30 patients | integration + browser |
| 10 Demo and public pages | browser at 390 and 1366 px |

## Independent review: found and fixed

An agent that had not written the code read the whole diff. Confirmed and fixed, each with a test or browser check:

- An unread message hid a break, an ended or a changed plan, and exercises could be started. Now nothing can be started then (`canStart`).
- Several versions published in a row: only the last change was told. Now everything that differs from the version the patient last read.
- A result was put on the waiting list only after sending failed. Now it is on the device first; a silent connection is given up after 30 s.
- The last repetition could turn a finished offline exercise into an "interrupted" one.
- "Nothing recorded", once handled, did not come back for another missed day, and came back for the same days the next week.
- An exercise added while the app was open could not be started. Editing a custom exercise changed what the camera measured in running plans; plans now keep their own movement, and the editor says so.
- Unsent messages were lost on leaving the page; a quick reply replaced typed text; messages were marked as read without having been shown.
- A break starting today took back what was done today. Parallel requests on a version's first day could fail.
- The physiotherapist's reminder counted patients who had left. Reminders went to the browser registered last, not the one used last.

Known and left: "few repetitions reached the target" comes back once a week while it is true, also after it was handled.

## Route and data map (before this work)

| Area | Where |
|---|---|
| Plan | `User.exercises` (max 50; plan limit 3/6/none). No schedule, sets, version or snapshot |
| Results | `Session` (one exercise, reps[], plan copy, pain, incident). No exercise name, no idempotency key |
| Attention list | `data/flags.js`, rolling 7 days, always expects 3 sessions |
| Custom exercises | `CustomExercise`, private to owner; edits change live plans |
| Media | `ExerciseResource` |
| Scheduler | hourly in-process timer (`data/paymentReminders.js`) |
| Demo | `/demo`: real pages on `frontend/src/demo/demoBackend.js` (a pretend server) |
| Public sandbox | `components/site/TherapistPreview.jsx` + `siteLogic.js` |
| Text | `frontend/src/i18n/*`, 8 languages |

## Root causes confirmed in code

1. **Raw exercise ID**: `nameOf(id) … ?? id` in patient and clinic pages; a patient only receives custom exercises still in the plan.
2. **12 recorded for 6 planned**: the coach kept counting after the prescribed number until "Finish" was pressed. There is no "sets" concept,
   so 6 was the total. "Reached" means 80% of the way from start to target (existing rule, unchanged), so 7 reached with an average of 78° is consistent.
3. **0/10 one minute after 8/10**: the pain form pre-selected 0, so an unanswered question was stored as "no pain".
4. **Duplicate results**: the offline queue re-posted without a key, so a lost reply created a second session.
5. **"Only N sessions"**: the rule expected 3 a week whether or not a schedule existed.
6. **Clearance**: the server does reject an unconfirmed exercise (tested). Only the feedback (reason, focus) was weak.
7. **0/0**: the current server refuses empty sessions, so that record predates the check. Display must handle it.
8. **Exercise draft lost**: trying an unsaved custom exercise with the camera removed the editor from the page.
9. **Tour**: a step whose target was not on the page left an invisible bubble. **Demo**: wrist, hand, ankle and AI exercises were refused.

Not proven: a test camera in Edge stops by itself, also on an empty page without RehabVision. That is the test browser, so the tests draw their own picture.

## Decisions

- `ProgramVersion` (append-only) is the authority for published plans; `User.exercises` stays as a mirror of the version in effect for old clients.
- Dates are civil dates (`YYYY-MM-DD`) in the program's documented time zone. Week = Monday–Sunday. "Rolling 7 days" is always labelled as such.
- Pure rules live in `shared/` and are byte-identical in backend and frontend (a test compares them), because the two deploy separately.
- Counting, scoring and safety maths in `pose/angles.js` are untouched.
