export const SCHEMA_VERSION = 1;

export type EquipmentId = "group-power" | "gym" | "home-bar" | "home-dumbbells";
export type Feedback = "too-easy" | "about-right" | "too-hard";
export type SessionStatus = "planned" | "completed";

export interface Plate {
  id: string;
  label: string;
  kg: number;
  maxCount?: number;
}

export interface Inventory {
  id: EquipmentId;
  name: string;
  barKg: number;
  perSide: boolean;
  plates: Plate[];
}

export type ExerciseScope = "group-power" | "library";

export interface Exercise {
  id: string;
  name: string;
  type: string;
  scope?: ExerciseScope;
}

export interface WorkoutExercise {
  exerciseId: string;
  reps: string;
  sets: number;
}

export interface Workout {
  id: string;
  name: string;
  equipmentId: EquipmentId;
  monthlyReset: boolean;
  exercises: WorkoutExercise[];
}

export interface Load {
  plates: Record<string, number>;
  kg: number;
}

export interface SessionExercise {
  exerciseId: string;
  reps: string;
  sets: number;
  recommended: Load;
  planned: Load;
  actual?: Load;
  feedback?: Feedback;
  reason: string;
}

export interface Session {
  id: string;
  workoutId: string;
  date: string;
  monthKey: string;
  newMonthMix: boolean;
  status: SessionStatus;
  exercises: SessionExercise[];
}

export interface AppData {
  schemaVersion: number;
  exercises: Exercise[];
  workouts: Workout[];
  sessions: Session[];
  inventories: Inventory[];
  seedLoads: Record<string, Load>;
}

export interface BackupFile {
  schemaVersion: number;
  exportedAt: string;
  data: AppData;
}
