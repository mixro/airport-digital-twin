# Progress

Read this file and [SPEC.md](SPEC.md) at the start of every session.

## Finished phases

| Phase | State |
| --- | --- |
| 1. Foundation | Finished: app shell, phone layout, engine in a worker, clock and speeds, seed files, alarms with causes, control bank, recorder with rewind, language files |

## Approved changes to the specification (28 December 2026)

- Traffic mix: 65% narrow-body, 10% turboprop, 20% wide-body, 5% cargo.
- 8 of the 24 passenger stands take wide-body aircraft.
- No super aircraft in the schedule, because the airport is code E. The wake rule stays in the table and the lesson.
- Category II lights: the 1 s group is the inner 300 m of approach lights, threshold, runway end, centreline, touchdown zone and stop bars. Runway edge and outer approach lights have 15 s.
- Runway centreline and touchdown zone lights are added for runway 09.
- Departure wake separation is a time.
- TypeScript 6.0 until typescript-eslint supports version 7.
- Supply check for every asset from phase 1; lesson player from phase 3.
- The 3D scene draws people near the camera, up to about 2,000. The engine tracks all passengers.
- Rewind covers the last 24 simulated hours.
- No satellite fire station at first. No de-icing milestones.

## Decisions

- The engine state is plain data that survives JSON. Snapshots, rewind, export and browser storage use the same copy.
- Commands take effect between two one-second steps, so results never depend on playback speed.
- The simulation epoch is 15 March 2027, 00:00 local time (UTC+3). Times are stored in seconds from this UTC instant.
- The session is saved in IndexedDB every 20 seconds. A new build of the app starts a new session.
- Add `?fresh` to the address for a new session, and `seed`, `hour` and `weather` to choose its start.

## Open work and known limits

- Pages of later phases show a note with their phase number.
- Frame rate on a real graphics card and behaviour on a real phone are not tested.
