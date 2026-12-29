// node check.mjs — checks the pure logic in app.js
import assert from 'node:assert/strict';
import * as A from './app.js';

// date keys
assert.equal(A.dateKey(new Date(2026, 0, 5)), '2026-01-05');
assert.equal(A.dateKey(A.fromKey('2026-12-31')), '2026-12-31');

// routine rotation: after the last recorded exercise, wraps, falls back to first
const R = ['Squat', 'Bench press', 'Deadlift'];
assert.equal(A.nextExercise(R, {}), 'Squat');
assert.equal(A.nextExercise(R, { '2026-03-01': { ex: 'Squat' }, '2026-03-03': { ex: 'Bench press' } }), 'Deadlift');
assert.equal(A.nextExercise(R, { '2026-03-03': { ex: 'Deadlift' } }), 'Squat');
assert.equal(A.nextExercise(['Squat', 'Row'], { '2026-03-03': { ex: 'Bench press' } }), 'Squat'); // removed -> first
assert.equal(A.nextExercise(['Squat'], { '2026-03-03': { ex: 'Squat' } }), 'Squat');
assert.equal(A.nextExercise([], {}), null);

// home action: same-day resume vs start on a later date
const hist = { '2026-03-22': { ex: 'Squat', sets: 2, rests: [60, 42], dur: 300 } };
assert.deepEqual(A.homeAction({ routine: R, hist, session: null }, '2026-03-22'), { label: 'Resume', ex: 'Squat', kind: 'record' });
assert.deepEqual(A.homeAction({ routine: R, hist, session: null }, '2026-03-23'), { label: 'Start', ex: 'Bench press', kind: 'start' });
assert.equal(A.homeAction({ routine: R, hist, session: null }, '2026-03-23', 'Row').ex, 'Row');
assert.equal(A.homeAction({ routine: R, hist, session: { ex: 'Deadlift' } }, '2026-03-23').label, 'Resume');

// rest recording from timestamps
const t0 = 1_000_000;
let s = A.newSession('Squat', '2026-03-23', t0);
A.logSet(s, t0);                                  // set 1, rest until t0+60s
assert.equal(A.restLeft(s.rest.end, t0 + 18_000), 42);
A.logSet(s, t0 + 60_000);                         // on time -> 1:00
A.logSet(s, t0 + 60_000 + 42_000);                // early -> 0:42
A.endRest(s, t0 + 102_000 + 78_000);              // overtime -> +0:18
assert.deepEqual(s.rests, [60, 42, 78]);
assert.equal(s.n, 3);
assert.deepEqual(s.rests.map(A.fmtRest), ['1:00', '0:42', '+0:18']);
assert.equal(A.restTaken(t0 + 60_000, t0), 0);   // skipped immediately
assert.equal(A.toRecord(s, t0 + 200_500).dur, 200);
assert.equal(A.toRecord(A.newSession('Row', 'k', t0), t0 + 9_000), null); // 0 sets -> no record

// same-day resume keeps sets and elapsed time
const back = A.resumeRecord(A.toRecord(s, t0 + 200_000), '2026-03-23', t0 + 999_000);
assert.equal(back.n, 3); assert.deepEqual(back.rests, [60, 42, 78]); assert.equal(back.start, t0 + 799_000);

// x/week
const today = new Date(2026, 2, 22);
assert.equal(A.perWeek({ '2026-03-20': 1, '2026-03-21': 1, '2026-03-22': 1 }, today), '3x');      // < 1 week -> min 1
assert.equal(A.perWeek({ '2026-03-01': 1, '2026-03-08': 1, '2026-03-15': 1 }, today), '1x');      // 3 weeks
assert.equal(A.perWeek({ '2026-03-08': 1, '2026-03-10': 1, '2026-03-12': 1 }, today), '1.5x');    // 2 weeks
assert.equal(A.setsLabel(1), '1 set'); assert.equal(A.setsLabel(2), '2 sets');

// storage parsing never throws, flags bad data for backup
assert.equal(A.parseStore(null).bad, false);
assert.equal(A.parseStore('{oops').bad, true);
assert.equal(A.parseStore('{"routine":"x"}').bad, true);
assert.deepEqual(A.parseStore('{"routine":["Squat"],"hist":{}}').data, { routine: ['Squat'], hist: {}, session: null });

// v1–v2 import: routine, completed days, weight×reps kept and survive a same-day resume
assert.equal(A.fromLegacy({}), null);
const L = A.fromLegacy({
  settings: [{ key: 'customRotation', value: ['Chest', 'Back'] }],
  sessions: [
    { id: 'a', date: '2026-03-02', startedAt: 1, finishedAt: 600_001, status: 'completed', workoutType: 0 },
    { id: 'b', date: '2026-03-04', startedAt: 2, status: 'active', workoutType: 1 },
    { id: 'c', date: '2026-03-02', startedAt: 3, finishedAt: 9, accumulatedTime: 120_000, status: 'completed', workoutType: 1 },
  ],
  sets: [
    { sessionId: 'a', setNumber: 2, weight: 135, reps: 8 }, { sessionId: 'a', setNumber: 1, weight: 95, reps: 10 },
    { sessionId: 'a', setNumber: 3, weight: 0, reps: 0 }, { sessionId: 'c', setNumber: 1, weight: 135, reps: 5 },
  ],
});
assert.deepEqual(L.routine, ['Chest', 'Back']);
assert.deepEqual(Object.keys(L.hist), ['2026-03-02']);                     // active session skipped
assert.deepEqual(L.hist['2026-03-02'], { ex: 'Chest', sets: 3, rests: [], dur: 720, lifts: [[95, 10], [135, 8], [135, 5]] });
assert.equal(A.topSet(L.hist['2026-03-02'].lifts), '135 lbs × 8');
assert.equal(A.topSet([[0, 12]]), '');
assert.equal(A.nextExercise(L.routine, L.hist), 'Back');
const rs = A.resumeRecord(L.hist['2026-03-02'], '2026-03-02', t0); A.logSet(rs, t0);
assert.equal(A.toRecord(rs, t0).sets, 4); assert.equal(A.toRecord(rs, t0).lifts.length, 3);
assert.equal(A.fromLegacy({ sessions: [{ id: 'x', date: '2026-01-01', startedAt: 1, finishedAt: 2, status: 'completed', workoutType: 2 }] }).hist['2026-01-01'].ex, 'Deadlift'); // no custom routine -> v1 default

console.log('check.mjs: all passed');
