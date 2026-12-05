import type { InterferenceLine, Transition } from "../model/types";
import { DEFAULT_CATALOG, DEFAULT_RFI } from "../model/scenario";

const CATALOG_KEY = "lineid-catalog-v1";
const RFI_KEY = "lineid-rfi-v1";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 存储不可用时仅保留会话内状态
  }
}

export function loadCatalog(): Transition[] {
  const stored = read<Transition[] | null>(CATALOG_KEY, null);
  if (!Array.isArray(stored) || stored.length === 0) return DEFAULT_CATALOG.map((row) => ({ ...row }));
  // 合并：保留用户编辑，同时补齐后续版本新增的内置行
  const knownIds = new Set(stored.map((row) => row.id));
  const missing = DEFAULT_CATALOG.filter((row) => !knownIds.has(row.id)).map((row) => ({ ...row }));
  return [...stored, ...missing];
}

export function saveCatalog(catalog: Transition[]) {
  write(CATALOG_KEY, catalog);
}

export function loadRfi(): InterferenceLine[] {
  const stored = read<InterferenceLine[] | null>(RFI_KEY, null);
  if (!Array.isArray(stored) || stored.length === 0) return DEFAULT_RFI.map((row) => ({ ...row }));
  return stored;
}

export function saveRfi(rfi: InterferenceLine[]) {
  write(RFI_KEY, rfi);
}

export function resetTables() {
  try {
    localStorage.removeItem(CATALOG_KEY);
    localStorage.removeItem(RFI_KEY);
  } catch {
    // ignore
  }
}
