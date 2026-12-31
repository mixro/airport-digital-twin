# Progress

Read this file and [SPEC.md](SPEC.md) at the start of every session.

## Finished phases

| Phase | State |
| --- | --- |
| 1. Foundation | Finished: app shell, phone layout, engine in a worker, clock and speeds, seed files, alarms with causes, control bank, recorder with rewind, language files |
| 2. The airport in 3D | Finished: true-scale site, terminal with five levels inside, tower, cargo, energy centre, fuel farm, airfield lamps driven by circuit current, day and night, rain, fog and storm, eight camera views, search, viewpoints, map, list view, asset panel with supply path |
| 3. Traffic, stands and turnaround | Finished: 126 aircraft visits a day, separation, runway changes, go-arounds, taxi routes with one aircraft on each segment, stand planning, turnaround with 14 tasks and a critical path, 111 vehicles, 16 A-CDM milestones, aircraft, vehicles and bridges in 3D, pages Flights, Runway and traffic, Stands, lesson player and two lessons |
| 4. Passengers and baggage | Finished: every passenger with show-up time, queues, staff pools, security, passport control, shops, boarding and missed flights; every bag with its own way through 14 belts, two sorters, early store, make-up and carousels; safe order for jams; matching of bags and passengers; screens with a database link that can fail; people, bags and belts in 3D; two pages and two lessons |
| 5. Power and airfield | Finished: 33 kV grid, 11 kV open ring, 400 V boards, protection with fault indicators, automatic change-over, three generators, three UPS with batteries, load steps, solar field; 19 light circuits; landing category from signals, lights, sensors, radar and batteries; pages Electrical, Airfield lighting, Navigation and weather; dark buildings, cables, exhaust and landing beams in 3D; three lessons |
| 6. Fuel, fire and rescue | Finished: road tankers, three tanks, pumps, filters and an underground ring with valves; fuel account, tightness test, leak, spill and emergency stop; storm drains, oil separator, pond and flooded taxiway; nine fire zones with an eleven-step plan of command and proof; rescue vehicles, drills, aircraft fire and fire category; three pages, 3D drawing of fire, smoke, foam and water, and three lessons |
| 7 Building services | Finished: heating and cooling, water, lifts and escalators, IT, security, lighting and energy, with pages, 3D equipment, faults and six lessons |
| 8 Operations center | Finished: overview with status, decisions and controls for the whole day; cargo terminal, access road, parking, taxis and buses; job orders, technicians, spare parts and planned work; reports with live data and marked synthetic history; rights table; cargo hall, road traffic and technicians in 3D; four lessons |
| 9 Simulation Center | Finished: 49 scenarios in ten groups with own time, traffic, weather, seed and extra faults; automatic and guided mode; a control bar on every page; the same day without the fault, without an answer and with a good plan in a second worker; going back, watching again and deciding again; result, debrief and reaction times |
| 10 Learning | Finished: 21 lessons, five journeys in 3D, 28 hidden-fault exercises in three levels, eight safe repairs, six shift challenges with messages and a score, 120 quiz questions, a glossary of 90 words with pop-ups, skill map with next step, result file, printable summary, and an instructor view with exercise codes and a class table |
| 11 Final quality | Finished: layers for temperature, passenger density, queue time and noise; following a bag in 3D; optional sound; a late aircraft stays late on its next flight; accessibility check of every page in both themes; README and user guide |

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

- `src/engine/walk.ts` holds all places and ways in the terminal. The engine takes walking times from it, and the scene draws people on the same lines.
- The scene asks the engine for people and belts about once a second (`query` of a module) and calculates positions between two answers.
- Bags and passengers have balance numbers. The tests prove that nobody and nothing gets lost.
- A new system page is built from `src/app/components/system.tsx` (Flow, Pick, Selected, TrendBlock).

- `src/engine/systems/supply.ts` calculates which source feeds each part from the closed switches. No board knows its source in advance.
- After a grid failure three boards wait for the grid: normal power of both piers and of the energy centre (chillers). The generators could not start them safely.
- Every system can report its electrical load with `ctx.use`. The rest of each board (shops, sockets) is `BASE_KW` in `src/seed/power.ts`.
- `src/scene/flood.ts` holds the light level of each building zone. A dead board makes its zone dark.

- Fuel is counted in litres. `fuelBalance` proves that every litre is in a tank, a truck, an aircraft or on the ground.
- A fire zone empties by itself. The other zones keep working. If nobody resets a checked zone, the duty officer does it after 10 minutes.
- An incident sends vehicles only after the crew time of about 30 seconds. The response time counts from the call.

- One air zone stands for one large hall. A zone has one temperature, one CO₂ value and one valve loop with a 15 second sensor delay.
- The normal day in the energy page is a measured clear day of this model (`NORMAL_MW` in `src/seed/energy.ts`).
- Security calls always follow the steps look, close, send, report. What staff would search for is not described.

- `src/app/components/status.tsx` is the only place that calculates status figures and alarm counts. The header, the overview and the decision list use it.
- A job order puts a hidden fault with `work: true` on the machine for planned work. So the systems need no second way to switch a machine off.
- `src/engine/systems/records.ts` writes one record each hour. Days before the start are made from the seed (`historyDay`) and are always called synthetic.
- An alarm can have `hold`: the seconds without the condition before it ends. It stops alarms that come and go.

- A scenario is a list of commands with a time (`src/learn/scenarios.ts`). It never sets a result. `src/learn/run.ts` sends the commands to the engine and measures.
- Commands of a scenario carry `sc: 1`, commands of the good plan `sc: 2`. The debrief shows only commands without this mark as the work of the student.
- A stage begins 20 seconds after its event, so the first alarms are visible when guided mode stops.
- `tests/scenarios-1` to `-4` run every scenario to its end three times: normal, without an answer and with the good plan. Each scenario has a `proof`: the alarm and the figure that must become worse.
- A cooling plant without water flow keeps its cooling water below the air temperature, and starts again when the chilled water is warm. Before, it could not start again on a hot day.
- In fog, departures need a larger gap to arrivals and only three aircraft taxi at the same time.

- `src/learn/plans.ts` joins scenarios and shifts, so both use the same run, comparison and debrief. A shift is a scenario of 100 minutes with several events and three messages.
- The score of a shift compares the student with the run without an answer and the run with a good plan. Weights: safety 35, delay 25, passenger care 20, communication 15, energy 5.
- A hidden fault is a normal fault with `hidden: true`. The worker never sends it to the page, only the number of hidden faults. The browser storage holds the answer, so exercises are not safe for an exam.
- An exercise code holds fault, place, time, weather and seed. It is mixed, not encrypted.
- `pieces()` in `src/app/components/rich.tsx` finds glossary words in every learning text.

- `e2e/a11y.spec.ts` checks every page with axe (WCAG 2.2 A and AA) in both themes. Axe cannot read text in our diagrams, so the test compares their names itself.
- The turning flight of an aircraft keeps its registration, and its arrival delay moves to the next flight (`prev` in the traffic module). `tests/links.test.ts` proves it.
- Sounds are made by the browser (`src/app/sound.ts`). There are no sound files. Sound is off at the start.

- Phone (31 December 2026): diagrams scroll in a box at a readable size (`Swipe` in `diagram.tsx`), tables with the class `cards` show each row as a card, and `src/app/phone.ts` holds the phone helpers. Touch sizes are in the last part of `src/styles/index.css`. `e2e/phone.spec.ts` checks every page on 320, 360 and 430 px and on a phone on its side.
- Smooth movement (31 December 2026): the 3D scene has its own clock (`src/twin/clock.ts`). It runs 1 to 2 seconds of the twin behind the engine at ×1 (about 35 seconds at ×100), changes its rate gently and jumps only at a rewind, a reset or a long step. Before, the clock ran for 0.3 s and stood still for 0.7 s at ×1. `src/scene/smooth.ts` holds `History` (values between two snapshots: bridges, lifts, patrols), `Slides` (no jump when an object starts a new piece of its way) and `Slots` (a unit keeps its place in a rack). The camera moves after the objects, and labels move in every picture. `tests/smooth.test.ts` runs the real layers at ×1, ×10 and ×100 and fails when an object jumps.

## Open work and known limits

- An automatic accessibility check finds only a part of all problems. No person with a screen reader has tested the app.
- Noise in 3D depends only on the distance and the engine state. Wind, ground and buildings are not in the model.
- A bag can be seen in 3D only while it is on a belt. In carts and in the aircraft hold it has a state, but no picture.
- The 3D part of the app is about 300 kB compressed. It loads only when the 3D page opens.
- Temperature, density and queue layers show one value for each zone.

- The good plan of a scenario is one good answer, not proved to be the best one. Some scenarios have no plan, because no command shortens them.
- The cost in the result uses teaching prices, not real prices.
- Going back in time works in steps of five simulated minutes.
- Scenarios are checked with seed 2027. Other seeds and own settings can give weaker or stronger effects.

- Cargo moves in lots of up to four units. Customs, dangerous goods and single parcels are not modelled.
- The road is one flow with one capacity. Cars in 3D follow the flow and the speed, but they are not the cars of single passengers.
- The van and the technician in 3D appear at the machine when the work starts. The drive is not drawn.
- Running hours before the start of the session are synthetic.

- Camera pictures are simple drawings with the real numbers of the twin, not renderings of the 3D scene.
- The IT model has programs, servers, switches and links. It has no single data packets and no cyber attacks.
- Lifts carry groups of people. The scene shows the cabins, but passengers in 3D walk only on the main ways.
- Water pressure is one value for the whole airport.

- A fuel tank rests 3 hours. A common rule is one hour for each foot of depth, which is much longer. The short time is a teaching choice.
- Fuel trucks fill up at their parking place, not at the fuel farm.
- Rescue vehicles slow down for aircraft that taxi. They do not plan a way around a parked or stopped vehicle.
- The aircraft fire is a separate training aircraft on the runway. It is not one of the flights, and people on board are not modelled.
- Fire is one heat value for each zone. Smoke does not move between zones, because the fire doors are assumed to hold.
- Only one part of taxiway B can flood.

- The grid must be stable for 90 seconds before the return. Real airports often wait 10 to 30 minutes. The short time is a teaching choice.
- The network model calculates power, not voltage drop or real fault current. All supplies in the model are in phase after a short check.
- Protection of the ring opens the ring breaker only. The ring switches do not isolate a fault by themselves, so a student can do it.
- Aircraft on final fly exactly on the beam. The needle of the pilot shows only the error of the signal.
- The light output of each brightness step is a typical value, not a value from a standard.

- Passengers of remote stands get into a bus at the bus gate. The bus ride is a fixed time.
- Arriving passengers walk through the pier on the same floor as departing passengers. A real airport separates them.
- One check-in island serves one group of flights. People who never come to the airport are not modelled as no-shows.
- Bags outside the belts (carts, aircraft hold) are tracked by state, not by position.
- At the noon peak all 60 security officers work and people still wait up to 16 minutes. This is intended, so students can improve the plan.

- Aircraft fly 12 NM final approaches and the first 9 NM of the climb. Holding aircraft are not drawn in 3D.
- Vehicles queue behind each other. Their routes never cross a taxi lane, so they do not have to wait for aircraft.

- Frame rate on a real graphics card and behaviour on a real phone are not tested.
- In 3D, new cars and aircraft appear at the far end of their road or approach. Parked cars at the kerb, at the taxi rank and at the car park barrier appear and leave without a drive. Bags go into the bag store without a drive.
- The score of a shift can be high when the good plan itself is not perfect. It is a guide for a talk, not a mark.
- Glossary words have a link to their place in 3D, not a separate picture.
