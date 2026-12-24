# Workout

Personal workout tracker for Group Power, gym sessions, and home lifting. Plan loads before you train, leave the phone unused during the session, then rate each exercise afterward.

Live app: https://micahbeech.github.io/workout-tracker/

## Use on iPhone

1. Open the live app in Safari.
2. Tap Share, then **Add to Home Screen**.
3. Use that icon so history stays in one place.

Data stays on the phone. There is no account and no server. Export a JSON backup from **More** before switching phones or clearing website data.

If a new version does not show up, open **More** and tap **Force update**.

## What it tracks

- **Workouts** are reusable templates: exercises, sets, reps, and equipment.
- **Sessions** are one day of a workout, with recommended loads, any edits, and feedback.
- Equipment options: Group Power plates, gym plates, home bar, and home dumbbells.

The app ships with Group Power. Add other workouts as needed.

Home plates are 8 × 1.25 kg and 4 × 2.5 kg. The home bar is treated as having no weight. Each dumbbell handle is treated as 2 kg until the real handle weight is confirmed.

## Develop

```bash
npm install
npm run dev
```

```bash
npm run build
npm run preview
```

Pushes to `main` deploy to GitHub Pages.

Product notes: [REQUIREMENTS.md](REQUIREMENTS.md). Technical notes: [TECHNICAL_REQUIREMENTS.md](TECHNICAL_REQUIREMENTS.md).
