import type { AppData, Exercise, Inventory } from "./models";
import { SCHEMA_VERSION } from "./models";
import { loadFromPlates } from "./plates";
import {
  createSeedData,
  GYM_EXERCISES,
  GROUP_POWER_EXERCISE_IDS,
  HOME_BAR_INVENTORY,
  HOME_DUMBBELL_INVENTORY,
} from "./seed";

const DB_NAME = "lifts-db";
const STORE = "app";
const KEY = "data";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function migrate(data: AppData): AppData {
  if (!data.schemaVersion) {
    data.schemaVersion = SCHEMA_VERSION;
  }
  if (data.schemaVersion > SCHEMA_VERSION) {
    throw new Error("This backup was made by a newer version of the app.");
  }
  data.schemaVersion = SCHEMA_VERSION;
  data.exercises ??= [];
  data.workouts ??= [];
  data.sessions ??= [];
  data.inventories ??= [];
  data.seedLoads ??= {};
  data.exercises = data.exercises.map((exercise) => normalizeExercise(exercise));
  for (const gymExercise of GYM_EXERCISES) {
    if (!data.exercises.some((exercise) => exercise.id === gymExercise.id)) {
      data.exercises.push(gymExercise);
    }
  }
  for (const inventory of [HOME_BAR_INVENTORY, HOME_DUMBBELL_INVENTORY]) {
    const index = data.inventories.findIndex((item) => item.id === inventory.id);
    if (index === -1) data.inventories.push(inventory);
    else data.inventories[index] = inventory;
  }
  refreshHomeLoads(data);
  return data;
}

function refreshHomeLoads(data: AppData): void {
  const inventories: Partial<Record<string, Inventory>> = {
    "home-bar": HOME_BAR_INVENTORY,
    "home-dumbbells": HOME_DUMBBELL_INVENTORY,
  };
  const workoutInventory = new Map<string, Inventory>();
  for (const workout of data.workouts) {
    const inventory = inventories[workout.equipmentId];
    if (inventory) workoutInventory.set(workout.id, inventory);
  }
  for (const session of data.sessions) {
    const inventory = workoutInventory.get(session.workoutId);
    if (!inventory) continue;
    for (const exercise of session.exercises) {
      exercise.recommended = loadFromPlates(inventory, exercise.recommended.plates);
      exercise.planned = loadFromPlates(inventory, exercise.planned.plates);
      if (exercise.actual) exercise.actual = loadFromPlates(inventory, exercise.actual.plates);
    }
  }
  for (const [key, load] of Object.entries(data.seedLoads)) {
    const inventory = workoutInventory.get(key.split(":")[0]);
    if (inventory) data.seedLoads[key] = loadFromPlates(inventory, load.plates);
  }
}

function normalizeExercise(exercise: Exercise): Exercise {
  if (exercise.scope === "group-power" || exercise.scope === "library") return exercise;
  return {
    ...exercise,
    scope: GROUP_POWER_EXERCISE_IDS.has(exercise.id) ? "group-power" : "library",
  };
}

export async function loadData(): Promise<AppData> {
  const db = await openDb();
  const stored = await new Promise<AppData | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(KEY);
    request.onsuccess = () => resolve(request.result as AppData | undefined);
    request.onerror = () => reject(request.error);
  });
  db.close();
  if (!stored) {
    const seed = createSeedData();
    await saveData(seed);
    return seed;
  }
  const migrated = migrate(stored);
  await saveData(migrated);
  return migrated;
}

export async function saveData(data: AppData): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(data, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
