# Progress

Read this file and [SPEC.md](SPEC.md) at the start of every session.

## Finished phases

| Phase | State |
| --- | --- |
| 1. Foundation | Finished: app shell, phone layout, engine in a worker, clock and speeds, seed files, alarms with causes, control bank, recorder with rewind, language files |
| 2. The airport in 3D | Finished: true-scale site, terminal with five levels inside, tower, cargo, energy centre, fuel farm, airfield lamps driven by circuit current, day and night, rain, fog and storm, eight camera views, search, viewpoints, map, list view, asset panel with supply path |
| 3. Traffic, stands and turnaround | Finished: 126 aircraft visits a day, separation, runway changes, go-arounds, taxi routes with one aircraft on each segment, stand planning, turnaround with 14 tasks and a critical path, 111 vehicles, 16 A-CDM milestones, aircraft, vehicles and bridges in 3D, pages Flights, Runway and traffic, Stands, lesson player and two lessons |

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

- The site, buildings, taxi graph, roads and rooms come from `src/seed/site.ts`. The engine and the 3D scene use the same numbers.
- 3D scene: `src/scene/world.ts` holds the scene; each system adds one layer in `src/scene/layers.ts`. Ground layers share one plane and are drawn in a fixed order, so markings cannot flicker.
- Every asset without its own drawing appears as a box from `src/scene/equipment.ts`.
- Flood lights are a shader term, not real light sources, so 16 masts cost nothing extra.
- Add `quality=high`, `view`, `lvl`, `asset`, `vp` or `cam` to the address of `/3d` to choose the picture.

- Aircraft follow a path (text such as `A|09|X1|...`) with a speed profile. `src/engine/motion.ts` builds the same path for the engine and the scene, so nothing jumps.
- The engine runs 30 simulated minutes before the first picture, so lists and trends are not empty.
- Lessons are data in `src/learn/lessons`. `tests/lessons.test.ts` plays every lesson and proves that it can be finished.
- `window.__twin` gives browser tests and curious students the commands `control`, `send` and `query`.

## Open work and known limits

- Aircraft fly 12 NM final approaches and the first 9 NM of the climb. Holding aircraft are not drawn in 3D.
- Fuel, passengers and bags of a turnaround have a fixed duration for now. Phases 4 and 6 connect them to the real flows.
- Vehicles queue behind each other. Their routes never cross a taxi lane, so they do not have to wait for aircraft.

- Pages of later phases show a note with their phase number.
- Frame rate on a real graphics card and behaviour on a real phone are not tested.
