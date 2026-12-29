# Workout

A minimal workout logger. One exercise a day, check off sets, rest 60 seconds.

## What it does

- Rotate through your own routine, one exercise a day
- One set row to start; checking it adds the next
- Fixed 60-second rest with an end sound while the app is open, and overtime shown
- Rest time recorded for each set
- Calendar of the days you worked out; skipped days aren't recorded
- Works offline after first load
- Installable as a PWA on mobile and desktop

## What it doesn't

- No accounts
- No server or cloud sync
- No social features
- No analytics or tracking
- No ads

## Install

**iOS (Safari):** Open the app URL → tap the Share button → "Add to Home Screen"

**Android (Chrome):** Open the app URL → tap the three-dot menu → "Add to Home Screen" or "Install app"

**Desktop (Chrome/Edge):** Open the app URL → click the install icon in the address bar

## Development

No build step. Serve the folder with any static server:

```bash
npx serve .
node check.mjs   # logic checks
```

Pushing to `main` deploys to GitHub Pages.

## Data

All data stays in your browser (`localStorage`, key `workout.v1`). No data leaves your device.

Upgrading from v1–v2: your routine and workout days are imported once from the old IndexedDB database (`WorkoutTrackerDB`), including each day's heaviest set. The old database is left in place.

## Versions

- **v3** — Sets and rest only, fixed 60s rest with overtime, rest per set, no build step
- **v2** — Custom routine setup, Sunday-first calendar, day stats
- **v1** — Sets, reps and weight, calendar, rest timer, PWA

## License

MIT