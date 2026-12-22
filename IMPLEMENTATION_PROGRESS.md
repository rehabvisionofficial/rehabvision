# RehabVision 2.0: implementation progress

Branch `claude/rehabvision-2-d63cec` (local only: not pushed, merged or deployed).
Brief: the owner's "RehabVision 2.0" master prompt.

## Baseline (commit 2159ac6)

| Check | Result |
|---|---|
| backend `npm test` | 167 of 167 pass |
| frontend `npm test` | 119 of 119 pass |
| `npx oxlint src` | warnings only |
| `npm run build` | succeeds (existing warning: a chunk over 500 kB) |

Not available to this branch: uncommitted work in the main checkout (Arabic and Western Armenian
voice clips, `speak.js`, `voice.test.js`, `lines.json`, `make-voice.py`, legal pages,
`docs/TERMS_AND_CONDITIONS.md`, `i18n/messages.js`). It was not touched, copied or stashed.
Expect merge conflicts in `messages.js` and the legal pages.

## Data map

| Thing | Where | Notes |
|---|---|---|
| Plan in use | `User.exercises` + `User.program` | the only live copy; old plans have no `program` |
| Every published plan | `ProgramVersion` | written once; names, text, targets, days, media references |
| What was done | `Session` | new optional fields; old records are never re-scored |
| Day / week status | computed (`data/schedule.js`) | nothing stored, so nothing can drift |
| Review list | computed (`data/review.js`) + `ReviewAction` | only the physio's decisions are stored, with history |
| Messages / private notes | `Message` / `PrivateNote` | separate collections; notes are only read in `routes/care.js` |
| Templates | `ProgramTemplate` | no patient, clearance, note or dates |
| Own settings, goal, reminders | `Preference` | never returned to anyone else |
| Notifications | `PushSubscription`, `ReminderLog` | endpoint never returned or logged |

New routes: `/api/physio/{review,patients/:id,…/pause,…/messages,…/notes,templates}`, `/api/patient/{care,messages}`, `/api/me/*`.

## Migration and rollback

Additive only: new optional fields and new collections, created on first use. No data is rewritten,
so there is no migration to run. Old plans show as "assigned exercises" without days.
Rollback: deploy the previous code. It ignores the new fields and collections. Two things to know:
plans published with `sets` would be read as reps only, and sessions with no measured reps
(stopped / skipped / self-reported) would show as 0/0. The new collections can stay or be dropped.
Two indexes are added on `sessions`; they build in the background at first start.

## Decisions

- A plan without days is never "due" and nothing in it is ever "missed".
- Week = Monday to Sunday, in the program's time zone (default Asia/Beirut).
- Reps are per set. Old plans have one set, so "6 planned" stays 6.
- "Completed" by camera needs the planned number of recorded reps; the server decides, not the phone.
- A reply closes a question. A symptom report closes only when marked reviewed or handled.
- One published plan takes effect the day it is published. Its days can start later (start date).
- Routine reminders exist for fixed days only; one device gets each notification.

## Test commands

- `cd backend && npm test`, `cd frontend && npm test && npx oxlint src && npm run build`
- `cd backend && MONGO_URI=mongodb://127.0.0.1:27117 MONGO_DB_NAME=rv2-test npm run acceptance` (throwaway local MongoDB)

## Phases

- [x] Server side of phases 1 to 4 (schedule, versions, review, messages, notes, templates, reminders)
- [ ] Website: patient, physio, public pages, languages, QA


## Stopped here on 2026-12-22 at the owner's request

This branch is unfinished and is NOT meant to be deployed. A colleague built the same prompt
separately: branch `rehabvision-2.0`, pull request 2 on GitHub. Do not merge the two: they
change the same files and use different data models.

- Done: server side; patient pages (Today, routine, progress, care team, settings, reminders).
- Written, only looked at on screen: physio workspace in `frontend/src/clinic/` (review list,
  patient page, results, notes, timeline, printing, plan editor, templates). Publishing, replying
  and reviewing were not clicked through in the browser.
- Known problems: on a phone the physio tabs and the menu of a patient are cramped, and the
  patient's name overlaps the tabs while scrolling.
- Not done: demo pages for the new server calls, guided tour, privacy and cookie texts, home page
  fixes, staged custom exercise creator, other languages and right-to-left checks, scenarios 1-10.
- Last checks: website 151/151, server 189/189, website build OK. The API acceptance test
  (10/10) was last run before the latest schedule change.
