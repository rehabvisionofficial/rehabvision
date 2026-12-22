import { plural } from './plural.js'

const p = plural('en')

export default {
  // Exercise names that can't be found (care/names.js)
  customExercise: 'Custom exercise',
  exerciseGone: 'Exercise unavailable',

  // Navigation
  navToday: 'Today', navProgress: 'Progress', navMessages: 'Messages', navCare: 'Care team', navSettings: 'Settings',
  navReview: 'Review', navTemplates: 'Programs', navMore: 'More', navWork: 'Your work', navAccount: 'Account',
  back: 'Back', retry: 'Try again', close: 'Close', save: 'Save', edit: 'Edit', remove: 'Delete', undo: 'Undo', send: 'Send', on: 'On', off: 'Off',
  loadFailed: 'This could not be loaded.', stale: (time) => `Not up to date: last loaded at ${time}.`,

  // Today
  guide: 'Guide',
  exercises: (n) => p(n, { one: '# exercise', other: '# exercises' }),
  today: {
    unlinkedTitle: 'Have an invitation from your physiotherapist?', unlinkedText: 'Enter the code they gave you. You will see their name before anything is shared.', unlinkedGo: 'Enter invitation',
    noplanTitle: 'Your exercises will appear here when assigned.', noplanText: 'There is nothing you need to do now.', noplanGo: 'View care team',
    assignedTitle: (n) => p(n, { one: 'You have one assigned exercise.', other: 'You have # assigned exercises.' }), assignedText: 'Your physiotherapist has not set any days.', assignedGo: 'View exercises',
    weeklyTitle: (done, goal) => `${done} of ${goal} sessions this week`, weeklyText: 'You choose the days.', weeklyGo: 'Get ready',
    weekDoneTitle: 'You reached this week’s goal.', weekDoneText: 'Nothing more is planned this week.', weekDoneGo: 'View week',
    dueTitle: (n) => p(n, { one: 'One exercise today.', other: '# exercises today.' }), dueText: 'Start with the setup.', dueGo: 'Get ready',
    partialTitle: (done, n) => `You finished ${done} of ${p(n, { one: '# exercise', other: '# exercises' })}.`, partialText: 'You can go on where you left off.', partialGo: 'Review and resume',
    stoppedTitle: 'You stopped early today.', stoppedText: 'Your report is saved. You can review it here.', stoppedPending: 'Your report is on this device and has not been sent yet.', stoppedGo: 'Review summary',
    completeTitle: 'That’s everything planned for today.', completeText: 'There is nothing more to do.', completeGo: 'View summary',
    restTitle: 'Nothing scheduled today.', restText: (day) => `Your next session is ${day}.`, restNone: 'No further session is scheduled yet.', restGo: 'View week',
    skippedTitle: 'You skipped today.', skippedText: 'That’s noted. There is nothing to catch up on.', skippedGo: 'View week',
    pausedTitle: 'Your program is on a break.', pausedUntil: (day) => `Your physiotherapist paused it until ${day}.`, pausedOpen: 'Your physiotherapist paused it. They will tell you when to go on.', pausedGo: 'View care team',
    endedTitle: 'Your program has ended.', endedText: 'Your physiotherapist set an end date and it has passed.', endedGo: 'View progress',
    replyTitle: (name) => `${name} replied to you.`, replyText: 'Read the reply before you go on.', replyGo: 'Read reply',
    changedTitle: (name) => `${name} changed your program.`, changedText: 'See what is new before you start.', changedGo: 'Review plan',
    gapTitle: 'Welcome back.', gapText: 'Here’s your current plan. There is nothing to catch up on.', gapGo: 'Review plan',
  },
  encourage: { due: 'One step at a time.', partial: 'You already made a start.', complete: 'Well done for today.', stopped: 'Stopping when something feels wrong is the right thing to do.', rest: 'Rest is part of the plan.' },
  offline: 'You are offline. You are seeing the last loaded plan.',
  setBy: (name, date) => `Set by ${name} on ${date}`,
  startsOn: (date) => `Starts on ${date}`,
  yourExercises: 'Your exercises', todaysExercises: 'Today’s exercises', doneToday: 'Done today', stoppedToday: 'Stopped today', startedToday: (n, planned) => `${n} of ${planned} repetitions done`,
  stoppedNote: 'You stopped this one earlier today. Read “When to stop” again, and only go on if your physiotherapist agrees.',
  whenToStop: 'When to stop', instructions: 'Instructions for you',
  dose: (sets, reps) => (sets > 1 ? `${sets} sets of ${reps}` : p(reps, { one: '# repetition', other: '# repetitions' })),
  rest: (sec) => `${sec} s rest`, fromTo: (a, b) => `from ${a}° to ${b}°`,
  notToday: 'Not today', skipTitle: 'Skip today?', skipText: 'You can say why. Your physiotherapist sees it.', skipGo: 'Skip today',
  barrierQ: 'Did something get in the way? (optional)',
  barriers: { time: 'No time', discomfort: 'Discomfort', unclear: 'The instructions are unclear', camera: 'The camera did not work', equipment: 'Missing equipment', other: 'Something else' },
  newPlan: 'What changed', planOk: 'I’ve read it', noChanges: 'No differences from the version before.',
  change: {
    added: (x) => `New: ${x}`, removed: (x) => `Removed: ${x}`, order: 'The order of the exercises changed',
    field: (x, f, a, b) => `${x}: ${f} ${a} → ${b}`, text: (x, f) => `${x}: ${f} changed`, schedule: (a, b) => `Schedule: ${a} → ${b}`,
  },
  customEdited: 'Patients keep the version in their program until you publish the program again.',
  fields: { howTo: 'how to do it', startAngle: 'start', targetAngle: 'target', permittedMin: 'lowest safe angle', permittedMax: 'highest safe angle', reps: 'repetitions', sets: 'sets', restSec: 'rest (seconds)', stopCriteria: 'when to stop', instructions: 'instructions' },

  // Schedule in words
  sched: { none: 'No set days', weekly: (n) => p(n, { one: 'Once a week, any day', other: '# times a week, any days' }), days: (list) => list, until: (s, d) => `${s}, until ${d}` },

  // The week
  week: 'This week', weekRange: (a, b) => `Monday ${a} to Sunday ${b}`,
  weekLine: (done, goal) => `${done} of ${goal} sessions this week`, nextLine: (day) => `Next: ${day}`, weekClosed: 'This week is complete.',
  day: { completed: 'completed', partial: 'started, not finished', stopped: 'stopped early', skipped: 'skipped', unlogged: 'nothing recorded', due: 'today', upcoming: 'planned', rest: 'rest day', paused: 'break', open: 'no session planned' },
  toDate: (done, due, pct) => `${done} of ${due} sessions that were due so far (${pct}%)`,
  weekWhy: 'What do these numbers mean?',
  weekWhyText: 'A session is one planned day, however many exercises or attempts it has. The week runs from Monday to Sunday. “Due so far” leaves out days still to come, rest days and breaks. A day counts as completed when every planned repetition was recorded or logged. “Nothing recorded” only means we have no record of it.',
  counts: { partial: (n) => `${n} started`, stopped: (n) => `${n} stopped early`, skipped: (n) => `${n} skipped`, unlogged: (n) => `${n} with nothing recorded` },
  goalTitle: 'My personal goal', goalPlaceholder: 'For example: walk to school with my friends', goalHelp: 'Only you see this.', goalAdd: 'Add a personal goal',
  milestones: { first_setup: 'Your first setup is done.', first_checkin: 'You sent your first check-in.', first_question: 'You asked your first question.', plan_reviewed: 'You read your new plan.' },

  // Routine
  routine: 'Your routine', step: (i, n) => `Exercise ${i} of ${n}`, previewIntro: 'Read this first. The camera stays off until you turn it on.',
  equipment: 'You need', holdFor: (s) => `Hold for ${s} s`, begin: 'Get ready', next: 'Next exercise', nextUp: (x) => `Next: ${x}`, logByHand: 'I did this without the camera',
  handTitle: 'Log without the camera', handText: 'Your physiotherapist allowed this for this exercise. No angles are recorded.', handGo: 'Log as done',
  finishRoutine: 'Go to summary', endHere: 'Finish here for now', planChanged: 'Your physiotherapist changed your program while you were exercising. This is the new version.', planStopped: 'Your program was paused or ended. Please don’t go on with it now.', planUnknown: 'We couldn’t check for changes to your plan. You are seeing the last version.',
  summary: 'Summary', recorded: (planned, done, ok) => `${planned} planned · ${done} recorded · ${ok} reached target`,
  extra: (n) => p(n, { one: '# repetition more than planned was recorded. You don’t need to do more than planned.', other: '# repetitions more than planned were recorded. You don’t need to do more than planned.' }),
  noMeasure: 'No measurements', noMeasureWhy: 'Nothing was measured, so there are no angles or percentages for this record.', byHand: 'Logged by hand', byHandWhy: 'Reported by the patient. The camera did not measure this.', byCamera: 'Measured by camera',
  highest: 'Highest recorded angle', lowest: 'Lowest recorded angle', average: 'Average', averageWhy: (n, up) => `The average of the ${up ? 'highest' : 'lowest'} point of all ${n} recorded repetitions, including those that did not reach the target.`,
  reachedWhy: 'A repetition counts as reaching the target when it covers at least 80% of the way from the start to the target.', targetThen: (d) => `Target at that time: ${d}°`,
  gaps: (n, s) => p(n, { one: `The camera lost sight once (${s} s in total). This is not a missed repetition.`, other: `The camera lost sight # times (${s} s in total). These are not missed repetitions.` }),
  noList: 'Only totals were saved for this record, so single repetitions can’t be shown.', table: 'Show as a table', chart: 'Show as a chart', rep: 'Repetition', angle: 'Angle', reachedCol: 'Reached target', yes: 'Yes', no: 'No',
  ended: { finished: 'Finished', stopped: 'Stopped early', interrupted: 'Interrupted' },
  state: { saving: 'Saving…', saved: 'Saved. Your physiotherapist can see it.', savedAlone: 'Saved.', pending: 'Not sent yet. It is kept on this device and will be sent when you are online. If you clear this browser’s data before that, it is lost.', failed: 'This could not be saved.' },
  reviewed: (name, date) => `Reviewed by ${name} on ${date}`,
  feel: 'How was it?', feelOptional: 'Everything here is optional.', painQ: 'Pain during this exercise', painNone: '0 = no pain, 10 = worst pain', painSkip: 'No answer', painUnsure: 'May not have been answered (older version of the app)', difficultyQ: 'How hard was it?', difficulty: { easy: 'Easy', right: 'About right', hard: 'Hard' },
  incidentQ: 'Did something go wrong?', noteQ: 'Note or question for your physiotherapist', reportGo: 'Save report', reportSaved: 'Report saved', reportPending: 'Your report is kept on this device and will be sent later.',
  limits: 'Your physiotherapist reads this when they are at work, and a reply can take a while. RehabVision is not watched all the time. In an emergency, call your local emergency number.',
  pain: 'Pain', painReported: (n) => `Pain ${n}/10`, difficultyLabel: 'Difficulty', problem: 'Reported problem', note: 'Note', barrier: 'What got in the way', noAnswer: 'not answered',

  // Coach: everything on the camera screen (in the coach's language)
  coach: {
    cameraTitle: 'The camera helps count your repetitions', cameraWhat: 'It looks for your joints and measures one angle.', cameraStays: 'The picture stays on this device and is never saved or sent.', cameraSaved: 'Saved: your angles, repetitions and times, the plan you followed, and what you choose to report.',
    frame: 'How to stand', keepSeen: (list) => `The camera must see: ${list}.`, startCamera: 'Turn on the camera', starting: 'Starting the camera…', loading: 'Loading the movement model…',
    joints: { shoulder: 'shoulder', elbow: 'elbow', wrist: 'wrist', hip: 'hip', knee: 'knee', ankle: 'ankle', foot: 'foot', hand: 'whole hand' },
    seen: 'I can see you', notSeen: 'I can’t see you well yet', seenHelp: 'Get into the starting position, then start.', notSeenHelp: 'Step back or turn until the parts named below are in the picture.', ready: 'I’m ready', readyAnyway: 'The camera must see you before counting can start.',
    set: (i, n) => `Set ${i} of ${n}`, pause: 'Pause', resume: 'Go on', stop: 'Stop', pausedTitle: 'Paused', pausedText: 'Take your time. Nothing is counted.', awayText: 'You left this screen, so counting stopped.', restTitle: 'Rest', restNext: (i, n) => `Next: set ${i} of ${n}`, restSkip: 'Start the next set', restMore: 'I need more time', restWait: 'Start when you are ready.', lost: 'I can’t see you. Counting is on hold and your repetitions are kept.',
    finishHere: 'Finish', doneTitle: 'That was the last planned repetition.', left: (n) => p(n, { one: '# repetition left', other: '# repetitions left' }),
    err: { denied: 'The camera is blocked for this site.', deniedHelp: 'Open the site settings next to the address (or your phone’s settings for this browser), allow the camera, then try again.', missing: 'No camera was found.', missingHelp: 'Connect a camera, or open RehabVision on a phone or tablet.', busy: 'The camera is being used by another app.', busyHelp: 'Close video calls and other camera apps, then try again.', unsupported: 'This browser can’t use the camera here.', unsupportedHelp: 'Use a current version of Chrome, Safari, Edge or Firefox, with an address that starts with https.', model: 'The movement model could not be loaded.', modelHelp: 'Check your connection and try again. The model is about 10 MB.', ended: 'The camera stopped.', endedHelp: 'Your repetitions are kept. Turn the camera on again to go on.', unknown: 'The camera could not be started.', unknownHelp: 'Close other apps that use the camera, reload the page, then try again.' },
    help: 'Setup help', report: 'Tell my physiotherapist', silent: 'The sound is off. Everything is also shown here.',
  },

  // Progress
  progress: 'Progress', history: 'History', historyIntro: 'Your angles, repetitions and what you reported. The camera picture is never saved.', trends: 'One exercise over time',
  filterExercise: 'Exercise', filterSide: 'Side', filterFrom: 'From', filterTo: 'To', all: 'All', clear: 'Clear filters', noMatch: 'No sessions match these filters.', noHistory: 'Finished exercises appear here with their date, repetitions and angles.', open: 'Details', thatDay: 'Reply about this session',
  trendIntro: 'The highest or lowest point of each camera session for one exercise and side. A change in angle is not proof of recovery; your physiotherapist reads it together with everything else.', trendOne: 'There is one measurement so far. A line needs at least two.', trendNone: 'No camera measurements for this exercise yet. They appear after your first session.', trendLabel: (x, n) => `${x}: ${n} camera sessions`, trendMark: 'Program changed', trendGap: 'Camera lost sight', trendMixed: 'Sessions with another start angle, target direction or measuring method are not connected by the line.', thDate: 'Date', thBest: 'Furthest angle', thTarget: 'Target then', thReps: 'Recorded / planned', thReached: 'Reached target', thVersion: 'Program version', unit: 'degrees',

  // Messages
  messages: 'Messages', messagesWith: (name) => `Messages with ${name}`, noMessages: 'No messages yet.', writeTo: (name) => `Write to ${name}`, about: (x) => `About: ${x}`, aboutNone: 'General question', sent: 'Sent', seen: 'Seen', sendingNow: 'Sending…', notSent: 'Not sent', you: 'You', cantSend: 'You are not connected to a physiotherapist, so new messages can’t be sent. You can still read the old ones.', unread: (n) => p(n, { one: '# new message', other: '# new messages' }), draftKept: 'Draft kept on this tab',

  // Care team
  connected: 'Connected with', since: (d) => `since ${d}`, whatShared: 'They see your exercises, results, reports and messages. They don’t see your personal goal or your reminder settings.', findOthers: 'Find physiotherapists', findOthersHelp: 'Browse public profiles. You connect with an invitation code from the physiotherapist, not from the list.', leaveSection: 'Disconnect', leaveText: 'Your exercises end today and you can no longer write to each other. Your past sessions and messages stay in your history.',

  // Settings
  display: 'Display', showProgress: 'Show weekly progress', celebrations: 'Short acknowledgements', toneLabel: 'Guide wording', tone: { minimal: 'Minimal', encouraging: 'Encouraging' }, coachVoice: 'Coach language',
  reminders: 'Reminders', remindersIntro: 'These appear when you open RehabVision.', noReminders: 'Nothing new right now.', remindOffer: 'Would you like a reminder on planned days?', remindOfferText: 'You can turn on one short notification per planned day. You can change this any time.', remindYes: 'Show me how it looks', remindNo: 'Maybe later',
  remindPreview: 'This is all it says', remindPreviewText: 'You have an update in RehabVision.', remindPrivacy: 'No name, exercise or health detail is shown. People near your screen can see the name of the app.', remindOn: 'Turn on for this device',
  remItem: { routine: 'You have a session planned today.', reply: (n) => p(n, { one: 'You have an unread message.', other: 'You have # unread messages.' }), plan: 'Your program has changed.', recap: (done, goal) => `Last week: ${done} of ${goal} sessions.`, digest: (n) => p(n, { one: '# item is waiting for your review.', other: '# items are waiting for your review.' }) },
  push: { title: 'Notifications on this device', unsupported: 'This browser can’t show notifications. Reminders still appear here when you open the app.', insecure: 'Notifications need a secure (https) address.', unconfigured: 'Notifications are not set up on this server yet. Reminders appear here when you open the app.', denied: 'Notifications are blocked in your browser. You can allow them in the site settings if you change your mind.', ios: 'On iPhone and iPad, add RehabVision to the Home Screen first:', iosSteps: ['Tap the Share button in Safari.', 'Choose “Add to Home Screen”.', 'Open RehabVision from the new icon and turn on notifications here.'], onThis: 'This device gets notifications.', failed: 'Notifications could not be turned on.', devices: 'Your devices', thisOne: 'this device', lastUsed: (d) => `last used ${d}` },
  pref: { routine: 'Planned sessions', replies: 'Replies and program changes', recap: 'Weekly recap', digest: 'Workday summary', followUp: 'A second reminder two hours later', time: 'Time', quiet: 'Quiet hours', from: 'from', to: 'to', zone: (z) => `Times are in ${z}.`, useHere: 'Use this device’s time zone', snooze: 'Remind me later today', minutes: (m) => (m < 60 ? `${m} min` : p(m / 60, { one: '# hour', other: '# hours' })), snoozed: (time) => `Reminder moved to ${time}.`, pause: 'No reminders until', pausedTo: (d) => `Reminders are paused until ${d}.`, resume: 'Resume reminders' },

  // Physio: dashboard and review
  glance: 'At a glance', mPatients: 'Patients', mReviews: 'To review', mSessions: (d) => `Sessions, last ${d} days`, reviewTitle: 'To review', reviewIntro: 'Reports, questions and missing records from your patients. Items stay here until you mark them as handled.', reviewEmpty: 'Nothing to review.', reviewAll: 'See all', reviewHandled: 'Handled', reviewOpen: 'Open',
  reason: { incident: 'Reported a problem', pain: (n) => `Reported pain ${n}/10`, stopped: 'Stopped early', discomfort: 'Discomfort got in the way', question: 'Has a question or note', unclear: 'Instructions are unclear', camera: 'Camera trouble', equipment: 'Missing equipment', low_target: (g, n) => `${g} of ${n} repetitions reached the target in the last 7 days`, no_reps: 'Camera sessions without repetitions in the last 7 days', missed: (n, days) => p(n, { one: `Nothing recorded for a planned day: ${days}`, other: `Nothing recorded for # planned days: ${days}` }), quiet: 'No records in the last 7 days (no schedule set)' },
  reasonShort: { incident: 'Problem', pain: 'Pain', stopped: 'Stopped', discomfort: 'Discomfort', question: 'Question', unclear: 'Unclear', camera: 'Camera', equipment: 'Equipment', low_target: 'Below target', no_reps: 'No repetitions', missed: 'Missing records', quiet: 'No records' },
  noProof: 'A missing record does not prove that nothing was done.', status: { new: 'New', acknowledged: 'Seen', handled: 'Handled' }, act: { acknowledge: 'Mark as seen', handle: 'Mark as handled', reopen: 'Reopen' }, did: { acknowledge: 'marked it as seen', handle: 'marked it as handled', reopen: 'reopened it', new_report: 'New report: opened again', records_arrived: 'Closed: the missing records arrived' }, openSession: 'Open session', openPatient: 'Open patient', reply: 'Reply', amend: 'Change program', trail: 'What happened', emergencyNote: 'This list is not an emergency service. Patients are told that replies can take a while.',

  // Physio: patients
  patients: 'Patients', invite: 'Invite patient', manageInvites: 'Invitations', payHelp: 'Your payment ID is in Billing.', sortBy: 'Sort by', sort: { review: 'To review first', name: 'Name', activity: 'Last activity' }, show: 'Show', filter: { all: 'All patients', review: 'With items to review', noplan: 'Without a program', recent: 'Active in the last 7 days' }, noPatients: 'No patients yet. Create an invitation and give it to your patient.', noPatientMatch: 'No patients match.', shown: (a, n) => `${a} of ${n}`, more: 'Show more', lastSeen: 'Last activity', never: 'No sessions yet', program: 'Program', nextOn: 'Next', openItems: (n) => p(n, { one: '# to review', other: '# to review' }), pausedChip: 'On a break', noProgram: 'No program', actions: 'More actions', demoNote: 'Example data',

  // Physio: one patient
  tabs: { overview: 'Overview', program: 'Program', timeline: 'Timeline', results: 'Results', messages: 'Messages', notes: 'Private notes' }, allPatients: 'All patients', latest: 'Latest activity', highestPain: (d) => `Highest reported pain, last ${d} days`, noPain: 'No pain reported', currentProgram: 'Current program', noneYet: 'No program yet.', notSeenYet: 'The patient has not opened this version yet.', seenByPatient: 'Opened by the patient', editProgram: 'Edit program', createProgram: 'Create program', versionN: (n) => `Version ${n}`, legacy: 'Assigned before versions existed', versions: 'All versions',
  pauseGo: 'Take a break', pauseTitle: 'Pause this program', pauseFrom: 'First day', pauseUntil: 'Last day (optional)', pauseText: 'No sessions are planned or missed during a break.', resumeGo: 'End the break', pausedNow: (d) => (d ? `On a break until ${d}` : 'On a break, no end date'),
  tl: { program: (n) => `Program version ${n} published`, session: 'Session', skip: 'Skipped the day', messageIn: 'Message from the patient', messageOut: 'Your message', review: 'Review', }, tlEmpty: 'Nothing has happened yet.', loadOlder: 'Show older',
  compare: 'Compare', compareWith: 'Compare with', compareNone: 'No other session of this exercise and side with camera measurements.', compareChanged: 'The plan was different, so read these numbers next to each other with care.',
  notesIntro: 'Only you can read these notes. They are never shown to the patient, printed or sent.', noteAdd: 'Add note', noteDelete: 'Delete this note?', noteDeleteText: 'It can’t be brought back.', visibleToPatient: 'The patient sees this message.', quick: 'Quick replies (you can edit them)', quickList: ['Thank you, I have seen your report.', 'Please stop this exercise until we have spoken.', 'I have changed your program. Please read it before your next session.', 'Can you tell me more about when it happens?'], sendPreview: 'This is what the patient will see',

  // Program editor
  ed: {
    title: (name) => `Program for ${name}`, startFrom: 'Start from', blank: 'Empty program', current: 'Current program', earlier: (n) => `Version ${n}`, template: 'Template', limit: (n) => (n == null ? 'Check every value for this patient. Suggested angles are only a starting point.' : `Your plan allows ${n} exercises per patient. Check every value for this patient. Suggested angles are only a starting point.`), add: 'Add exercise', up: 'Move up', down: 'Move down', drag: 'Drag to reorder', movement: 'Movement', dosing: 'Amount', safe: 'Safe range', safety: 'Safety', repsPerSet: 'Repetitions per set', sets: 'Sets', restSec: 'Rest between sets (s)', totalReps: (n) => `${n} repetitions in total`, instructions: 'Extra instructions for this patient (optional)', selfReport: 'The patient may log this without the camera', upwards: 'The angle increases towards the target', downwards: 'The angle decreases towards the target', opposite: 'The direction is the opposite of the recorded movement. Check that this is intended.', otherSide: 'The side differs from the recorded movement. Check that this is intended.',
    schedule: 'Schedule', schedNone: 'No set days', schedDays: 'On set days', schedWeekly: 'Times per week', perWeek: 'Sessions per week', from: 'Valid from', until: 'Until (optional)', zone: (z) => `Days are counted in the time zone ${z}.`, now: 'Now', proposed: 'New', unchanged: 'No changes yet', preview: 'Patient view', review: 'Review and publish', publishTitle: (name) => `Publish for ${name}?`, publishText: (name, date) => `${name} will see this program from ${date}. Past results keep the program they were done with.`, publish: 'Publish', published: (name) => `Program published for ${name}`, affected: 'Planned days in the next 4 weeks', kept: (n) => `${n} stay`, added: (n) => `${n} new`, dropped: (n) => `${n} removed`, draftBack: 'Your unsaved draft was restored.', discard: 'Discard draft', leave: 'Your draft is kept in this tab until you publish or discard it.', stale: 'Someone changed this program since you opened it. Your draft is kept. Compare it with the new version, then publish again.', useNewest: 'Compare with the newest version', fix: (n) => p(n, { one: 'One thing needs your attention before you can publish.', other: '# things need your attention before you can publish.' }), clearanceMissing: (x) => `Confirm clinical clearance for ${x}.`, empty: 'Add at least one exercise, or publish an empty program to stop all exercises.', emptyPublish: 'This removes all exercises.', saveTemplate: 'Save as template', templateName: 'Template name', templateSaved: 'Template saved', twice: 'This exercise and side is already in the list', whole: (a, b) => `Enter a whole number from ${a} to ${b}`, pickDay: 'Choose at least one day', badDate: 'Choose a date from today on', badEnd: 'Must be on or after the first day',
  },
  tpl: { title: 'Program templates', intro: 'Reusable exercise settings. Templates hold no patient details and no clearance: you check and confirm every program for each patient. Changing a template does not change any patient’s program.', none: 'No templates yet. Create one here or save a patient’s program as a template.', create: 'New template', deleteTitle: (n) => `Delete “${n}”?`, deleteText: 'Programs that were made from it stay as they are.', name: 'Name', use: 'To use a template, open a patient and choose “Edit program”.' },

  // Printing
  print: { program: 'Print program', report: 'Progress report', go: 'Print or save as PDF', programTitle: 'Exercise program', reportTitle: 'Progress report', patient: 'Patient', by: 'Physiotherapist', valid: 'Valid from', printed: 'Created on', range: 'Period', include: 'Include', incPain: 'Pain and difficulty', incNotes: 'What the patient reported', incPlan: 'Current program', limits: 'Angles are estimates from a camera and not a clinical measurement. “Reached target” means at least 80% of the way from start to target. Days without a record are not proof that nothing was done.', source: 'Source', none: 'No sessions in this period.', noPrivate: 'Private notes are never included.' },

  // Creating an exercise
  cx: { stages: ['Choose how', 'Pose', 'Check', 'Describe', 'Try and save'], leaves: 'Your description is sent to an AI service to prepare a draft. Don’t include patient names or details. Posing by hand stays in this browser until you save.', limit: 'Only the joint and movement named here are measured. Other parts of the pose are shown but not measured.', aiDraft: 'This is a suggestion. Check and edit everything before you save.', assignNext: 'Saved to your private exercises. To give it to a patient, open the patient and edit their program.' },

  err: {
    careStale: 'This program was changed somewhere else since you opened it.', careStart: 'The start date must be today or later.', careEnd: 'The end date must be on or after the start date.', careDays: 'Choose at least one day of the week.', carePerWeek: 'Choose 1 to 7 sessions a week.', carePause: 'Choose valid dates for the break.', careMessage: (n) => `Write a message (max ${n} characters).`, careNoSend: 'You are not connected to a physiotherapist, so messages can’t be sent.', careNote: (n) => `Write a note (max ${n} characters).`, careTplName: 'Give the template a name (max 80 characters).', careTplMax: (n) => `You can save at most ${n} templates.`, careOne: 'Add at least one exercise.', careCamera: 'This exercise needs the camera.', careSkip: 'You have no exercises to skip today.', careGoal: 'Your goal can have at most 200 characters.', carePushOff: 'Notifications are not set up yet.', carePushBad: 'This browser can’t receive notifications.', carePushMax: 'Remove another device first.', needVerify: 'Get verified to use this.', needPlan: 'Choose a plan and pay to continue.', carePay: 'Your subscription has ended. Renew it in Billing to make changes.',
    exSets: (n, max) => `Exercise ${n}: sets must be a whole number from 1 to ${max}.`, exRest: (n, max) => `Exercise ${n}: rest must be from 0 to ${max} seconds.`, exInstr: (n, max) => `Exercise ${n}: instructions can have at most ${max} characters.`,
  },
}
