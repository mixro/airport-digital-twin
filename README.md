# Meridian International Airport (MR0): digital twin for teaching

A web app that simulates a complete, fictional international airport. Students watch it, operate it, break it, find what is wrong and repair it.

**All data is simulated.** The app never connects to real equipment. It does not replace certified training for controllers, pilots, engineers or fire crews. Every alarm in the app is a simulated alarm.

## What is inside

- One airport with one shared simulation: aircraft, passengers, bags, power, light, fuel, water, cooling, fire safety, IT, security and energy all depend on each other.
- A true-scale 3D airport that you can fly over, walk through and look inside.
- 21 lessons, five journeys, 28 hidden-fault exercises, eight safe repairs, six shift challenges, 120 quiz questions and a glossary.
- 49 scenarios with a comparison: no fault, no answer, your work and a good plan.
- Tools for instructors: exercise codes, a class table and a presentation mode.

Read the [user guide](docs/USER_GUIDE.md) to learn how to use the app.

## Start it on your computer

You need Node.js 22.22 or newer.

```bash
npm install
npm run dev
```

Open the address that appears in the terminal.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app for development |
| `npm run build` | Type check and production build in `dist` |
| `npm run preview` | Serves `dist` on port 4173 |
| `npm run check` | Type check, lint, unit tests and build. Use it before every push |
| `npm test` | Unit tests. A full run simulates many airport days and takes about 15 minutes |
| `npm run e2e` | Browser tests. Run `npm run build` first. The first time, also run `npx playwright install chromium` |

## Put it on Netlify

1. Choose **Add new site** and **Import an existing project** in Netlify, and select this repository.
2. Choose the branch that you want to publish.
3. Netlify reads `netlify.toml`: build command, publish folder and redirects are already set.

There is no server, no database and no secret key. All work of a user stays in the browser of that user.

## How it is built

React, TypeScript, Three.js and Vite. The simulation runs in a web worker, so the page stays fast.

| Folder | Content |
| --- | --- |
| `src/seed` | The airport as data: site, equipment, airlines, schedule |
| `src/engine` | The simulation. One step is one second. The same seed and commands always give the same day |
| `src/twin` | The connection between the page and the simulation, and the settings of the user |
| `src/scene` | The 3D airport |
| `src/learn` | Lessons, exercises, scenarios, shifts and scores |
| `src/app` | Pages and controls |
| `src/i18n` | All texts. To add a language, copy the folder `en`, translate it and register it |
| `tests`, `e2e` | Unit tests and browser tests |

Add these to the address of a page to choose how a session starts: `?fresh&seed=2027&hour=9&weather=fog`.

## More documents

- [User guide](docs/USER_GUIDE.md) for students and instructors
- [Progress](docs/PROGRESS.md): decisions, changes and known limits
- [Sources](docs/SOURCES.md) of the numbers
- [Models, pictures and sounds](docs/ASSETS.md) and their licences
- [Specification](docs/SPEC.md)

## Main limits

- The models are simple. They show the correct direction and a believable size, not a design calculation.
- Roles are for practice. A site without a server cannot protect anything, so do not use the exercises for an exam.
- Frame rate on a real graphics card and use on a real phone were not tested during the build.

The full list is in [docs/PROGRESS.md](docs/PROGRESS.md#open-work-and-known-limits).
