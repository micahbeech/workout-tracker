import type { AppData, Exercise, Load } from "./models";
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
  refreshHomeBarLoads(data);
  return data;
}

function refreshLoad(load: Load): Load {
  return loadFromPlates(HOME_BAR_INVENTORY, load.plates);
}

function refreshHomeBarLoads(data: AppData): void {
  const homeBarWorkoutIds = new Set(
    data.workouts.filter((workout) => workout.equipmentId === "home-bar").map((workout) => workout.id),
  );
  for (const session of data.sessions) {
    if (!homeBarWorkoutIds.has(session.workoutId)) continue;
    for (const exercise of session.exercises) {
      exercise.recommended = refreshLoad(exercise.recommended);
      exercise.planned = refreshLoad(exercise.planned);
      if (exercise.actual) exercise.actual = refreshLoad(exercise.actual);
    }
  }
  for (const [key, load] of Object.entries(data.seedLoads)) {
    const workoutId = key.split(":")[0];
    if (homeBarWorkoutIds.has(workoutId)) data.seedLoads[key] = refreshLoad(load);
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
