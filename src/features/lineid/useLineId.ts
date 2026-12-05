import { useMemo, useState } from "react";
import type {
  AnalysisSnapshot,
  InspectorTarget,
  LidFilter,
  LidLogEntry,
  LineObservation,
  Transition,
  InterferenceLine,
} from "./model/types";
import {
  ANCHOR_HINTS,
  createInitialObservation,
  DEFAULT_CATALOG,
  DEFAULT_RFI,
  synthesizeObservation,
} from "./model/scenario";
import { analyzeLineId, summarizeUpdate, statusLabel } from "./lib/match";
import { loadCatalog, loadRfi, resetTables, saveCatalog, saveRfi } from "./lib/storage";

export const DEFAULT_FILTER: LidFilter = { smooth: 0, notch: true, threshold: 0.3 };

function cloneCatalog(catalog: Transition[]): Transition[] {
  return catalog.map((row) => ({ ...row }));
}
function cloneRfi(rfi: InterferenceLine[]): InterferenceLine[] {
  return rfi.map((row) => ({ ...row }));
}

function seedLogs(snapshotId: string): LidLogEntry[] {
  return [
    {
      id: "log-seed-coverage-1",
      time: 0,
      kind: "coverage",
      text:
        "初始窄带 B1 覆盖 86.800–90.200 GHz（1024 频格 × 6 积分行）：检出 D0–D3 四条分子峰，另有 88.720 GHz 已知地面载波 RFI-1（掩蔽 ±18 MHz）。带外预测一律不计缺线。",
    },
    {
      id: "log-seed-identified-1",
      time: 1,
      kind: "identified",
      text:
        "联合匹配 v1：组合 A 以 HCO⁺(1–0) 锚定最强线 D0，z≈0.00777（v≈2330 km/s）；HCN→D1、HNC→D2 的频率与相对强度比均落在可编辑表允许范围；CH₃OH 预测位落入 RFI-1 掩蔽区，按“一条线被已知干扰遮住”处理。",
      snapshotId,
    },
    {
      id: "log-seed-mixed-1",
      time: 2,
      kind: "mixed",
      text:
        "组合 B 以 HCN(1–0) 共用 D0（z≈0.00148），其 HCO⁺ 伴线恰好吻合 D3（比 0.14）；但 HN¹³C 预测 86961.9 MHz 位于已覆盖频段且无峰：预测峰高 ≥0.55，3σ 上限 0.21 → 缺线证据排除 B。D3 同时与组合 C 的 CS(2–1) 锚线（z≈0.1002）重合，其伴线全在带外，仍有混合。",
      snapshotId,
      target: { kind: "prediction", evidenceKey: "combo-b:b-hn13c", resultSnapshotId: snapshotId },
    },
    {
      id: "log-seed-coverage-2",
      time: 3,
      kind: "coverage",
      text:
        "覆盖不足清单：A 的 CS@97225、N₂H⁺@92455、SiO@86177、HN¹³C@86419 与 B 的 SiO@86718（距 B1 下沿仅 82 MHz）、HNC@90529 均在带外或边缘；带外没有拍到不等于没有发射，可一键补拍。",
    },
  ];
}

interface InitialState {
  catalog: Transition[];
  rfi: InterferenceLine[];
  observations: LineObservation[];
  logs: LidLogEntry[];
  snapshots: AnalysisSnapshot[];
  clock: number;
}

function buildInitialState(): InitialState {
  const catalog = loadCatalog();
  const rfi = loadRfi();
  const filter = DEFAULT_FILTER;
  const observations = [createInitialObservation()];
  const result = analyzeLineId({
    catalog,
    rfi,
    filter,
    observations,
    anchorHints: ANCHOR_HINTS,
  });
  const snapshotId = "snap-v1";
  const snapshot: AnalysisSnapshot = {
    id: snapshotId,
    seq: 1,
    title: "判断版本 v1 · 初始窄带联合匹配",
    reason: "在初始窄带 B1 上对全部可用谱线做首次联合匹配；此版本依据被完整保留。",
    clock: 0,
    observationIds: observations.map((o) => o.id),
    catalog: cloneCatalog(catalog),
    rfi: cloneRfi(rfi),
    filter: { ...filter },
    result,
    overall: result.overall,
  };
  return {
    catalog,
    rfi,
    observations,
    logs: seedLogs(snapshotId),
    snapshots: [snapshot],
    clock: 4,
  };
}

export interface SupplementRequest {
  label: string;
  band: { centerMHz: number; spanMHz: number; channels: number };
  rows: number;
  reason: string;
  presetId?: string;
}

let idCounter = 0;
function nextId(prefix: string) {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function useLineId() {
  const [initial] = useState<InitialState>(buildInitialState);
  const [catalog, setCatalog] = useState<Transition[]>(initial.catalog);
  const [rfi, setRfi] = useState<InterferenceLine[]>(initial.rfi);
  const [filter, setFilter] = useState<LidFilter>(DEFAULT_FILTER);
  const [observations, setObservations] = useState<LineObservation[]>(initial.observations);
  const [logs, setLogs] = useState<LidLogEntry[]>(initial.logs);
  const [snapshots, setSnapshots] = useState<AnalysisSnapshot[]>(initial.snapshots);
  const [anchorChoices, setAnchorChoices] = useState<Record<string, string>>({});
  const [clock, setClock] = useState(initial.clock);

  const result = useMemo(
    () =>
      analyzeLineId({
        catalog,
        rfi,
        filter,
        observations,
        anchorLineIds: anchorChoices,
        anchorHints: ANCHOR_HINTS,
      }),
    [catalog, rfi, filter, observations, anchorChoices],
  );

  // ---------- 可编辑表 ----------
  function updateCatalog(next: Transition[]) {
    setCatalog(next);
    saveCatalog(next);
  }
  function patchTransition(id: string, patch: Partial<Transition>) {
    updateCatalog(catalog.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }
  function addTransition(row: Omit<Transition, "id" | "builtin">) {
    const withId: Transition = { ...row, id: nextId("t"), builtin: false };
    updateCatalog([...catalog, withId]);
    return withId;
  }
  function removeTransition(id: string) {
    updateCatalog(catalog.filter((row) => row.id !== id));
  }
  function resetCatalogTable() {
    const fresh = DEFAULT_CATALOG.map((row) => ({ ...row }));
    updateCatalog(fresh);
  }

  function updateRfi(next: InterferenceLine[]) {
    setRfi(next);
    saveRfi(next);
  }
  function patchRfi(id: string, patch: Partial<InterferenceLine>) {
    updateRfi(rfi.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }
  function addRfi(row: Omit<InterferenceLine, "id">) {
    updateRfi([...rfi, { ...row, id: nextId("rfi") }]);
  }
  function removeRfi(id: string) {
    updateRfi(rfi.filter((row) => row.id !== id));
  }

  function resetAllTables() {
    resetTables();
    setCatalog(DEFAULT_CATALOG.map((row) => ({ ...row })));
    setRfi(DEFAULT_RFI.map((row) => ({ ...row })));
  }

  // ---------- 过滤与锚线选择 ----------
  function patchFilter(patch: Partial<LidFilter>) {
    setFilter((current) => ({ ...current, ...patch }));
  }
  function setAnchorChoice(comboId: string, lineId: string) {
    setAnchorChoices((current) => ({ ...current, [comboId]: lineId }));
  }

  function appendLogEntries(entries: LidLogEntry[]) {
    setLogs((current) => [...current, ...entries]);
  }

  /** 补观测：生成新读数 → 重算 → 冻结新版本快照（旧版本与依据原样保留）→ 写分类日志 */
  function addSupplement(request: SupplementRequest): AnalysisSnapshot {
    const seq = snapshots.length + 1;
    const obs = synthesizeObservation({
      id: nextId("obs"),
      label: request.label,
      kind: "supplement",
      seq,
      band: request.band,
      rows: request.rows,
      clock,
      reason: request.reason,
    });
    const nextObservations = [...observations, obs];
    const nextResult = analyzeLineId({
      catalog,
      rfi,
      filter,
      observations: nextObservations,
      anchorLineIds: anchorChoices,
      anchorHints: ANCHOR_HINTS,
    });
    const snapshot: AnalysisSnapshot = {
      id: `snap-v${seq}-${obs.id}`,
      seq,
      title: `判断版本 v${seq} · 补观测更新`,
      reason: request.reason,
      clock,
      observationIds: nextObservations.map((o) => o.id),
      catalog: cloneCatalog(catalog),
      rfi: cloneRfi(rfi),
      filter: { ...filter },
      result: nextResult,
      overall: nextResult.overall,
    };
    setObservations(nextObservations);
    setSnapshots((current) => [...current, snapshot]);
    setClock((value) => value + 2);

    const lo = request.band.centerMHz - request.band.spanMHz / 2;
    const hi = request.band.centerMHz + request.band.spanMHz / 2;
    const coverageEntry: LidLogEntry = {
      id: nextId("log-cov"),
      time: clock,
      kind: "coverage",
      text: `新增补观测「${request.label}」：实际频段 ${(lo / 1000).toFixed(4)}–${(hi / 1000).toFixed(4)} GHz，${request.band.channels} 频格 × ${request.rows} 积分行；该频段 3σ 检出上限 ${nextResult.coverage[nextResult.coverage.length - 1]?.ul3.toFixed(2) ?? "—"}。覆盖并集扩展，带外位置仍不判无发射。`,
      snapshotId: snapshot.id,
    };
    const updateEntry: LidLogEntry = {
      id: nextId("log-upd"),
      time: clock + 1,
      kind: nextResult.overall,
      text: `补观测更新（原因：${request.reason}）${summarizeUpdate(result, nextResult)} 总体状态：${statusLabel(result.overall)} → ${statusLabel(nextResult.overall)}。原判断依据保留在历史版本 v${snapshots.length} 中。`,
      snapshotId: snapshot.id,
      target:
        nextResult.overall === "identified" &&
        nextResult.hypotheses.find((h) => h.comboId === "combo-c" && h.verdict === "identified")
          ? {
              kind: "prediction",
              evidenceKey: "combo-c:c-13co",
              resultSnapshotId: snapshot.id,
            }
          : undefined,
    };
    appendLogEntries([coverageEntry, updateEntry]);
    return snapshot;
  }

  /** 手动把当前实时判断存为一个版本快照 */
  function checkpoint(reason: string) {
    const seq = snapshots.length + 1;
    const snapshot: AnalysisSnapshot = {
      id: `snap-manual-${Date.now().toString(36)}`,
      seq,
      title: `判断版本 v${seq} · 手动存档`,
      reason: reason || "手动保存当前联合匹配依据。",
      clock,
      observationIds: observations.map((o) => o.id),
      catalog: cloneCatalog(catalog),
      rfi: cloneRfi(rfi),
      filter: { ...filter },
      result,
      overall: result.overall,
    };
    setSnapshots((current) => [...current, snapshot]);
    setClock((value) => value + 1);
    appendLogEntries([
      {
        id: nextId("log-cp"),
        time: clock,
        kind: result.overall,
        text: `保存判断版本 v${seq}：${snapshot.reason}（总体状态：${statusLabel(result.overall)}）。`,
        snapshotId: snapshot.id,
      },
    ]);
    return snapshot;
  }

  /** 重置整个工作台到脚本初始状态（保留已下载日志无关） */
  function resetScenario() {
    resetTables();
    const freshCatalog = DEFAULT_CATALOG.map((row) => ({ ...row }));
    const freshRfi = DEFAULT_RFI.map((row) => ({ ...row }));
    const freshObs = [createInitialObservation()];
    const freshResult = analyzeLineId({
      catalog: freshCatalog,
      rfi: freshRfi,
      filter: DEFAULT_FILTER,
      observations: freshObs,
      anchorHints: ANCHOR_HINTS,
    });
    const snapshot: AnalysisSnapshot = {
      id: "snap-v1",
      seq: 1,
      title: "判断版本 v1 · 初始窄带联合匹配",
      reason: "在初始窄带 B1 上对全部可用谱线做首次联合匹配；此版本依据被完整保留。",
      clock: 0,
      observationIds: freshObs.map((o) => o.id),
      catalog: cloneCatalog(freshCatalog),
      rfi: cloneRfi(freshRfi),
      filter: { ...DEFAULT_FILTER },
      result: freshResult,
      overall: freshResult.overall,
    };
    setCatalog(freshCatalog);
    setRfi(freshRfi);
    setFilter(DEFAULT_FILTER);
    setObservations(freshObs);
    setAnchorChoices({});
    setSnapshots([snapshot]);
    setLogs(seedLogs("snap-v1"));
    setClock(4);
  }

  return {
    catalog,
    rfi,
    filter,
    observations,
    logs,
    snapshots,
    anchorChoices,
    result,
    clock,
    patchFilter,
    setAnchorChoice,
    patchTransition,
    addTransition,
    removeTransition,
    resetCatalogTable,
    patchRfi,
    addRfi,
    removeRfi,
    resetAllTables,
    addSupplement,
    checkpoint,
    resetScenario,
  };
}

export type LineIdApi = ReturnType<typeof useLineId>;
export type { InspectorTarget };
