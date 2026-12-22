# RehabVision 2.0: running it, turning it back, measuring it

## Going live (nothing has been deployed)

1. Try it on a **copy** of the database first. The tests use a small stand-in for MongoDB, not MongoDB itself.
2. Deploy the **server first**, then the website. The old website keeps working with the new server; the new website needs the new server.
3. New collections and indexes are made by Mongoose when the server starts. No data is rewritten. Patients with an old plan
   get their "version 1" the first time the plan is changed; until then it shows as "no set days".
   Check afterwards that the unique indexes exist: `programs {patient, version}`, `sessions {patient, clientId}` (partial),
   `reviewitems {physio, patient, key}`, `messages {patient, physio, from, clientId}`, `pushdevices {endpointHash}`, `reminderdeliveries {key}`.
4. Optional: notifications. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (see `backend/.env.example`).
   Without them, reminders only show inside the app and nothing is sent.

## Going back

- Notifications only: remove the three `VAPID_*` values and restart.
- **Preferred: website only.** Redeploy the previous website and keep the new server. Plans changed in the old website are saved as new versions.
- Everything: redeploy both. `User.exercises` is kept equal to the program in effect, so the old version shows the right exercises.
  Schedules, messages, notes, reviews and templates stay in the database, unseen, until 2.0 returns.
  **Careful when returning to 2.0 after this:** the old server changes only `User.exercises`, and 2.0 puts back the newest published version.
  A plan changed meanwhile would be undone. List the patients whose `exercises` changed in between and publish their plan again first.

## Reminders

A timer in the server looks every 5 minutes. Before sending it checks again: turned on, not paused, not quiet hours, still connected,
a session planned today and not done, stopped or skipped. `ReminderDelivery.key` is unique, so two servers cannot send the same one twice.
A temporary failure is tried again (at most 3 times); an address the push service no longer knows is deleted.
The text never holds a name, exercise or health detail.

## What to measure (definitions only: nothing new is tracked)

Counted from data the app already stores, as totals per week, never per person, and not shown for groups under 10 people.
Leave out rest days, breaks, days after a program ended or the patient disconnected, and test accounts.

| Measure | Definition | From |
|---|---|---|
| First scheduled session started | of patients whose first program has set days: share with a record within 24 h of the first planned day | `programs`, `sessions` |
| Next eligible return | after a planned day with a record: share with a record on the next planned day | `programs`, `sessions`, `routineskips` |
| Setup trouble | share of camera records without repetitions, or where the patient chose "The camera did not work" | `sessions` |
| Flag to review | median time from the event to "seen" and to "handled" | `reviewitems` |
| Unanswered questions | patient messages without a reply after 3 days | `messages` |
| Reminders turned off | share of people with notifications on who turned them off within 30 days | `users.reminders`: only the current state is stored, so take a weekly count |

Warning signs, to stop and look at a change even if the numbers above improve:

- **Extra attempts**: records of an exercise already finished that day.
- **Ignored stops**: a record of the same exercise on the same day after an early stop or a reported problem.
- **Duplicate prompts**: more than one reminder of a kind per person per day (`reminderdeliveries`).

No improvement may be claimed until it has been measured this way. Setup trouble misses people who left before anything was saved.

## Still to check on real devices

The automated tests used a simulated moving leg after the pose model, not a person. No accuracy claim follows from them.

- iPhone Safari and Android Chrome: camera on/off, rotating, locking the phone mid-exercise, a call coming in, low light, loose clothes.
- A person doing one exercise of each kind (knee, shoulder, wrist, fingers, ankle), with the count checked by eye.
- Notifications on Android, Windows and an iPhone with the app on the Home Screen: allow, deny, turn off, log out, tap an old one.
- VoiceOver and TalkBack through one full exercise; voice off; text at 200%.
- Printing the program and the report on paper.

## Deleting an account (done by hand, on request)

The app has no delete button; requests come by email. Since 2.0 a patient's data is also in: `programs`, `messages`, `privatenotes`,
`reviewitems`, `routineskips` (field `patient`), `pushdevices` and `reminderdeliveries` (field `user`), next to `sessions` and `users` as before.
For a physiotherapist: `programtemplates` (field `owner`), `pushdevices`, `reminderdeliveries`; their name also stays in published programs and messages.
Which clinical records must be kept, and for how long, is a legal question (below).

## Needs a person's judgement

- **Physiotherapist**: the "pain 7 or more" review limit and the "80% of the way = reached" rule (both older than 2.0, unchanged); what a missed
  planned day should trigger; the wording after an early stop; the rest-time limits (0–600 s) and at most 10 sets.
- **Privacy/legal**: the new privacy and cookie texts; how long messages, notes and old program versions are kept after a patient disconnects;
  how a patient's request to see private notes is handled.
- **Native speakers**: all new texts in French, Arabic, Western Armenian, Spanish, German, Italian and Turkish. They were written by Claude.
  Western Armenian and the Arabic exercise wording first.
