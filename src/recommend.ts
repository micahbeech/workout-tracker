import type {
  AppData,
  Feedback,
  Inventory,
  Load,
  Session,
  SessionExercise,
  Workout,
} from "./models";
import { daysBetween, monthKey, todayIso } from "./ids";
import { cloneLoad, defaultGymLoad, loadsEqual, nearestLoad, packLoads, stepLoad } from "./plates";

const INCREASE_AFTER = 3;
const MAX_INCREASES = 2;
const LONG_BREAK_DAYS = 21;

export interface HistoryEntry {
  date: string;
  monthKey: string;
  load: Load;
  feedback?: Feedback;
}

function sessionLoad(exercise: SessionExercise): Load {
  return exercise.actual ?? exercise.planned;
}

function historyFor(
  data: AppData,
  workout: Workout,
  exerciseId: string,
): HistoryEntry[] {
  return data.sessions
    .filter((session) => {
      if (session.status !== "completed") return false;
      if (workout.equipmentId === "group-power") return session.workoutId === workout.id;
      const sessionWorkout = data.workouts.find((item) => item.id === session.workoutId);
      return sessionWorkout?.equipmentId === workout.equipmentId;
    })
    .flatMap((session) =>
      session.exercises
        .filter((exercise) => exercise.exerciseId === exerciseId)
        .map((exercise) => ({
          date: session.date,
          monthKey: session.monthKey,
          load: sessionLoad(exercise),
          feedback: exercise.feedback,
        })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

function parseReps(reps: string): number {
  const match = reps.match(/\d+/);
  return match ? Number(match[0]) : 5;
}

function startingKg(exerciseType: string, exerciseName: string, sets: number, reps: string): number {
  const text = `${exerciseType} ${exerciseName}`.toLowerCase();
  let base = 40;
  if (text.includes("deadlift")) base = 80;
  else if (text.includes("squat")) base = 60;
  else if (text.includes("bench") || text.includes("chest")) base = 50;
  else if (text.includes("row")) base = 50;
  else if (text.includes("overhead") || text.includes("shoulder") || text.includes("ohp")) base = 35;
  else if (text.includes("curl")) base = 25;
  else if (text.includes("lunge")) base = 40;
  else if (text.includes("tricep")) base = 25;

  const repCount = parseReps(reps);
  let factor = 0.65;
  if (repCount <= 3) factor = 1.1;
  else if (repCount <= 5) factor = 1;
  else if (repCount <= 8) factor = 0.85;
  else if (repCount <= 12) factor = 0.75;
  if (sets >= 5) factor *= 0.95;
  return base * factor;
}

function startingLoad(
  data: AppData,
  inventory: Inventory,
  exerciseId: string,
  sets: number,
  reps: string,
): Load {
  if (inventory.perSide) return defaultGymLoad(inventory);
  const exercise = data.exercises.find((item) => item.id === exerciseId);
  const barbellKg = startingKg(exercise?.type ?? "", exercise?.name ?? "", sets, reps);
  const targetKg = inventory.id === "home-dumbbells" ? barbellKg / 2 : barbellKg;
  return nearestLoad(inventory, targetKg);
}

function seedLoad(
  data: AppData,
  workout: Workout,
  exerciseId: string,
  inventory: Inventory,
  sets: number,
  reps: string,
): Load {
  return (
    data.seedLoads[`${workout.id}:${exerciseId}`] ??
    startingLoad(data, inventory, exerciseId, sets, reps)
  );
}

function isUntrainedBarLoad(load: Load, inventory: Inventory): boolean {
  return !inventory.perSide && load.kg <= inventory.barKg + 0.001;
}

function consecutiveAtLoad(entries: HistoryEntry[], load: Load): HistoryEntry[] {
  const streak: HistoryEntry[] = [];
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (!loadsEqual(entries[i].load, load)) break;
    streak.unshift(entries[i]);
  }
  return streak;
}

export function recommendForWorkout(data: AppData, workout: Workout, date = todayIso()): Session {
  const inventory = data.inventories.find((item) => item.id === workout.equipmentId);
  if (!inventory) {
    throw new Error(`Missing inventory for ${workout.equipmentId}`);
  }

  const currentMonth = date.slice(0, 7);
  const priorCompleted = data.sessions.filter(
    (session) => session.workoutId === workout.id && session.status === "completed",
  );
  const sessionsThisMonth = priorCompleted.filter((session) => session.monthKey === currentMonth);
  const newMonthMix = Boolean(workout.monthlyReset && sessionsThisMonth.length === 0 && priorCompleted.length > 0);

  let increases = 0;
  const targets: { kg: number; preferred: Load; reason: string; item: (typeof workout.exercises)[number] }[] = [];
  for (const item of workout.exercises) {
    const history = historyFor(data, workout, item.exerciseId);
    const monthHistory = workout.monthlyReset
      ? history.filter((entry) => entry.monthKey === currentMonth)
      : history;
    const last = history.at(-1);
    const estimated = seedLoad(data, workout, item.exerciseId, inventory, item.sets, item.reps);
    const useEstimate =
      !last ||
      (isUntrainedBarLoad(last.load, inventory) &&
        estimated.kg > last.load.kg + 0.001 &&
        last.feedback !== "too-hard");
    const baseline = useEstimate ? estimated : last.load;

    let planned = cloneLoad(baseline);
    let reason = last && !useEstimate
      ? "Holding the last load."
      : `Starting estimate for this exercise at ${item.sets} × ${item.reps}.`;

    if (newMonthMix) {
      reason = "New month: exercise mix changed, so hold last month's load.";
    } else if (last && daysBetween(last.date, date) >= LONG_BREAK_DAYS) {
      planned = stepLoad(inventory, baseline, -1);
      reason = "Long break: drop one plate step.";
    } else if (monthHistory.length > 0) {
      const streak = consecutiveAtLoad(monthHistory, baseline);
      const lastFeedback = streak.at(-1)?.feedback;
      const hardCount = streak.filter((entry) => entry.feedback === "too-hard").length;
      const readyCount = streak.filter(
        (entry) => entry.feedback === "too-easy" || entry.feedback === "about-right",
      ).length;

      if (hardCount >= 2) {
        planned = stepLoad(inventory, baseline, -1);
        reason = "Too hard more than once at this load: drop one plate step.";
      } else if (lastFeedback === "too-hard") {
        reason = "Last session was too hard: hold this load.";
      } else if (streak.length >= INCREASE_AFTER && readyCount >= INCREASE_AFTER) {
        if (increases < MAX_INCREASES) {
          const next = stepLoad(inventory, baseline, 1);
          if (!loadsEqual(next, baseline)) {
            planned = next;
            increases += 1;
            reason = `Held this load for ${streak.length} sessions with solid feedback: try the next plate step.`;
          } else {
            reason = "Already at the heaviest load this plate set can make.";
          }
        } else {
          reason = "Ready to go up, but only two exercises increase in one session.";
        }
      } else if (streak.length > 0) {
        reason = `Same load for ${streak.length} session${streak.length === 1 ? "" : "s"} this ${workout.monthlyReset ? "month" : "stretch"}.`;
      }
    }

    targets.push({ kg: planned.kg, preferred: cloneLoad(baseline), reason, item });
  }

  const packed = packLoads(
    inventory,
    targets.map((target) => ({ kg: target.kg, preferred: target.preferred })),
  );
  const exercises: SessionExercise[] = targets.map((target, index) => {
    const planned = packed[index] ?? cloneLoad(target.preferred);
    return {
      exerciseId: target.item.exerciseId,
      reps: target.item.reps,
      sets: target.item.sets,
      recommended: cloneLoad(planned),
      planned: cloneLoad(planned),
      reason: target.reason,
    };
  });

  return {
    id: "",
    workoutId: workout.id,
    date,
    monthKey: currentMonth || monthKey(),
    newMonthMix,
    status: "planned",
    exercises,
  };
}

export interface ExerciseProgress {
  exerciseId: string;
  sets: number;
  reps: string;
  history: HistoryEntry[];
  lastLoad: Load | null;
  recommended: Load;
  nextChange: string;
}

export interface WorkoutProgress {
  completed: Session[];
  next: Session;
  exercises: ExerciseProgress[];
}

function nextChangeText(
  workout: Workout,
  history: HistoryEntry[],
  monthHistory: HistoryEntry[],
  last: HistoryEntry | undefined,
  recommended: Load,
  newMonthMix: boolean,
): string {
  if (!last) return "No completed sessions yet.";
  if (recommended.kg > last.load.kg + 0.001) return "Increase this session.";
  if (recommended.kg < last.load.kg - 0.001) return "Decrease this session.";
  if (newMonthMix) return "Hold for the first session of the new month.";

  const streak = consecutiveAtLoad(workout.monthlyReset ? monthHistory : history, last.load);
  const lastFeedback = streak.at(-1)?.feedback;
  const readyCount = streak.filter(
    (entry) => entry.feedback === "too-easy" || entry.feedback === "about-right",
  ).length;

  if (lastFeedback === "too-hard") return "Hold after a too-hard session.";
  const remaining = Math.max(0, INCREASE_AFTER - readyCount);
  if (remaining === 0) return "Ready to increase, unless two other exercises already go up this session.";
  return `Hold. ${remaining} more solid session${remaining === 1 ? "" : "s"} at this load before an increase.`;
}

export function progressForWorkout(data: AppData, workout: Workout, date = todayIso()): WorkoutProgress {
  const currentMonth = date.slice(0, 7);
  const completed = data.sessions
    .filter((session) => session.workoutId === workout.id && session.status === "completed")
    .sort((a, b) => b.date.localeCompare(a.date));
  const next = recommendForWorkout(data, workout, date);

  const exercises = workout.exercises.map((item) => {
    const history = historyFor(data, workout, item.exerciseId);
    const monthHistory = workout.monthlyReset
      ? history.filter((entry) => entry.monthKey === currentMonth)
      : history;
    const last = history.at(-1);
    const recommended = next.exercises.find((exercise) => exercise.exerciseId === item.exerciseId)?.recommended;
    if (!recommended) {
      throw new Error(`Missing recommendation for ${item.exerciseId}`);
    }
    return {
      exerciseId: item.exerciseId,
      sets: item.sets,
      reps: item.reps,
      history: [...history].reverse(),
      lastLoad: last?.load ?? null,
      recommended,
      nextChange: nextChangeText(workout, history, monthHistory, last, recommended, next.newMonthMix),
    };
  });

  return { completed, next, exercises };
}
