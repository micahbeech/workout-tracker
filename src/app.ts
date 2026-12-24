import { downloadBackup, readBackup } from "./backup";
import { loadData, migrate, saveData } from "./db";
import { createId, todayIso } from "./ids";
import type {
  AppData,
  EquipmentId,
  Exercise,
  Feedback,
  Inventory,
  Load,
  Session,
  Workout,
} from "./models";
import { adjustPlate, cloneLoad, formatKg, plateCircles, stationKit } from "./plates";
import { progressChart } from "./chart";
import { progressForWorkout, recommendForWorkout } from "./recommend";

type Tab = "home" | "workouts" | "history" | "more";

interface BuilderState {
  id?: string;
  name: string;
  equipmentId: EquipmentId;
  monthlyReset: boolean;
  exercises: { exerciseId: string; reps: string; sets: number }[];
}

interface UiState {
  tab: Tab;
  view:
    | "main"
    | "builder"
    | "session"
    | "feedback"
    | "exercise-new"
    | "history-detail"
    | "workout-detail";
  builder: BuilderState | null;
  sessionId: string | null;
  historyId: string | null;
  workoutId: string | null;
  newExerciseName: string;
  newExerciseType: string;
  message: string;
}

const FEEDBACK_LABELS: Record<Feedback, string> = {
  "too-easy": "Too easy",
  "about-right": "About right",
  "too-hard": "Too hard",
};

let data: AppData;
let ui: UiState = {
  tab: "home",
  view: "main",
  builder: null,
  sessionId: null,
  historyId: null,
  workoutId: null,
  newExerciseName: "",
  newExerciseType: "",
  message: "",
};

function exerciseById(id: string): Exercise | undefined {
  return data.exercises.find((exercise) => exercise.id === id);
}

function isGroupPowerExercise(exercise: Exercise): boolean {
  return exercise.scope === "group-power";
}

function libraryForBuilder(builder: BuilderState): Exercise[] {
  return data.exercises.filter((exercise) => {
    if (builder.exercises.some((item) => item.exerciseId === exercise.id)) return false;
    return builder.equipmentId === "group-power"
      ? isGroupPowerExercise(exercise)
      : !isGroupPowerExercise(exercise);
  });
}

function workoutById(id: string): Workout | undefined {
  return data.workouts.find((workout) => workout.id === id);
}

function inventoryFor(workout: Workout): Inventory {
  const inventory = data.inventories.find((item) => item.id === workout.equipmentId);
  if (!inventory) throw new Error("Missing inventory");
  return inventory;
}

function equipmentLabel(equipmentId: EquipmentId): string {
  if (equipmentId === "group-power") return "Group Power plates";
  if (equipmentId === "home-bar") return "Home bar";
  if (equipmentId === "home-dumbbells") return "Home dumbbells";
  return "Gym plates";
}

function defaultSetsFor(equipmentId: EquipmentId): number {
  return equipmentId === "group-power" ? 1 : 3;
}

function sessionById(id: string | null): Session | undefined {
  return data.sessions.find((session) => session.id === id);
}

function plannedSessionFor(workoutId: string): Session | undefined {
  return data.sessions.find((session) => session.workoutId === workoutId && session.status === "planned");
}

async function persist(): Promise<void> {
  await saveData(data);
  render();
}

function setMessage(message: string): void {
  ui.message = message;
  render();
}

function startBuilder(workout?: Workout): void {
  ui.view = "builder";
  ui.builder = workout
    ? {
        id: workout.id,
        name: workout.name,
        equipmentId: workout.equipmentId,
        monthlyReset: workout.monthlyReset,
        exercises: workout.exercises.map((item) => ({ ...item })),
      }
    : {
        name: "",
        equipmentId: "gym",
        monthlyReset: false,
        exercises: [],
      };
  render();
}

function openSession(session: Session): void {
  ui.sessionId = session.id;
  ui.view = "session";
  render();
}

async function createSession(workout: Workout): Promise<void> {
  const existing = plannedSessionFor(workout.id);
  if (existing) {
    openSession(existing);
    return;
  }
  const planned = recommendForWorkout(data, workout);
  planned.id = createId("session");
  data.sessions.unshift(planned);
  openSession(planned);
}

function resetOpenSession(): void {
  const session = sessionById(ui.sessionId);
  const workout = session ? workoutById(session.workoutId) : undefined;
  if (!session || !workout) return;
  const fresh = recommendForWorkout(data, workout, session.date);
  for (const item of session.exercises) {
    const next = fresh.exercises.find((exercise) => exercise.exerciseId === item.exerciseId);
    if (!next) continue;
    item.recommended = cloneLoad(next.recommended);
    item.planned = cloneLoad(next.planned);
    item.reason = next.reason;
  }
  render();
}

async function saveOpenSession(): Promise<void> {
  const session = sessionById(ui.sessionId);
  if (!session) return;
  ui.view = "main";
  ui.tab = "home";
  ui.sessionId = null;
  await persist();
}

async function discardOpenSession(): Promise<void> {
  data = await loadData();
  ui.sessionId = null;
  ui.view = "main";
  render();
}

async function deletePlannedSession(sessionId: string): Promise<void> {
  const session = sessionById(sessionId);
  if (!session || session.status !== "planned") return;
  if (!window.confirm("Delete this saved session?")) return;
  data.sessions = data.sessions.filter((item) => item.id !== sessionId);
  ui.sessionId = null;
  ui.view = "main";
  ui.tab = "home";
  await persist();
}

async function finishSavedSession(sessionId: string): Promise<void> {
  const session = sessionById(sessionId);
  if (!session || session.status !== "planned") return;
  for (const item of session.exercises) {
    item.actual = cloneLoad(item.planned);
  }
  ui.sessionId = session.id;
  ui.view = "feedback";
  await persist();
}

function renderHome(): string {
  const recent = data.sessions.filter((session) => session.status === "completed").slice(0, 4);
  return `
    <div class="stack">
      <h1>Today</h1>
      ${data.workouts
        .map((workout) => {
          const saved = plannedSessionFor(workout.id);
          return `
            <div class="card stack">
              <div class="row">
                <div>
                  <h2>${escapeHtml(workout.name)}</h2>
                  <p class="muted small">${workout.exercises.length} exercises · ${
                    equipmentLabel(workout.equipmentId)
                  }${saved ? " · saved" : ""}</p>
                </div>
              </div>
              ${
                saved
                  ? `<div class="stack">
                      <div class="actions">
                        <button class="ghost" data-start="${workout.id}">Edit plan</button>
                        <button class="primary" data-finish-saved="${saved.id}">Finish and rate</button>
                      </div>
                      <button class="danger full" data-delete-session="${saved.id}">Delete session</button>
                    </div>`
                  : `<button class="primary full" data-start="${workout.id}">Start session</button>`
              }
            </div>
          `;
        })
        .join("")}
      ${
        recent.length
          ? `<div class="stack"><h2>Recent</h2>${recent
              .map((session) => historyCard(session))
              .join("")}</div>`
          : ""
      }
    </div>
  `;
}

function renderWorkouts(): string {
  return `
    <div class="stack">
      <div class="row">
        <h1>Workouts</h1>
        <button class="primary" data-new-workout>New</button>
      </div>
      ${
        data.workouts.length
          ? data.workouts
              .map(
                (workout) => `
                  <div class="card stack">
                    <div>
                      <h2>${escapeHtml(workout.name)}</h2>
                      <p class="muted small">${workout.exercises
                        .map((item) => exerciseById(item.exerciseId)?.name ?? "Exercise")
                        .join(" · ")}</p>
                    </div>
                    <button class="primary full" data-workout-detail="${workout.id}">See details</button>
                  </div>
                `,
              )
              .join("")
          : `<div class="empty">No workouts yet.</div>`
      }
    </div>
  `;
}

function renderBuilder(): string {
  const builder = ui.builder;
  if (!builder) return "";
  const unused = libraryForBuilder(builder);
  return `
    <div class="stack">
      <button class="ghost" data-back>Back</button>
      <h1>${builder.id ? "Edit workout" : "New workout"}</h1>
      <label>Name
        <input data-builder-name value="${escapeAttr(builder.name)}" placeholder="Heavy gym" />
      </label>
      <label>Equipment
        <select data-builder-equipment>
          <option value="group-power" ${builder.equipmentId === "group-power" ? "selected" : ""}>Group Power plates</option>
          <option value="gym" ${builder.equipmentId === "gym" ? "selected" : ""}>Standard gym plates</option>
          <option value="home-bar" ${builder.equipmentId === "home-bar" ? "selected" : ""}>Home bar</option>
          <option value="home-dumbbells" ${builder.equipmentId === "home-dumbbells" ? "selected" : ""}>Home dumbbells</option>
        </select>
      </label>
      <label class="row">
        <span>Monthly exercise-mix reset</span>
        <input type="checkbox" data-builder-reset ${builder.monthlyReset ? "checked" : ""} />
      </label>
      <div class="stack">
        <h2>Exercises</h2>
        ${
          builder.exercises.length
            ? builder.exercises
                .map((item, index) => {
                  const exercise = exerciseById(item.exerciseId);
                  return `
                    <div class="card stack">
                      <div class="row">
                        <strong>${escapeHtml(exercise?.name ?? "Exercise")}</strong>
                        <button class="danger" data-remove-ex="${index}">Remove</button>
                      </div>
                      <p class="muted small">${escapeHtml(exercise?.type ?? "")}</p>
                      <div class="row">
                        <label>Sets
                          <input data-sets="${index}" type="number" min="1" value="${item.sets}" />
                        </label>
                        <label>Reps
                          <input data-reps="${index}" value="${escapeAttr(item.reps)}" />
                        </label>
                      </div>
                    </div>
                  `;
                })
                .join("")
            : `<div class="empty">Tap an exercise below to add it.</div>`
        }
      </div>
      <div class="stack">
        <h2>Add from library</h2>
        <div class="chips">
          ${
            unused.length
              ? unused
                  .map(
                    (exercise) =>
                      `<button class="chip" data-add-ex="${exercise.id}">${escapeHtml(exercise.name)}</button>`,
                  )
                  .join("")
              : `<span class="muted small">Every library exercise is already in this workout.</span>`
          }
        </div>
        <button class="ghost full" data-new-exercise>Create new exercise</button>
      </div>
      <button class="primary full" data-save-workout>Save workout</button>
    </div>
  `;
}

function renderNewExercise(): string {
  return `
    <div class="stack">
      <button class="ghost" data-back>Back</button>
      <h1>New exercise</h1>
      <label>Name
        <input data-ex-name value="${escapeAttr(ui.newExerciseName)}" placeholder="Incline press" />
      </label>
      <label>Type
        <input data-ex-type value="${escapeAttr(ui.newExerciseType)}" placeholder="chest press" />
      </label>
      <button class="primary full" data-save-exercise>Save exercise</button>
    </div>
  `;
}

function renderSession(): string {
  const session = sessionById(ui.sessionId);
  const workout = session ? workoutById(session.workoutId) : undefined;
  if (!session || !workout) return `<div class="empty">Session not found.</div>`;
  const inventory = inventoryFor(workout);
  return `
    <div class="stack">
      <button class="ghost" data-back>Back</button>
      <div>
        <h1>${escapeHtml(workout.name)}</h1>
        <p class="muted">${session.date}</p>
      </div>
      ${session.newMonthMix ? `<div class="banner">New month: exercise mix changed. Recommendations are holding last month's loads.</div>` : ""}
      ${stationKitCard(inventory, session.exercises.map((item) => item.planned))}
      ${session.exercises
        .map((item, index) => {
          const exercise = exerciseById(item.exerciseId);
          return `
            <div class="card stack">
              <div class="row">
                <strong>${escapeHtml(exercise?.name ?? "Exercise")}</strong>
                <span class="muted small">${item.sets} × ${escapeHtml(item.reps)}</span>
              </div>
              ${plateCircleRow(inventory, item.planned)}
              <p class="muted small">${escapeHtml(sessionAdvice(item))}</p>
              ${plateEditor(inventory, item.planned, index, "plan")}
            </div>
          `;
        })
        .join("")}
      <div class="actions">
        <button class="ghost" data-reset-session>Reset</button>
        <button class="primary" data-save-session>Save session</button>
      </div>
      ${session.status === "planned" ? `<button class="danger full" data-delete-session="${session.id}">Delete session</button>` : ""}
    </div>
  `;
}

function renderFeedback(): string {
  const session = sessionById(ui.sessionId);
  const workout = session ? workoutById(session.workoutId) : undefined;
  if (!session || !workout) return `<div class="empty">Session not found.</div>`;
  const inventory = inventoryFor(workout);
  return `
    <div class="stack">
      <button class="ghost" data-back-session>Back to plan</button>
      <h1>${escapeHtml(workout.name)}</h1>
      ${session.newMonthMix ? `<div class="banner">These ratings are for a new monthly mix, not a long streak on the old exercises.</div>` : ""}
      ${session.exercises
        .map((item, index) => {
          const exercise = exerciseById(item.exerciseId);
          const actual = item.actual ?? item.planned;
          return `
            <div class="card stack">
              <div class="row">
                <strong>${escapeHtml(exercise?.name ?? "Exercise")}</strong>
                <span class="muted small">${item.sets} × ${escapeHtml(item.reps)}</span>
              </div>
              ${plateCircleRow(inventory, actual)}
              <div class="feedback">
                ${(["too-easy", "about-right", "too-hard"] as Feedback[])
                  .map(
                    (feedback) => `
                      <button class="${feedback} ${item.feedback === feedback ? "active" : ""}" data-feedback="${index}:${feedback}">
                        ${FEEDBACK_LABELS[feedback]}
                      </button>
                    `,
                  )
                  .join("")}
              </div>
            </div>
          `;
        })
        .join("")}
      <button class="primary full" data-save-feedback>Save ratings</button>
    </div>
  `;
}

function plateEditor(inventory: Inventory, load: Session["exercises"][number]["planned"], index: number, mode: "plan" | "actual"): string {
  return `
    <div class="plate-list">
      ${inventory.plates
        .map((plate) => {
          const count = load.plates[plate.id] ?? 0;
          return `
            <div class="plate-row">
              <div>
                <strong>${escapeHtml(plate.label)}</strong>
                <span class="muted small">${plate.kg} kg</span>
              </div>
              <div class="stepper">
                <button data-plate="${mode}:${index}:${plate.id}:-1" aria-label="Remove ${escapeAttr(plate.label)}">−</button>
                <span>${count}</span>
                <button data-plate="${mode}:${index}:${plate.id}:1" aria-label="Add ${escapeAttr(plate.label)}">+</button>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function historyCard(session: Session): string {
  const workout = workoutById(session.workoutId);
  return `
    <button class="card list-btn" data-history="${session.id}">
      <div class="list-copy">
        <strong>${escapeHtml(workout?.name ?? "Workout")}</strong>
        <p class="muted small">${session.exercises.length} exercises${session.newMonthMix ? " · new month mix" : ""}</p>
      </div>
      <div class="list-meta">
        <span class="muted small">${session.date}</span>
        <span class="chevron" aria-hidden="true">›</span>
      </div>
    </button>
  `;
}

function progressChartHtml(
  workout: Workout,
  completed: Session[],
  exercises: ReturnType<typeof progressForWorkout>["exercises"],
  inventory: Inventory,
): string {
  const sessions = [...completed].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const labels = sessions.map((session) => session.date);
  const series = workout.exercises.map((item) => {
    const exercise = exerciseById(item.exerciseId);
    const history = exercises.find((entry) => entry.exerciseId === item.exerciseId)?.history ?? [];
    return {
      name: exercise?.name ?? "Exercise",
      values: sessions.map((session) => {
        const match = history.find((entry) => entry.date === session.date);
        const logged = session.exercises.find((entry) => entry.exerciseId === item.exerciseId);
        return logged ? (logged.actual ?? logged.planned).kg : (match?.load.kg ?? null);
      }),
    };
  });
  return progressChart(labels, series, inventory.perSide ? "kg/side" : inventory.id === "home-dumbbells" ? "kg each" : "kg");
}

function loadWeightCaption(inventory: Inventory, load: Load): string {
  if (inventory.id === "home-dumbbells") return `${formatKg(load.kg)} kg each`;
  if (!inventory.perSide) return `${formatKg(load.kg)} kg`;
  return `${formatKg(load.kg)} kg/side · ${formatKg(load.kg * 2)} kg total`;
}

function sessionAdvice(item: Session["exercises"][number]): string {
  const reason = item.reason.toLowerCase();
  if (reason.includes("drop one plate step")) return "Decrease";
  if (reason.includes("next plate step")) return "Increase";
  return "Hold";
}

function plateCircleRow(
  inventory: Inventory,
  load: Session["exercises"][number]["recommended"],
  caption?: string,
): string {
  const circles = plateCircles(inventory, load);
  if (!circles.length) {
    return `<p>${
      inventory.perSide
        ? "Bar only"
        : inventory.id === "home-dumbbells"
          ? inventory.barKg > 0
            ? `${formatKg(inventory.barKg)} kg handle`
            : "Handle only"
          : inventory.barKg > 0
            ? `${formatKg(inventory.barKg)} kg bar`
            : "Bar only"
    }</p>`;
  }
  const weights = inventory.plates.map((plate) => plate.kg);
  const minKg = Math.min(...weights);
  const maxKg = Math.max(...weights);
  const minPx = 30;
  const maxPx = 52;
  const sizeFor = (kg: number): number => {
    if (maxKg === minKg) return 40;
    const t = (Math.sqrt(kg) - Math.sqrt(minKg)) / (Math.sqrt(maxKg) - Math.sqrt(minKg));
    return Math.round(minPx + t * (maxPx - minPx));
  };
  return `
    <div class="plate-circles">
      ${circles
        .map((plate) => {
          const size = sizeFor(plate.kg);
          const font = plate.label.length > 2 ? 10 : 12;
          return `<span class="plate-circle" style="width:${size}px;height:${size}px;font-size:${font}px">${escapeHtml(plate.label)}</span>`;
        })
        .join("")}
    </div>
    <p class="muted small">${caption ?? loadWeightCaption(inventory, load)}</p>
  `;
}

function stationKitCard(inventory: Inventory, loads: Load[]): string {
  const kit = stationKit(inventory, loads);
  return `
    <div class="card stack">
      <strong>Plates to bring</strong>
      ${plateCircleRow(inventory, kit, inventory.id === "home-dumbbells" ? "Per end" : "Per side")}
    </div>
  `;
}

function renderWorkoutDetail(): string {
  const workout = ui.workoutId ? workoutById(ui.workoutId) : undefined;
  if (!workout) return `<div class="empty">Workout not found.</div>`;
  const inventory = inventoryFor(workout);
  const progress = progressForWorkout(data, workout);
  const lastDate = progress.completed[0]?.date;
  return `
    <div class="stack">
      <button class="ghost" data-back>Back</button>
      <div>
        <h1>${escapeHtml(workout.name)}</h1>
        <p class="muted small">${workout.exercises.length} exercises · ${
          equipmentLabel(workout.equipmentId)
        }${workout.monthlyReset ? " · monthly mix reset" : ""}</p>
      </div>
      <button class="ghost" data-edit-workout="${workout.id}">Edit workout</button>
      <div class="card stack">
        <div class="row">
          <span>Completed sessions</span>
          <strong>${progress.completed.length}</strong>
        </div>
        <div class="row">
          <span>Last session</span>
          <strong>${lastDate ?? "None"}</strong>
        </div>
      </div>
      <div class="stack">
        <h2>Progress</h2>
        <div class="card stack">
          ${progressChartHtml(workout, progress.completed, progress.exercises, inventory)}
        </div>
      </div>
      <div class="stack">
        <h2>Next session</h2>
        ${
          progress.next.newMonthMix
            ? `<div class="banner">New month: hold last month's loads for the first session.</div>`
            : ""
        }
        ${stationKitCard(inventory, progress.exercises.map((item) => item.recommended))}
        ${progress.exercises
          .map((item) => {
            const exercise = exerciseById(item.exerciseId);
            return `
              <div class="card stack">
                <div class="row">
                  <strong>${escapeHtml(exercise?.name ?? "Exercise")}</strong>
                  <span class="muted small">${item.sets} × ${escapeHtml(item.reps)}</span>
                </div>
                ${plateCircleRow(inventory, item.recommended)}
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderHistory(): string {
  const completed = data.sessions.filter((session) => session.status === "completed");
  return `
    <div class="stack">
      <h1>History</h1>
      ${completed.length ? completed.map(historyCard).join("") : `<div class="empty">No completed sessions yet.</div>`}
    </div>
  `;
}

function renderHistoryDetail(): string {
  const session = sessionById(ui.historyId);
  const workout = session ? workoutById(session.workoutId) : undefined;
  if (!session || !workout) return `<div class="empty">Session not found.</div>`;
  const inventory = inventoryFor(workout);
  return `
    <div class="stack">
      <button class="ghost" data-back>Back</button>
      <h1>${escapeHtml(workout.name)}</h1>
      <p class="muted">${session.date}${session.newMonthMix ? " · new month mix" : ""}</p>
      ${session.exercises
        .map((item) => {
          const exercise = exerciseById(item.exerciseId);
          const load = item.actual ?? item.planned;
          return `
            <div class="card stack">
              <div class="row">
                <strong>${escapeHtml(exercise?.name ?? "Exercise")}</strong>
                <span class="muted small">${item.feedback ? FEEDBACK_LABELS[item.feedback] : "No rating"}</span>
              </div>
              ${plateCircleRow(inventory, load)}
              <p class="muted small">${item.sets} × ${escapeHtml(item.reps)}</p>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

async function forceUpdate(): Promise<void> {
  setMessage("Updating…");
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.update().catch(() => undefined)));
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Reload anyway so a stuck cache cannot block the update.
  }
  const url = new URL("./", window.location.href);
  url.searchParams.set("forceUpdate", String(Date.now()));
  window.location.replace(url.toString());
}

function renderMore(): string {
  return `
    <div class="stack">
      <h1>More</h1>
      <div class="card stack">
        <h2>Updates</h2>
        <p class="muted small">Load the latest app files. Workout history stays on this phone.</p>
        <button class="primary full" data-force-update>Force update</button>
      </div>
      <div class="card stack">
        <h2>Install on iPhone</h2>
        <p class="muted small">Open this page in Safari, tap Share, then Add to Home Screen. Use that icon so history stays in one place.</p>
      </div>
      <div class="card stack">
        <h2>Backup</h2>
        <p class="muted small">Data stays on this phone. Export a copy before switching phones or clearing website data.</p>
        <button class="primary full" data-export>Export backup</button>
        <label>Import backup
          <input type="file" accept="application/json" data-import />
        </label>
      </div>
      ${data.inventories
        .map(
          (inventory) => `
            <div class="card stack">
              <h2>${escapeHtml(inventory.name)}</h2>
              <p class="muted small">${
                inventory.id === "home-dumbbells"
                  ? inventory.barKg > 0
                    ? `Handle ${inventory.barKg} kg, plates per end. Pair uses the shared home plates.`
                    : "Handles have no weight. Plates per end. Pair uses the shared home plates."
                  : inventory.perSide
                    ? "Logged per side of the bar."
                    : inventory.barKg > 0
                      ? `Bar ${inventory.barKg} kg, plates per side.`
                      : "Bar has no weight. Plates per side."
              }</p>
              ${inventory.plates
                .map(
                  (plate) =>
                    `<div class="row"><span>${escapeHtml(plate.label)}</span><span>${plate.kg} kg${
                      plate.maxCount ? ` · ${plate.maxCount} per ${inventory.id === "home-dumbbells" ? "end" : "side"}` : ""
                    }</span></div>`,
                )
                .join("")}
            </div>
          `,
        )
        .join("")}
    </div>
  `;
}

function render(): void {
  const root = document.querySelector("#app");
  if (!root) return;
  let body = "";
  if (ui.view === "builder") body = renderBuilder();
  else if (ui.view === "session") body = renderSession();
  else if (ui.view === "feedback") body = renderFeedback();
  else if (ui.view === "exercise-new") body = renderNewExercise();
  else if (ui.view === "history-detail") body = renderHistoryDetail();
  else if (ui.view === "workout-detail") body = renderWorkoutDetail();
  else if (ui.tab === "workouts") body = renderWorkouts();
  else if (ui.tab === "history") body = renderHistory();
  else if (ui.tab === "more") body = renderMore();
  else body = renderHome();

  root.innerHTML = `
    <header class="topbar">
      <div class="brand">Workout</div>
      <div class="muted small">${todayIso()}</div>
    </header>
    <main class="screen">
      ${ui.message ? `<div class="banner" style="margin-bottom:12px">${escapeHtml(ui.message)}</div>` : ""}
      ${body}
    </main>
    <nav class="nav">
      ${(["home", "workouts", "history", "more"] as Tab[])
        .map(
          (tab) =>
            `<button class="${ui.tab === tab && ui.view === "main" ? "active" : ""}" data-tab="${tab}">${tab}</button>`,
        )
        .join("")}
    </nav>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value);
}

async function onClick(event: Event): Promise<void> {
  const target = (event.target as HTMLElement).closest("button");
  if (!target) return;
  ui.message = "";

  if (target.dataset.tab) {
    if (ui.view === "session") {
      await discardOpenSession();
    }
    ui.tab = target.dataset.tab as Tab;
    ui.view = "main";
    render();
    return;
  }
  if (target.dataset.back !== undefined) {
    if (ui.view === "session") {
      await discardOpenSession();
      return;
    }
    ui.view = ui.view === "exercise-new" && ui.builder ? "builder" : "main";
    render();
    return;
  }
  if (target.dataset.backSession !== undefined) {
    ui.view = "session";
    render();
    return;
  }
  if (target.dataset.start) {
    const workout = workoutById(target.dataset.start);
    if (workout) await createSession(workout);
    return;
  }
  if (target.dataset.resetSession !== undefined) {
    resetOpenSession();
    return;
  }
  if (target.dataset.saveSession !== undefined) {
    await saveOpenSession();
    return;
  }
  if (target.dataset.finishSaved) {
    await finishSavedSession(target.dataset.finishSaved);
    return;
  }
  if (target.dataset.deleteSession) {
    await deletePlannedSession(target.dataset.deleteSession);
    return;
  }
  if (target.dataset.newWorkout !== undefined) {
    startBuilder();
    return;
  }
  if (target.dataset.workoutDetail) {
    ui.workoutId = target.dataset.workoutDetail;
    ui.view = "workout-detail";
    ui.tab = "workouts";
    render();
    return;
  }
  if (target.dataset.editWorkout) {
    const workout = workoutById(target.dataset.editWorkout);
    if (workout) startBuilder(workout);
    return;
  }
  if (target.dataset.newExercise !== undefined) {
    ui.view = "exercise-new";
    render();
    return;
  }
  if (target.dataset.addEx && ui.builder) {
    ui.builder.exercises.push({ exerciseId: target.dataset.addEx, reps: "8", sets: defaultSetsFor(ui.builder.equipmentId) });
    render();
    return;
  }
  if (target.dataset.removeEx && ui.builder) {
    ui.builder.exercises.splice(Number(target.dataset.removeEx), 1);
    render();
    return;
  }
  if (target.dataset.saveWorkout !== undefined && ui.builder) {
    if (!ui.builder.name.trim() || ui.builder.exercises.length === 0) {
      setMessage("Give the workout a name and at least one exercise.");
      return;
    }
    const workout: Workout = {
      id: ui.builder.id ?? createId("workout"),
      name: ui.builder.name.trim(),
      equipmentId: ui.builder.equipmentId,
      monthlyReset: ui.builder.monthlyReset,
      exercises: ui.builder.exercises,
    };
    const index = data.workouts.findIndex((item) => item.id === workout.id);
    if (index >= 0) data.workouts[index] = workout;
    else data.workouts.push(workout);
    ui.view = "main";
    ui.tab = "workouts";
    await persist();
    return;
  }
  if (target.dataset.saveExercise !== undefined) {
    const name = ui.newExerciseName.trim();
    const type = ui.newExerciseType.trim() || name.toLowerCase();
    if (!name) {
      setMessage("Name the exercise first.");
      return;
    }
    const exercise: Exercise = {
      id: createId("ex"),
      name,
      type,
      scope: ui.builder?.equipmentId === "group-power" ? "group-power" : "library",
    };
    data.exercises.push(exercise);
    if (ui.builder) {
      ui.builder.exercises.push({
        exerciseId: exercise.id,
        reps: "8",
        sets: defaultSetsFor(ui.builder.equipmentId),
      });
      ui.view = "builder";
    } else {
      ui.view = "main";
      ui.tab = "workouts";
    }
    ui.newExerciseName = "";
    ui.newExerciseType = "";
    await persist();
    return;
  }
  if (target.dataset.plate) {
    const [mode, indexText, plateId, deltaText] = target.dataset.plate.split(":");
    const session = sessionById(ui.sessionId);
    const workout = session ? workoutById(session.workoutId) : undefined;
    if (!session || !workout) return;
    const inventory = inventoryFor(workout);
    const plate = inventory.plates.find((item) => item.id === plateId);
    const item = session.exercises[Number(indexText)];
    if (!plate || !item) return;
    if (mode === "plan") {
      item.planned = adjustPlate(inventory, item.planned, plate, Number(deltaText));
      render();
    } else {
      item.actual = adjustPlate(inventory, item.actual ?? cloneLoad(item.planned), plate, Number(deltaText));
      await persist();
    }
    return;
  }
  if (target.dataset.feedback) {
    const [indexText, feedback] = target.dataset.feedback.split(":");
    const session = sessionById(ui.sessionId);
    if (!session) return;
    session.exercises[Number(indexText)].feedback = feedback as Feedback;
    await persist();
    return;
  }
  if (target.dataset.saveFeedback !== undefined) {
    const session = sessionById(ui.sessionId);
    if (!session) return;
    if (session.exercises.some((item) => !item.feedback)) {
      setMessage("Rate every exercise before saving.");
      return;
    }
    session.status = "completed";
    ui.view = "main";
    ui.tab = "history";
    ui.sessionId = null;
    await persist();
    return;
  }
  if (target.dataset.history) {
    ui.historyId = target.dataset.history;
    ui.view = "history-detail";
    render();
    return;
  }
  if (target.dataset.export !== undefined) {
    downloadBackup(data);
    return;
  }
  if (target.dataset.forceUpdate !== undefined) {
    await forceUpdate();
  }
}

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement | HTMLSelectElement;
  if (target.dataset.builderName !== undefined && ui.builder) ui.builder.name = target.value;
  if (target.dataset.builderEquipment !== undefined && ui.builder) {
    ui.builder.equipmentId = target.value as EquipmentId;
    if (ui.builder.equipmentId === "group-power") ui.builder.monthlyReset = true;
  }
  if (target.dataset.builderReset !== undefined && ui.builder) {
    ui.builder.monthlyReset = (target as HTMLInputElement).checked;
  }
  if (target.dataset.reps && ui.builder) ui.builder.exercises[Number(target.dataset.reps)].reps = target.value;
  if (target.dataset.sets && ui.builder) ui.builder.exercises[Number(target.dataset.sets)].sets = Number(target.value) || 1;
  if (target.dataset.exName !== undefined) ui.newExerciseName = target.value;
  if (target.dataset.exType !== undefined) ui.newExerciseType = target.value;
}

async function onChange(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement;
  if (target.dataset.import !== undefined && target.files?.[0]) {
    try {
      data = migrate(await readBackup(target.files[0]));
      await persist();
      setMessage("Backup restored.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not import that file.");
    }
  }
  if (target.dataset.builderEquipment !== undefined) render();
}

export async function startApp(root: HTMLElement): Promise<void> {
  root.innerHTML = `<div class="empty">Loading…</div>`;
  data = await loadData();
  root.addEventListener("click", (event) => {
    void onClick(event);
  });
  root.addEventListener("input", onInput);
  root.addEventListener("change", (event) => {
    void onChange(event);
  });
  render();
}
