import type { Inventory, Load, Plate } from "./models";

const MAX_PLATES_PER_SIDE = 6;

export function emptyLoad(): Load {
  return { plates: {}, kg: 0 };
}

export function cloneLoad(load: Load): Load {
  return { plates: { ...load.plates }, kg: load.kg };
}

export function plateKg(inventory: Inventory, plates: Record<string, number>): number {
  return inventory.plates.reduce((sum, plate) => {
    return sum + plate.kg * (plates[plate.id] ?? 0);
  }, 0);
}

export function loadFromPlates(inventory: Inventory, plates: Record<string, number>): Load {
  const cleaned: Record<string, number> = {};
  for (const plate of inventory.plates) {
    const count = plates[plate.id] ?? 0;
    if (count > 0) cleaned[plate.id] = count;
  }
  const sideKg = plateKg(inventory, cleaned);
  const kg = inventory.perSide ? sideKg : inventory.barKg + sideKg * 2;
  return { plates: cleaned, kg: roundKg(kg) };
}

export function roundKg(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatKg(value: number): string {
  return Number.isInteger(value) ? `${value}` : value.toFixed(2).replace(/0$/, "").replace(/\.$/, "");
}

export function formatLoad(inventory: Inventory, load: Load): string {
  const combo = formatPlateCombo(inventory, load);
  if (inventory.perSide) {
    return combo ? `${combo} · ${formatKg(load.kg)} kg/side` : "Bar only";
  }
  if (inventory.id === "home-dumbbells") {
    if (!combo) return inventory.barKg > 0 ? `${formatKg(inventory.barKg)} kg handle` : "Handle only";
    return `${formatKg(load.kg)} kg each · ${combo}`;
  }
  if (!combo) return inventory.barKg > 0 ? `${formatKg(inventory.barKg)} kg bar` : "Bar only";
  return `${formatKg(load.kg)} kg · ${combo}`;
}

export function plateCircles(inventory: Inventory, load: Load): { label: string; kg: number }[] {
  const circles: { label: string; kg: number }[] = [];
  const ordered = [...inventory.plates].sort((a, b) => b.kg - a.kg);
  for (const plate of ordered) {
    const count = load.plates[plate.id] ?? 0;
    for (let i = 0; i < count; i += 1) {
      circles.push({ label: plate.label, kg: plate.kg });
    }
  }
  return circles;
}

export function formatPlateCombo(inventory: Inventory, load: Load): string {
  const parts: string[] = [];
  const ordered = [...inventory.plates].sort((a, b) => b.kg - a.kg);
  for (const plate of ordered) {
    const count = load.plates[plate.id] ?? 0;
    if (count <= 0) continue;
    if (inventory.id === "group-power") {
      parts.push(count === 1 ? plate.label : `${count}${plate.label}`);
    } else {
      parts.push(count === 1 ? plate.label : `${count}×${plate.label}`);
    }
  }
  return parts.join(", ");
}

export function loadsEqual(a: Load, b: Load): boolean {
  return Math.abs(a.kg - b.kg) < 0.001;
}

interface Combo {
  plates: Record<string, number>;
  kg: number;
  count: number;
}

function enumerateCombos(inventory: Inventory): Combo[] {
  const plates = [...inventory.plates].sort((a, b) => b.kg - a.kg);
  const results: Combo[] = [];

  function walk(index: number, remaining: number, current: Record<string, number>, count: number, sideKg: number) {
    if (index === plates.length || remaining === 0) {
      const kg = inventory.perSide ? sideKg : inventory.barKg + sideKg * 2;
      results.push({ plates: { ...current }, kg: roundKg(kg), count });
      return;
    }
    const plate = plates[index];
    const maxForPlate = Math.min(remaining, plate.maxCount ?? MAX_PLATES_PER_SIDE);
    for (let n = maxForPlate; n >= 0; n -= 1) {
      if (n > 0) current[plate.id] = n;
      else delete current[plate.id];
      walk(index + 1, remaining - n, current, count + n, sideKg + plate.kg * n);
    }
    delete current[plate.id];
  }

  const maxPlates = inventory.plates.reduce(
    (sum, plate) => sum + (plate.maxCount ?? MAX_PLATES_PER_SIDE),
    0,
  );
  walk(0, Math.min(MAX_PLATES_PER_SIDE, maxPlates), {}, 0, 0);
  return results;
}

function combinations(inventory: Inventory): Combo[] {
  const bestByKg = new Map<number, Combo>();
  for (const combo of enumerateCombos(inventory)) {
    const existing = bestByKg.get(combo.kg);
    if (!existing || combo.count < existing.count) {
      bestByKg.set(combo.kg, combo);
    }
  }
  return [...bestByKg.values()].sort((a, b) => a.kg - b.kg);
}

function comboToLoad(combo: Combo): Load {
  return { plates: { ...combo.plates }, kg: combo.kg };
}

function loadsForKg(inventory: Inventory, kg: number): Load[] {
  return enumerateCombos(inventory)
    .filter((combo) => Math.abs(combo.kg - kg) < 0.001)
    .sort((a, b) => a.count - b.count)
    .map(comboToLoad);
}

function plateCount(load: Load): number {
  return Object.values(load.plates).reduce((sum, count) => sum + count, 0);
}

function samePlates(a: Load, b: Load): boolean {
  const ids = new Set([...Object.keys(a.plates), ...Object.keys(b.plates)]);
  for (const id of ids) {
    if ((a.plates[id] ?? 0) !== (b.plates[id] ?? 0)) return false;
  }
  return true;
}

export interface PlateTarget {
  kg: number;
  preferred?: Load;
}

interface KitScore {
  plates: number;
  types: number;
  onBar: number;
  preferredHits: number;
}

function scoreKit(inventory: Inventory, loads: Load[], targets: PlateTarget[]): KitScore {
  const maxCounts = inventory.plates.map((plate) =>
    loads.reduce((max, load) => Math.max(max, load.plates[plate.id] ?? 0), 0),
  );
  return {
    plates: maxCounts.reduce((sum, count) => sum + count, 0),
    types: maxCounts.filter((count) => count > 0).length,
    onBar: loads.reduce((sum, load) => sum + plateCount(load), 0),
    preferredHits: loads.filter((load, index) => targets[index].preferred && samePlates(load, targets[index].preferred!)).length,
  };
}

function betterKit(next: KitScore, current: KitScore | null): boolean {
  if (!current) return true;
  if (next.plates !== current.plates) return next.plates < current.plates;
  if (next.types !== current.types) return next.types < current.types;
  if (next.onBar !== current.onBar) return next.onBar < current.onBar;
  return next.preferredHits > current.preferredHits;
}

export function packLoads(inventory: Inventory, targets: PlateTarget[]): Load[] {
  if (!targets.length) return [];
  const options = targets.map((target) => {
    const matches = loadsForKg(inventory, target.kg);
    return matches.length ? matches : [nearestLoad(inventory, target.kg)];
  });

  let bestLoads: Load[] | null = null;
  let bestScore: KitScore | null = null;
  let visits = 0;
  const visitLimit = 20000;

  const search = (index: number, chosen: Load[]): void => {
    if (visits > visitLimit) return;
    visits += 1;
    if (bestScore) {
      const partial = scoreKit(inventory, chosen, targets);
      if (partial.plates > bestScore.plates) return;
      if (partial.plates === bestScore.plates && partial.types > bestScore.types) return;
    }
    if (index === options.length) {
      const score = scoreKit(inventory, chosen, targets);
      if (betterKit(score, bestScore)) {
        bestScore = score;
        bestLoads = chosen.map(cloneLoad);
      }
      return;
    }
    for (const load of options[index]) {
      chosen.push(load);
      search(index + 1, chosen);
      chosen.pop();
    }
  };

  search(0, []);
  if (bestLoads) return bestLoads;

  const greedy: Load[] = [];
  for (let index = 0; index < options.length; index += 1) {
    let chosen = options[index][0];
    let chosenScore: KitScore | null = null;
    for (const load of options[index]) {
      const score = scoreKit(inventory, [...greedy, load], targets.slice(0, index + 1));
      if (betterKit(score, chosenScore)) {
        chosen = load;
        chosenScore = score;
      }
    }
    greedy.push(chosen);
  }
  return greedy;
}

export function stationKit(inventory: Inventory, loads: Load[]): Load {
  const plates: Record<string, number> = {};
  for (const plate of inventory.plates) {
    const count = loads.reduce((max, load) => Math.max(max, load.plates[plate.id] ?? 0), 0);
    if (count > 0) plates[plate.id] = count;
  }
  return loadFromPlates(inventory, plates);
}

export function nearestLoad(inventory: Inventory, targetKg: number): Load {
  const options = combinations(inventory);
  let best = options[0];
  for (const option of options) {
    if (Math.abs(option.kg - targetKg) < Math.abs(best.kg - targetKg)) {
      best = option;
    }
  }
  return { plates: { ...best.plates }, kg: best.kg };
}

export function stepLoad(inventory: Inventory, current: Load, direction: 1 | -1): Load {
  const options = combinations(inventory);
  if (direction > 0) {
    const next = options.find((option) => option.kg > current.kg + 0.001);
    return next ? { plates: { ...next.plates }, kg: next.kg } : cloneLoad(current);
  }
  const previous = [...options].reverse().find((option) => option.kg < current.kg - 0.001);
  return previous ? { plates: { ...previous.plates }, kg: previous.kg } : cloneLoad(current);
}

export function adjustPlate(inventory: Inventory, load: Load, plate: Plate, delta: number): Load {
  const next = { ...load.plates };
  const maxCount = plate.maxCount ?? Number.POSITIVE_INFINITY;
  const count = Math.min(maxCount, Math.max(0, (next[plate.id] ?? 0) + delta));
  if (count === 0) delete next[plate.id];
  else next[plate.id] = count;
  return loadFromPlates(inventory, next);
}

export function defaultGymLoad(inventory: Inventory): Load {
  return loadFromPlates(inventory, {});
}
