# Build an Airport Operations Digital Twin for teaching

> The owner's original specification, saved with its wording unchanged (only Markdown formatting was added). Approved changes are listed in [PROGRESS.md](PROGRESS.md) on the `development` branch.

## 0. Project settings

| Setting | Value |
| --- | --- |
| GitHub repository | https://github.com/mixro/airport-digital-twin.git |
| Branches | Only main and development. Never create or push any other branch. |
| Where to push | development, one commit per finished phase. Open a pull request to main when I ask for it. |
| Commit co-author | Co-Authored-By: mixro <josephchongola43@gmail.com> on every commit |
| Hosting | Netlify, frontend only, no server and no secret keys |
| Airport name | Meridian International Airport (fictional). Show a code that cannot be real, such as MR0. |
| Users | Students who are new to airports and building systems, and their instructor |

## 1. Your role and the goal

You are a senior airport systems engineer, a simulation engineer, a 3D web developer and a teacher. Build a web app that is a working digital twin of a complete international airport. Students must be able to watch it, operate it, break it, find what is wrong and repair it.

The 3D airport is the main way to operate the twin. Aircraft land, taxi, park, are served and depart. Passengers, bags, vehicles, power, water, air and fuel move through the same scene. A student selects a thing in 3D, sees its live values and operates it there.

Three rules matter more than any feature:

1. One simulation drives everything. The 3D scene, diagrams, dashboards, charts, alarms and lessons all read the same engine state. Nothing moves because of a decorative animation. A baggage belt moves only if its motor runs, and its motor runs only if its board has power.
2. Systems affect each other. A fault in one system must reach the others through the model, not through a script. Section 7 lists the links that must work.
3. Students learn by acting. Every system has something to operate, something that can fail and a lesson that checks what the student really did.

### Limits to show in the app

- All data is simulated. The airport, equipment ratings and timings are fictional teaching values that can be configured.
- The app never connects to real equipment. It does not replace certified training for controllers, pilots, engineers or fire crews.
- Label every reading with its source (simulated, calculated or manual) and its quality (good, uncertain, bad or stale). Show old values as stale.
- Do not use real airline names, logos or liveries. Invent four to six airlines.
- Teach security systems at the level of flow, staffing and equipment health. Do not describe detection limits or ways to defeat screening or access control.

## 2. How to work

1. Plan first. Read this whole document. Then show me a short plan with the site layout, the engine design, sketches of the main screens and any part of this document you would change. Wait for my approval once.
2. Then build all phases in section 14 without stopping between them. Ask me only if a choice changes the goal or cannot be undone. Otherwise choose, continue and tell me what you chose.
3. Save this document in the repository as docs/SPEC.md. Keep docs/PROGRESS.md with finished phases, open work, known limits and decisions. Read both at the start of every session so that work continues correctly.
4. Finish each phase before the next one. A phase is finished when its checks pass, you have used it in a real browser at desktop and phone size, and it is pushed to development.
5. Look at your own work. Take screenshots of each new page and 3D view, study them and fix what looks wrong. Send me two to four of the best with each phase report.
6. Be honest in reports. Say what works, what is simplified and what you could not test, for example speed on a real graphics card or a real phone.
7. Check facts. Use current ICAO, IATA, EUROCONTROL and manufacturer sources for figures and terms. Values in this document are teaching defaults. Correct any that you find wrong, and record the source in docs/SOURCES.md.

## 3. The airport to model

Use these defaults. Keep them all in seed files so the airport can be changed without touching engine code.

### 3.1 Size and traffic

- About 10 to 12 million passengers a year, about 250 aircraft movements a day and a peak of about 24 movements an hour.
- A 24-hour flight schedule generated from a seed, with morning and evening peaks. Mix about 75% narrow-body, 20% wide-body and 5% cargo.
- Warm climate with a wet season. Weather can be changed in the app.

### 3.2 Site

| Area | Default |
| --- | --- |
| Runway 09/27 | 3,600 m × 45 m, reference code 4E, with shoulders, runway strip and a 240 m runway end safety area at each end |
| Approaches | Runway 09: ILS category II. Runway 27: ILS category I. PAPI on both. Approach lights 900 m long. |
| Taxiways | Full-length parallel taxiway A at 180 m from the runway centreline, second parallel B next to the apron, rapid exits, entry points at both ends, 23 m wide |
| Stands | 24 passenger stands: 14 contact stands with boarding bridges and 10 remote stands. At least 5 can take wide-body aircraft. Plus 3 cargo stands. |
| Terminal | About 100,000 m²: central processor and two piers. B1 baggage hall and plant, L0 arrivals, L1 departures, L2 lounges and offices, roof plant. |
| Control tower | With approach and ground control rooms and an equipment room below |
| Airport Operations Control Centre (AOCC) | In the terminal, the student's home base |
| Fire stations | Main station near the middle of the runway and one satellite station if response time needs it |
| Fuel farm | Three Jet A-1 tanks of about 3,000 m³, hydrant ring to the contact stands, refuelling trucks for remote stands |
| Energy centre | Grid intake, transformers, switchgear, generators, chillers and cooling towers |
| Other | Cargo terminal with cold store, maintenance hangar, ground equipment parking, waste and water plants, stormwater pond with oil separator, solar field, car park, kerbside and access road |

### 3.3 Aircraft

Model at least five generic types: regional turboprop, narrow-body, long narrow-body, medium wide-body and large wide-body, plus a freighter version. Each has dimensions, wake category, approach speed, taxi speed, seats, fuel burn, door positions, fuel and service connection points and turnaround time. Give them realistic shapes without copying a protected brand design.

## 4. Technology and architecture

- React, Vite, TypeScript in strict mode, Tailwind CSS, Zustand, React Router, Three.js with React Three Fiber and drei, Vitest and Playwright. Use the current stable versions that work together.
- Use the WebGL renderer as the default, because students use many different computers. WebGPU may be an optional improvement later.
- Frontend only. Put the engine behind a TwinSource interface with subscribe() and command(), so that a real server can replace the simulated source later.

```text
3D scene, pages, lessons        read snapshots, send commands
        │
Twin store                      selected object, role, theme, camera, latest snapshots
        │  subscribe() · command()
TwinSource                      SimulatedSource now, RemoteSource later
        │
Engine in a Web Worker          seeded, deterministic, fixed time steps
   ├─ Scheduler                 flight schedule, clock, events
   ├─ Movement models           aircraft, vehicles, passengers, bags
   ├─ System models             one module per system in section 6
   ├─ Control bank              setpoints, auto/manual outputs, control loops, schedules
   ├─ Fault injector            faults with target, start time and severity
   ├─ Telemetry and alarms      points, trends, alarms with priorities, event log with causes
   └─ Recorder                  snapshots and commands for rewind and replay
        │
Seed files                      site, topology, assets, schedule, scenarios, parameters
```

### 4.1 Engine rules

- The same seed, scenario and commands must always give the same event log. Test this.
- Use several rates: movement and electrical logic at 1 s steps or shorter, slow physics such as temperature at 5 s or longer. Results must not depend on the playback speed.
- Speeds are ×1, ×2, ×5, ×10, ×20, ×50 and ×100, with pause and single step. Speed buttons are available on every page.
- Describe every moving object by path, start time and speed profile. The 3D scene calculates its position on every frame from that, so motion is smooth between engine updates and at every speed.
- Store every event with its cause: the event or command that led to it. The "Why?" button in section 10 depends on this.
- Every asset has one stable ID used in the 3D scene, diagrams, alarms, reports and lessons.
- Store time in UTC. Show local airport time and UTC side by side, because aviation uses UTC.
- Run about five simulated minutes before the first display, so that charts already have history.
- Keep the student's session small enough for browser storage. Save progress locally, and offer export and import.

### 4.2 Balances that must always hold

Write tests that run a full simulated day and prove these:

- Passengers who enter = passengers who board + leave + are still inside. The same balance holds for bags and for fuel.
- Two aircraft never occupy the runway against the rules, the same stand or the same taxiway segment.
- Wake separation is respected between arrivals and between departures.
- Total electrical supply equals total load plus losses. Unsupplied equipment uses no power and does nothing.
- Heat, water and air flows balance within a small tolerance.
- No aircraft, vehicle or passenger jumps from one place to another.

## 5. The 3D airport

This is the most important screen. It must feel like a real place and also be a clear teaching tool.

### 5.1 Realism

- Build at true scale in metres. Keep the depth buffer precise over several kilometres, and avoid flickering between runway markings and pavement.
- Use physically based materials, sun position from the simulated time, soft shadows, sky, haze and warm interior light at night.
- Include correct runway numbers, threshold and touchdown markings, taxiway lines, holding positions, stand lines and signs.
- Show working airfield lights with correct colours: white runway edge, green threshold, red runway end, blue taxiway edge, green taxiway centreline, red stop bars, red and white PAPI, and approach lights. The brightness follows the lighting regulator model.
- Weather: clear, haze, rain with wet reflections, fog that really limits visibility, wind that moves windsocks, and thunderstorm. Weather changes operations too, not only the picture.
- Aircraft details: landing gear, flaps, spoilers, thrust reversers, steering nose wheel, turning fans, navigation, strobe, beacon and landing lights, tyre smoke on touchdown, and natural pitch on landing and take-off.
- Vehicles steer along roads, brake, queue and give way to aircraft. Boarding bridges extend and dock. Doors and cargo holds open. Bags ride real belts. People walk, queue and sit.
- Optional sound, off by default: engines, terminal announcements, alarms and radio-style tones.
- Build models in code, or use models with a licence that allows this use. Record each source and licence in docs/ASSETS.md. Compress models and textures. If a model is missing, use a clean simple shape and list it as open work.

### 5.2 Camera and views

| View | Purpose |
| --- | --- |
| Overview | Orbit, pan and zoom over the whole site |
| Follow | Lock onto any aircraft, vehicle, passenger or bag for its full journey |
| Tower | Look out from the control tower, with binocular zoom |
| Approach | Fly the final approach path and see PAPI and approach lights as a pilot does |
| Walk | Move at eye level through the terminal, apron, baggage hall and plant rooms |
| Inside | Remove roofs and choose a level: B1, L0, L1, L2 or roof |
| X-ray | Make buildings transparent and show one system or several together |
| Underground | Show fuel hydrant pipes, cable ducts, water, drainage and tunnels below the apron |

Add saved viewpoints, a search box that flies to any asset, flight or room, a mini-map, and a link that opens a chosen view and asset.

### 5.3 Operating in 3D

- Clicking an object opens a panel with its name, purpose, state, live values, small trends, alarms, what feeds it, what depends on it, and its allowed controls.
- Show control results in place: a valve turns, a breaker opens, a light circuit dims, a stand changes status.
- The student can highlight the upstream and downstream path of any asset, for example from a gate counter back to its board, transformer and grid feeder.
- Layers can be switched on and off: status, power, temperature, passenger density, queue time, noise, aircraft trails, restricted zones and labels.
- Flow animation on pipes, ducts, cables and belts follows real flow and direction. Stopped, faulty and generator-fed runs have different colours and patterns.
- Every 3D selection has an equal list or table view, so that keyboard users and weak devices are not excluded.

### 5.4 Performance

- Target 60 frames per second on a normal laptop with a graphics card and 30 on a mid-range phone. If you cannot test on such hardware, say so.
- Use instancing for lights, people, trees, vehicles, bags and seats. Use levels of detail and hide what the camera cannot see. Stay below about 300 draw calls in normal views.
- Lower resolution, shadows and crowd size automatically when frames are slow. Offer Low, Medium and High quality.
- Never let an engine update or a page redraw freeze motion. Do not update React state on every frame. Load the 3D code only when it is needed.
- Free geometry, textures and listeners when leaving the scene. Stop drawing when the tab is hidden.

## 6. The systems

For every system deliver all of the following:

- A model in the engine with real states, limits and time behaviour
- A page with an animated diagram, live values, trends, points list and alarms
- The same equipment in 3D, driven by the same state
- Controls the student may operate in auto or manual, or a clear explanation of why this role can only monitor
- "Follow the reading": click a value to trace it from the field device to the controller, network and screen
- Faults, a lesson, quiz questions and help text for each alarm

### 6.1 Runway, taxiways and air traffic

- States for each flight: scheduled, inbound, final approach, landed, taxi in, on stand, boarding, ready, pushback, taxi out, line up, departed. Also go-around, holding, diversion and cancelled.
- Arrival and departure sequencing on one shared runway, wake separation, runway occupancy time, runway choice from wind, crosswind and tailwind limits, and low visibility operations.
- Taxi routing on a graph with segment reservation, holding points, stop bars, give-way rules and pushback conflicts.
- Student actions as ground controller: assign a route, hold, give way, approve pushback, change the runway in use, and close a taxiway or runway for inspection.
- Safety alerts: runway incursion, wrong turn, blocked taxiway, debris on the runway and bird activity.
- Default ICAO radar wake minima, in nautical miles: heavy behind super 5, medium behind super 7, light behind super 8, heavy behind heavy 4, medium behind heavy 5, light behind heavy 6, light behind medium 5. Use normal radar separation in other cases.

### 6.2 Airfield ground lighting

- Series circuits fed by constant current regulators with isolating transformers. Five brightness steps of 2.8, 3.4, 4.1, 5.2 and 6.6 A. Show the brightness changing in 3D.
- Interleaved circuits, so that one failed circuit leaves every second light on. Circuit insulation, lamp failure count, stop bar control and automatic step choice from visibility and daylight.
- Backup power: approach lights near the threshold, runway lights and other critical circuits for category II must recover in about 1 second, and category I lights in about 15 seconds. Explain why this needs a UPS or a generator that already runs.
- Teach the difference between a series airfield circuit and a normal parallel lighting circuit.

### 6.3 Navigation, surveillance and weather

- ILS localizer and glide path, DME, PAPI at 3°, surface radar, transponder tracking, runway visual range sensors, wind sensors, cloud height, pressure and temperature.
- Monitoring units that switch to the standby transmitter or shut down when the signal is wrong.
- The available landing category comes from the ILS, lights, power and weather together. A failure can lower it, and arrivals then hold or divert.
- A display that lets students see the localizer and glide path beams in 3D and compare the aircraft position with the instrument.

### 6.4 Stands and aircraft turnaround

- Turnaround tasks with dependencies and a critical path: chocks, ground power, bridge or stairs, passengers off, unloading, cleaning, catering, water and toilet service, fuelling, loading, boarding, doors closed, pushback.
- Every task needs real resources: staff, vehicles and equipment that drive to the stand. Shortage creates delay.
- Boarding bridges, visual docking guidance, 400 Hz ground power, pre-conditioned air and stand entry safety. If stand power or cooling fails, the aircraft runs its auxiliary power unit and burns more fuel.
- Stand allocation with aircraft size, gate type, towing and conflict detection. The student can change the plan and see the effect.
- Airport collaborative decision making (A-CDM) with its 16 milestones, including target off-block time, target start-up approval time and actual times. Show planned, estimated and actual on one line.

### 6.5 Passenger journey

- Departures: kerb, check-in, self-service, bag drop, security, passport control, shops and lounges, gate, boarding. Arrivals: bridge or bus, passport control, baggage reclaim, customs, exit. Also transfers and passengers who need assistance.
- Track people as simple agents or groups with show-up profile, walking speed, service time and patience. When one person in 3D can represent one passenger in the model, do that.
- Live queues, waiting time, density, missed connections and late passengers for each point.
- Student controls: open or close counters and lanes, move staff, open automatic gates, change signs, change a gate and make announcements.
- Teach why waiting time rises sharply when a service point is close to full use.

### 6.6 Baggage handling

- Bag drop, collector belts, tag reading, screening, sorting, early bag store, manual coding, make-up positions, transfer input and arrival carousels. Track every bag by ID from start to aircraft.
- Screening as a flow with automatic screening first, operator review second and manual inspection for the remaining bags. Bags in question can take a separate path without stopping the line.
- Motors, photo sensors, jam detection, emergency stops, zone restarts, sorter speed and redundant lines.
- Passenger and bag matching before departure. A bag whose passenger did not board must be found and removed.
- Student controls: start and stop zones, clear a jam in the correct safe order, divert to another line and change the make-up position.

### 6.7 Fuel

- Truck receipt, tank settling, filters, water check, tank levels, duty and standby pumps, hydrant ring pressure control, valve chambers, pits, dispensers and refuelling trucks.
- Fuel demand per flight from distance and aircraft type. Fuel is measured in litres and kilograms with density by temperature.
- Emergency stop buttons, leak detection by pressure and by balance, isolation valves, cathodic protection reading and tank overfill protection.
- When the hydrant is not available, trucks take over with less capacity. Departures become late when trucks are short.

### 6.8 Electrical power

- Two grid feeders, main transformers, 11 kV ring, substations for terminal, airfield, tower, fuel and cargo, low-voltage boards, breakers, bus couplers with interlocks, generators, transfer switches, UPS units, solar and meters.
- Load classes: no-break, short-break, essential and normal, with load shedding and staged return after a failure.
- Animated single-line diagram with a full-screen view, power flow, load, voltage, frequency, fault trips and protection explanation.
- Generator sequence: start delay, running up, stable voltage and frequency, synchronising, load steps, return to grid and cooldown.
- Ring network exercise: find the faulty cable section, isolate it and restore supply from the other side.

### 6.9 HVAC and building management

- Chillers with staging, chilled and condenser water pumps, cooling towers, air handling units, terminal zones, fresh air by CO₂, and smoke mode. Load follows people, sun, weather, lights and equipment.
- Setpoints, auto/manual, schedules, PI loop tuning, sensors, valves and dampers. Large halls react slowly, and control rooms and server rooms have their own cooling.
- Use a named controller for each plant with real point types (AI, AO, DI, DO, AV).

### 6.10 Water, drainage and waste

- Water intake, tanks, booster pumps, hot water, fire water reserve, sewage pumping, treatment, irrigation reuse and aircraft waste service.
- Rainwater from the runway and aprons, drains, pumps, pond and oil separator. Heavy rain can flood a low area and close a taxiway. A fuel spill must be stopped before it leaves the site.
- Solid waste collection from aircraft and terminal.

### 6.11 Fire safety and rescue

- Terminal: detectors, fire zones, sprinklers, fire pumps, smoke extraction, dampers, doors, escalator stop, announcements, exit lighting and a live cause and effect table with proof of each action.
- Airfield: rescue and fire fighting category 9, vehicle positions, water and foam levels, crew readiness, alarm, route and response time. Use a target of no more than 3 minutes to any point of the runway, with a better goal of 2 minutes. If the category falls because vehicles are out, large aircraft operations are limited.
- Every alarm in the app is clearly labelled as simulated.

### 6.12 Security and access

- Landside, airside and restricted zones, badge doors, staff checks, perimeter fence sensors, vehicle gates, cameras with drawn pictures, and a security control room.
- Screening lanes as a flow system: staff, trays, equipment health and queue.
- Events: forced door, fence alarm, unattended item, camera loss and a zone that must be cleared and screened again.

### 6.13 Lifts, escalators and moving walks

- Group control, doors, landing calls, fire recall, passenger load, escalator direction and speed, and safety stops.
- When one stops, passengers take another route, and walking time and crowding change.

### 6.14 Airport IT and communications

- Airport operational database, flight information screens, check-in system, baggage messages, announcements, radio, telephone, time server, Wi-Fi, data network with redundant switches, server room and UPS.
- Show how one flight update travels through every screen and system. If a link fails, data becomes stale, screens show the last value and staff must use the manual process.

### 6.15 Lighting and energy

- Terminal and apron lighting with daylight, people and clock control. Emergency lighting.
- Live energy by system, cost and CO₂, solar output, vehicle charging, stand power compared with auxiliary power units, and comparison with a normal day.

### 6.16 Cargo, maintenance and landside

- Cargo: truck dock, acceptance, screening, build-up, cold store, transfer to the aircraft and cut-off times.
- Maintenance: asset register, condition, running hours, planned work, work orders, spare parts and technicians. Repairs take time, tools and the correct isolation.
- Landside: access road, traffic, drop-off, parking, taxis, buses and passenger arrival patterns.

## 7. Links between systems

These chains must appear by themselves from the models. Write an automatic test for each.

| Start | What must follow |
| --- | --- |
| Grid failure | UPS holds no-break loads, generators start, belts and escalators stop and return in steps, stand power is lost, aircraft use auxiliary power units, queues grow, departures become late |
| Lighting regulator fails in fog | Landing category falls, arrivals hold or divert, stands empty, later departures miss their aircraft |
| Baggage sorter jam | Belts fill, bag drop slows, check-in queues grow, bags miss flights or aircraft wait, stands stay occupied, arrivals wait on the taxiway |
| Fuel emergency stop | Hydrant pressure falls, fuelling stops, trucks are sent, turnaround times grow |
| Chillers trip on a hot day | Hall temperature and CO₂ rise, server room cooling changes over, passenger comfort falls, equipment alarms start |
| Heavy rain | Drains and pumps load up, braking is poorer, runway occupancy and separation grow, capacity falls |
| Fire alarm in a pier | Air handling changes to smoke mode, doors release, lifts recall, escalators stop, stands close, flights move to other gates |
| Airport database link fails | Screens become stale, passengers go to old gates, boarding is late |
| Rescue vehicle out of service | Fire category falls, large aircraft arrivals are limited |
| Security lane closes at peak time | Queue spreads into the hall, passengers miss boarding, bags must be removed |

A delay in the morning must be able to affect the evening through late aircraft, crews and stands.

## 8. Pages and navigation

Group the side menu as follows:

- Operate: Overview (AOCC), 3D airport, Flights, Alarms and events, Trends
- Airside: Runway and traffic, Airfield lighting, Navigation and weather, Stands and turnaround, Fuel, Rescue and fire
- Terminal: Passengers, Baggage, Security and access, Lifts and escalators, Cargo and landside
- Building systems: Electrical, HVAC, Water and drainage, Fire safety, IT and communications, Lighting and energy
- Learn: Learning Center, Simulation Center
- Records: Assets and maintenance, Reports, Administration

### 8.1 Overview

Design it like a real operations control centre. It has:

- A status strip with airport state, runway in use, landing category, weather, fire category, alarms by priority and power source
- A live site map or 3D picture with moving aircraft and system status
- The next arrivals and departures, on-time performance and a delay reason chart
- Queue times, bags at risk, stand occupancy on a timeline and one tile with a trend for each system
- Alarms that can be acknowledged in place

All status figures on every page must come from the same calculation. The header must never disagree with the Overview.

### 8.2 Visual design

- Calm, neutral control room colours. Use amber and red only for warnings and critical states. Do not use colour alone; add an icon, a shape or text.
- Light and dark theme, clear type, consistent icons and correct engineering symbols.
- Every diagram has zoom, pan and a Full view button, with Esc to leave.
- Every titled section can collapse. Each page has Collapse all and Expand all. The side menu can shrink to icons. Remember these choices.
- Respect the "reduce motion" setting. Meet WCAG 2.2 AA for contrast, focus and keyboard use.

### 8.3 Phone and tablet

Design for the phone from phase 1, not at the end:

- A bottom bar with icons for all pages that scrolls sideways without a visible scrollbar. More stays fixed on the right and opens the side menu. A menu icon is also in the top bar.
- Controls come directly after the diagram they operate. Diagrams open in a full view with drag and pinch.
- No sideways page scroll, no empty space below the footer, and alarm messages never cover controls.
- Touch controls for the 3D scene, with lower quality by default.
- The site installs as a standalone app with a manifest, icons and a service worker. New versions must appear after a refresh.

## 9. Simulation Center

- One control bar that stays on screen: Start, Pause, Next stage, End run, Reset and speed. Automatic mode is the default. Guided mode stops at each stage.
- Choose a scenario, time of day, traffic level, weather and extra faults with start time and severity.
- Show stages, key figures, affected systems, event timeline, 3D view and results side by side.
- Compare with normal: run the same seed without the fault and show the difference in delay, missed flights, late bags, energy, cost and safety events.
- Rewind and replay: go back to an earlier moment, watch it again in 3D and continue from there with a different decision.
- A debrief after each run: what happened, why, what the student did, reaction times and what a better response could be.

Include at least 40 scenarios. Cover every system, every chain in section 7, and these larger events: morning fog, thunderstorm with ground stop, runway closed by a disabled aircraft, aircraft emergency landing, fuel spill at a stand, total grid failure with one generator out, terminal evacuation, bird strike and runway inspection, peak day with staff shortage, and network failure.

## 10. Learning

Make learning stronger than in a normal simulator:

- **Four ways to learn:** Explore freely, Guided lesson, Find the fault and Shift challenge.
- **Three explanation levels:** Beginner, Technician and Engineer. The level changes texts, visible points and formulas for the same live system.
- **Lessons:** at least 18, with one for each system in section 6 and two about the whole airport. Each has a goal, 6 to 10 steps, a task in the live twin, a check that the student really did it, and a summary. The 3D camera flies to the right place and marks the object.
- **Predict, then see:** before an important step the student predicts what will happen. The app then runs it and compares the prediction with the result.
- **"Why?" button:** on any alarm, delay or strange value, show the chain of causes from the event log in simple words, with links to each asset. During exercises it stays locked until the student answers.
- **Journeys:** follow one passenger, one bag, one aircraft, one litre of fuel and one kilowatt-hour through the airport in 3D, with an explanation at each stop.
- **Find the fault:** at least 24 exercises in three levels. A realistic call comes in and one hidden fault is running. The student investigates and answers where it is, what it is and what to do first. From level 2 the faulty machine raises no alarm of its own. Hints cost marks.
- **Safe repair:** for selected faults the student must choose the right order: make safe, isolate, prove, repair, test and return to service.
- **Shift challenge:** the student takes a role for 15 to 30 minutes: AOCC duty manager, ground controller, baggage operator, building engineer, stand planner or fire watch officer. Events arrive and the student sets priorities. Score safety first, then delay, passenger care, energy and communication.
- **Quizzes:** at least 6 questions for each system with explanations, mixed with questions the student got wrong before.
- **Glossary:** airport and engineering terms with simple definitions, a picture or 3D link, and pop-up help in the text. Explain every abbreviation at first use.
- **Progress:** skill map by system, completed work, weak topics and suggested next lesson.
- **Instructor view:** hide a fault on this computer, create an exercise code, choose the seed, open student result files, compare the class and export CSV. Also a presentation mode with large text for a projector.
- **Results:** one JSON file for each student and a printable summary. Say clearly that marks stored in a browser are for learning and not secure enough for a graded exam.

Write short sentences in clear, simple English. Keep all text in language files so that another language can be added.

## 11. Alarms, roles and records

- Alarm priorities, acknowledge, comment, filter, shelving with a time limit, and grouping so that one cause does not create a flood of alarms. Every alarm code explains what it means, what to check first and which system is affected.
- Demo roles: administrator, duty manager, engineer, ground controller, terminal manager, student and viewer. Check permissions in the command layer. State that roles in a frontend-only site are not real security.
- Reports with date range, CSV and print: punctuality and delay reasons, runway use, stand use, turnaround, passenger waiting, baggage performance, energy, fuel, alarms, maintenance, safety events and exercise results. Say when a report uses synthetic history.
- An event log that records every command, change and alarm.

## 12. Teaching defaults for the models

Start with these and tune them until the airport behaves in a believable way.

| Item | Default |
| --- | --- |
| Final approach speed | 120 to 145 knots by type |
| Taxi speed | Up to 20 knots straight, about 10 knots in turns |
| Runway occupancy | 50 to 70 s for landing |
| Turnaround | 45 to 60 min narrow-body, 90 to 120 min wide-body |
| Pushback and engine start | 3 to 6 min |
| Walking speed | About 1.2 m/s |
| Security lane | About 150 to 180 passengers an hour |
| Bag drop, passport control | About 60 to 90 s each |
| Bags | About 0.8 checked bags for each departing passenger |
| Ground power | 115/200 V, 400 Hz, 90 kVA for narrow-body and 180 kVA for wide-body |
| Category I approach | Decision height 200 ft, runway visual range 550 m |
| Category II approach | Decision height 100 ft, runway visual range 300 m |
| Chilled water | About 7 °C supply and 12 °C return, five chillers of 3.5 MW with one as reserve |
| Generators | Three of 2.5 MVA, sized so that two carry the essential load |
| Hall temperature | About 24 °C |

Use simple physics with correct direction and size, not exact design calculations. Where time is compressed for a lesson, say so on screen.

## 13. Quality and testing

- **Engine:** unit tests for every model, the balances in 4.2, the chains in section 7 and repeatable results from the same seed.
- **Content:** a test proves that every lesson can be completed, every exercise can be solved from visible evidence, and every fault, alarm, asset and link refers to something that exists.
- **Browser:** Playwright opens every page at 390, 768 and 1440 px and checks for errors, sideways scroll and empty space below the page. It also completes one full flight, one scenario and one lesson.
- **3D:** check load time, draw calls and memory after opening and leaving the scene ten times.
- **Code:** type check, lint, tests and production build must pass before every push. Do not use two file names that differ only in capital letters, because Windows and macOS treat them as the same file.
- **Netlify:** include netlify.toml with the build command, publish folder and a redirect so that direct page links work.

## 14. Build phases

Each phase ends with working, tested software pushed to development.

| Phase | Build | Finished when |
| --- | --- | --- |
| 1. Foundation | App shell, phone layout, engine in a worker, clock and speeds, seed files, alarms, control bank, recorder, language files | A simulated clock runs smoothly at ×100, and the same seed gives the same log |
| 2. The airport in 3D | Site, terminal, tower, lighting, weather, cameras, search, selection panel, quality levels | A student can fly, walk and look inside every level, by day, night and in fog |
| 3. One complete flight | Runway, taxi routing, stands, turnaround and one aircraft type, then the full schedule and all types | One flight can be followed from approach to departure, and a full day runs with no conflicts |
| 4. Passengers and baggage | Passenger flow, queues, security lanes, bag tracking, matching, FIDS and gates | All passenger and bag balances hold for a full day |
| 5. Power and airfield | Electrical, airfield lighting, navigation, weather effects, landing category | A grid failure in fog produces the right chain in 3D and on every page |
| 6. Fuel, fire and rescue | Fuel, terminal fire safety, rescue vehicles, spill and drainage response | Emergency stop and rescue scenarios run from start to finish |
| 7. Building services | HVAC, water, lifts and escalators, IT, lighting, energy, security | Every system in section 6 has its diagram, controls, faults and 3D equipment |
| 8. Operations center | Overview, Flights, cargo and landside, assets, reports, administration | An instructor can run a normal day from the Overview alone |
| 9. Simulation Center | All scenarios, comparison, rewind, replay and debrief | Every scenario ends with a correct result page |
| 10. Learning | Lessons, exercises, quizzes, Why button, journeys, shift challenges, glossary, instructor view | A new student can learn a system without help from another person |
| 11. Final quality | Realism, speed, phone, accessibility, full test run, README and user guide | All checks in section 13 pass and known limits are written down |

Write each system's first lesson together with the system, not only in phase 10. This shows early whether the model is good enough to teach with.

If time or space becomes short, reduce the number of aircraft types, scenarios or decorations. Do not reduce the shared simulation, the system links, the tests or the honesty of the labels.

## 15. Start now

Reply with the plan described in section 2, step 1:

- Site layout sketch with dimensions
- Engine modules, update rates and main data types
- Sketches of the Overview, the 3D airport, one system page and one lesson
- The three hardest parts and how you will solve them
- Anything in this document that is wrong, missing or too large, with your suggestion

After I approve, start phase 1.
