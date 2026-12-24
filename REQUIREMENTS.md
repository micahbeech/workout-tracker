# Workout Tracker Requirements

Status: requirements only. Do not build until these are confirmed.

This document captures the product decisions from the planning conversation. Technical choices live in `TECHNICAL_REQUIREMENTS.md`.

## Purpose

Track barbell and gym training over time, recommend loads for the next session, and make it easy to reuse workout structures.

The app should help with these training contexts:

1. **Group Power** at a group fitness class, using studio plates labeled XS / S / M / L / XL.
2. **Regular gym sessions**, such as heavier, lower-rep lifting, using standard gym plates.
3. **Home training**, using a limited plate set on either a single bar or as dumbbells.

The phone should stay out of the way during the session. Planning happens before. Feedback happens after.

## Core concepts

### Exercise

A reusable movement in a library.

- Has a **type**, such as squat, chest press, biceps curl, deadlift.
- Can be added to a workout by tapping an existing exercise, or created if it does not exist yet.
- The same exercise type can appear in more than one workout.

An exercise is the thing being trained. It is not itself a logged session.

### Workout

A reusable template that spans many sessions.

A workout stores:

- A name, such as `Group Power` or `Heavy gym`.
- An ordered list of exercises.
- The prescribed **reps** (or rep scheme) for each exercise.
- The equipment / plate set that workout uses.
- Whether the workout has a monthly exercise-mix reset. Group Power does.

A workout saves **exercise types and reps**. It does **not** freeze the weights. Weights are recommended when a session is created.

Building a new workout should be easy:

1. Name the workout.
2. Tap existing exercises to add them, or create a new exercise.
3. Set the reps for each exercise.
4. Save the workout for reuse.

### Session

One day of a saved workout.

When a session is created, the app recommends weights for each exercise from:

- The exercise type
- The prescribed reps
- Prior history for that exercise
- Recent feedback
- Available plates for that workout’s equipment
- For Group Power, whether this is a new monthly mix

A session stores:

- The recommended plan
- Any adjustments made before starting
- What was actually used, if it changed
- Feedback after the session

History lives on sessions. Recommendations for the next session are derived from that history.

## Session flow

1. Pick a saved workout.
2. Create a session. The app fills in recommended weights.
3. Adjust any weight if needed.
4. Do the session without using the phone between exercises or tracks.
5. Afterward, record what was actually used if it changed, and give feedback.

Feedback is per exercise / track:

- Too easy
- About right
- Too hard / form broke

## Recommendations

Recommendations should be conservative and explainable.

General rules:

- Recommend a load the available plates can actually make.
- Prefer small steps.
- Hold after a “too hard” rating, or when there is little history.
- Suggest an increase after repeated “about right” or “too easy” sessions at the same load.
- Suggest a decrease after repeated “too hard” sessions, or after a long break.
- Change only a few exercises in one session, rather than jumping everything at once.

Reps matter. The same exercise type at high reps should not be recommended the same load as that type at low reps.

Examples:

- Group Power squat track, high reps: recommend from Group Power squat history and studio plates.
- Gym squat, low reps: recommend from gym squat history and standard gym plates.

Those histories stay separate because the equipment, rep range, and training goal are different.

## Equipment and plates

Group Power plates and regular gym plates are different inventories. The app must not recommend a Group Power plate for a gym session, or a gym-only plate for Group Power.

### Group Power studio plates

Available to add to the bar, per the original class setup:

| Label | Weight |
| --- | --- |
| XS | 1 kg |
| S | 2.5 kg |
| M | 3.75 kg |
| L | 5 kg |
| XL | 10 kg |

Loads in Group Power should be easy to enter and display as plate combinations, such as `L, 3S`, not only as kilograms.

Group Power weights are recorded **per side** of the bar. Total plate load is double that.

Open check: official MOSSA XS plates are often 1.25 kg. Confirm the actual XS plate at the gym before locking the number. Until then, use the 1 kg value given for this class.

### Regular gym plates

Group Power XS / S / M / L / XL plates are **not** available in the regular gym.

Gym sessions must recommend and log loads using **standard gym plate values**. The exact gym inventory is still to be confirmed. A typical kg gym set would be something like 1.25, 2.5, 5, 10, 15, 20, 25 kg, plus the bar weight. Do not assume Group Power plate labels exist there.

Gym logging can use kilograms or pounds, as long as recommendations round to plates the gym actually has.

### Home plates

Home training uses one shared plate set:

- 8 × 1.25 kg plates
- 4 × 2.5 kg plates

Those plates can go on either a single bar or as dumbbells. The app treats those as two equipment options because the load math is different.

- **Home bar:** plates are loaded per side. Each side can use at most 4 × 1.25 kg and 2 × 2.5 kg. The bar has no weight, so total kg is both sides of plates.
- **Home dumbbells:** plates are loaded per end of each dumbbell. Each end can use at most 2 × 1.25 kg and 1 × 2.5 kg, so a pair cannot exceed the owned plates. Loads are shown as kg each.

The home bar has no weight. Dumbbell handle weight was not specified. Until confirmed, each dumbbell handle is 2 kg.

Recommendations must stay within the owned plate counts.

## Group Power specifics

This class is MOSSA Group Power. The weighted tracks, in order, are:

1. Warm-up
2. Legs
3. Chest
4. Back & Legs
5. Triceps
6. Biceps
7. More Legs
8. Shoulders

Core and recovery / stretch are part of the class, but they were not part of the original load tracking.

The gym changes the Group Power session **monthly**. The exercise mix on a given track can change even when the track name stays the same. Official MOSSA releases are quarterly, but this app should follow the gym’s monthly change.

Automated fetching of official exercise lists is **out of scope**. Official program notes are instructor-only, and the first version should not depend on them.

### Monthly reset

At the start of a new month, and when giving feedback:

- The app should know the Group Power exercises are a new mix.
- The first session of the month should not treat last month’s time-at-load as if the same exercises continued.
- A practical default is to hold last month’s loads for the first session, unless the user changes them.
- Feedback from the first session of a new month means “how did this new mix feel?”
- After a few sessions in the same month, time-at-load and ratings can start suggesting plate changes again.
- A hard rating in week 1 of a new mix is not the same signal as a hard rating after several weeks of the same mix.

The month boundary is enough. The app does not need the exact exercise list to apply this nuance.

### Starting Group Power loads

Current loads, one side of the bar:

| Track | Plates | Per side |
| --- | --- | --- |
| Warm-up | L, S | 7.5 kg |
| Legs | L, 3S | 12.5 kg |
| Chest | L, 2S | 10 kg |
| Back & Legs | L, S | 7.5 kg |
| Triceps | L | 5 kg |
| Biceps | L, XS | 6 kg |
| More Legs | L, 2S | 10 kg |
| Shoulders | L, S | 7.5 kg |

These are the seed loads for the first Group Power workout, pending confirmation of XS weight.

## Gym workout specifics

The user also wants to log regular gym training, for example heavier weight and lower reps.

A gym workout is built the same way as any other workout:

- Tap or create exercises
- Set reps
- Save the workout
- Create a session to get recommended weights

Gym recommendations should use gym history and standard gym plates. They should not reuse Group Power plate combinations.

## Out of scope for now

- Pulling MOSSA quarterly exercise lists, program notes, or choreography
- Logging or recommending between tracks during class
- Official Les Mills / MOSSA integrations
- Replacing instructor coaching

## Open questions

These should be confirmed before or during the first build:

1. Is the Group Power XS plate 1 kg or 1.25 kg?
2. What is the empty bar weight for Group Power, and for the regular gym?
3. What standard plates does the regular gym actually have, in kg, lb, or both?
4. For gym sessions, should reps be a single number, a target, or a range such as 3–5?
5. Should Group Power Core be tracked, even if it is usually unweighted?
6. What should the first saved gym workout contain, if anything, or should gym workouts start empty until created in the app?
7. Technical stack is decided in `TECHNICAL_REQUIREMENTS.md`: a local-first Home Screen web app.

## First version shape

When building starts, the first version should include:

- Exercise library with tap-to-add and create-new
- Workout builder that saves exercises and reps
- Session creation that recommends weights
- Separate plate inventories for Group Power and the regular gym
- Pre-session plan with adjustable weights
- Post-session actuals and feedback
- Group Power monthly reset awareness
- History for each exercise / track
- Seed Group Power workout using the current plate loads

Do not build yet.
