import type { AppData, BackupFile } from "./models";
import { SCHEMA_VERSION } from "./models";

export function downloadBackup(data: AppData): void {
  const backup: BackupFile = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `workout-backup-${backup.exportedAt.slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function readBackup(file: File): Promise<AppData> {
  const text = await file.text();
  const parsed = JSON.parse(text) as BackupFile | AppData;
  const data = "data" in parsed && parsed.data ? parsed.data : (parsed as AppData);
  if (!data.exercises || !data.workouts || !data.sessions || !data.inventories) {
    throw new Error("That file is not a Workout backup.");
  }
  return data;
}
