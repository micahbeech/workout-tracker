import type { AppData, Exercise, Inventory, Load, Workout } from "./models";
import { SCHEMA_VERSION } from "./models";
import { loadFromPlates } from "./plates";

export const GROUP_POWER_INVENTORY: Inventory = {
  id: "group-power",
  name: "Group Power",
  barKg: 0,
  perSide: true,
  plates: [
    { id: "xs", label: "XS", kg: 1 },
    { id: "s", label: "S", kg: 2.5 },
    { id: "m", label: "M", kg: 3.75 },
    { id: "l", label: "L", kg: 5 },
    { id: "xl", label: "XL", kg: 10 },
  ],
};

export const HOME_BAR_INVENTORY: Inventory = {
  id: "home-bar",
  name: "Home bar",
  barKg: 10,
  perSide: false,
  plates: [
    { id: "home-1-25", label: "1.25", kg: 1.25, maxCount: 4 },
    { id: "home-2-5", label: "2.5", kg: 2.5, maxCount: 2 },
  ],
};

export const HOME_DUMBBELL_INVENTORY: Inventory = {
  id: "home-dumbbells",
  name: "Home dumbbells",
  barKg: 2,
  perSide: false,
  plates: [
    { id: "home-db-1-25", label: "1.25", kg: 1.25, maxCount: 2 },
    { id: "home-db-2-5", label: "2.5", kg: 2.5, maxCount: 1 },
  ],
};

export const GYM_INVENTORY: Inventory = {
  id: "gym",
  name: "Gym",
  barKg: 20,
  perSide: false,
  plates: [
    { id: "gym-1-25", label: "1.25", kg: 1.25 },
    { id: "gym-2-5", label: "2.5", kg: 2.5 },
    { id: "gym-5", label: "5", kg: 5 },
    { id: "gym-10", label: "10", kg: 10 },
    { id: "gym-15", label: "15", kg: 15 },
    { id: "gym-20", label: "20", kg: 20 },
    { id: "gym-25", label: "25", kg: 25 },
  ],
};

export const GROUP_POWER_EXERCISES: Exercise[] = [
  { id: "ex-warmup", name: "Warm-up", type: "warm-up", scope: "group-power" },
  { id: "ex-legs", name: "Legs", type: "squat", scope: "group-power" },
  { id: "ex-chest", name: "Chest", type: "chest press", scope: "group-power" },
  { id: "ex-back-legs", name: "Back & Legs", type: "deadlift", scope: "group-power" },
  { id: "ex-triceps", name: "Triceps", type: "triceps", scope: "group-power" },
  { id: "ex-biceps", name: "Biceps", type: "biceps curl", scope: "group-power" },
  { id: "ex-more-legs", name: "More Legs", type: "lunge", scope: "group-power" },
  { id: "ex-shoulders", name: "Shoulders", type: "shoulder press", scope: "group-power" },
];

export const GYM_EXERCISES: Exercise[] = [
  { id: "ex-gym-squat", name: "Back squat", type: "squat", scope: "library" },
  { id: "ex-gym-bench", name: "Bench press", type: "chest press", scope: "library" },
  { id: "ex-gym-deadlift", name: "Deadlift", type: "deadlift", scope: "library" },
  { id: "ex-gym-ohp", name: "Overhead press", type: "shoulder press", scope: "library" },
  { id: "ex-gym-row", name: "Barbell row", type: "row", scope: "library" },
  { id: "ex-gym-curl", name: "Bicep curl", type: "biceps curl", scope: "library" },
];

export const GROUP_POWER_EXERCISE_IDS = new Set(GROUP_POWER_EXERCISES.map((exercise) => exercise.id));

function gpLoad(plates: Record<string, number>): Load {
  return loadFromPlates(GROUP_POWER_INVENTORY, plates);
}

export const GROUP_POWER_WORKOUT: Workout = {
  id: "workout-group-power",
  name: "Group Power",
  equipmentId: "group-power",
  monthlyReset: true,
  exercises: [
    { exerciseId: "ex-warmup", reps: "80", sets: 1 },
    { exerciseId: "ex-legs", reps: "80", sets: 1 },
    { exerciseId: "ex-chest", reps: "80", sets: 1 },
    { exerciseId: "ex-back-legs", reps: "80", sets: 1 },
    { exerciseId: "ex-triceps", reps: "80", sets: 1 },
    { exerciseId: "ex-biceps", reps: "80", sets: 1 },
    { exerciseId: "ex-more-legs", reps: "80", sets: 1 },
    { exerciseId: "ex-shoulders", reps: "80", sets: 1 },
  ],
};

export function createSeedData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    exercises: [...GROUP_POWER_EXERCISES, ...GYM_EXERCISES],
    workouts: [GROUP_POWER_WORKOUT],
    sessions: [],
    inventories: [GROUP_POWER_INVENTORY, GYM_INVENTORY, HOME_BAR_INVENTORY, HOME_DUMBBELL_INVENTORY],
    seedLoads: {
      "workout-group-power:ex-warmup": gpLoad({ l: 1, s: 1 }),
      "workout-group-power:ex-legs": gpLoad({ l: 1, s: 3 }),
      "workout-group-power:ex-chest": gpLoad({ l: 1, s: 2 }),
      "workout-group-power:ex-back-legs": gpLoad({ l: 1, s: 1 }),
      "workout-group-power:ex-triceps": gpLoad({ l: 1 }),
      "workout-group-power:ex-biceps": gpLoad({ l: 1, xs: 1 }),
      "workout-group-power:ex-more-legs": gpLoad({ l: 1, s: 2 }),
      "workout-group-power:ex-shoulders": gpLoad({ l: 1, s: 1 }),
    },
  };
}
