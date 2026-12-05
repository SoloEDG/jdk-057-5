import { useState } from "react";
import { useLineId } from "./useLineId";
import { SpectrumChart } from "./ui/SpectrumChart";
import { CandidateCards } from "./ui/CandidateCards";
import { EvidenceTable } from "./ui/EvidenceTable";
import { AttributionPanel } from "./ui/AttributionPanel";
import { CatalogPanel } from "./ui/CatalogPanel";
import { SupplementPanel } from "./ui/SupplementPanel";
import { HistoryPanel, LineLogPanel, SnapshotModal } from "./ui/HistoryLogPanels";
import { ReadingInspector } from "./ui/ReadingInspector";
import { statusLabel } from "./lib/match";
import type { InspectorTarget } from "./model/types";

function downloadLineLog(logs: ReturnType<typeof useLineId>["logs"], snapshots: ReturnType<typeof useLineId>["snapshots"]) {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    logs,
    snapshots: snapshots.map((snapshot) => ({
      id: snapshot.id,
      seq: snapshot.seq,
      title: snapshot.title,
      reason: snapshot.reason,
      clock: snapshot.clock,
      overall: snapshot.overall,
      result: snapshot.result,
    })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "lineid-identification-history.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function LineIdWorkbench({ onOpenRadio }: { onOpenRadio?: () => void }) {
  const api = useLineId();
  const [selectedCombo, setSelectedCombo] = useState("combo-a");
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);
  const [snapshotView, setSnapshotView] = useState<ReturnType<typeof useLineId>["snapshots"][number] | null>(null);

  const activeHypothesis =
    api.result.hypotheses.find((h) => h.comboId === selectedCombo) ?? api.result.hypotheses[0];
  const effectiveCombo = activeHypothesis?.comboId ?? selectedCombo;

  const inspectorSnapshotId =
    inspector && "resultSnapshotId" in inspector ? inspector.resultSnapshotId : undefined;
  const inspectSnapshot = inspectorSnapshotId
    ? api.snapshots.find((snapshot) => snapshot.id === inspectorSnapshotId)
    : undefined;
  const inspectResult = inspectSnapshot?.result ?? api.result;
  const inspectFilter = inspectSnapshot?.filter ?? api.filter;
  const inspectRfi = inspectSnapshot?.rfi ?? api.rfi;

  return (
    <div className="lid-app" data-testid="lineid-workbench">
      <header className="lid-header">
        <div className="lid-title-block">
          <span className="eyebrow">SPECTRAL-LINE REDSHIFT JOINT IDENTIFICATION</span>
          <h1>
            谱线红移联合证认台 <span>窄频段多条谱线 · 同一团气体？</span>
          </h1>
        </div>
        <div className="lid-header-actions">
          <button
            onClick={() => document.getElementById("lid-tables")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            data-testid="goto-catalog"
          >
            编辑跃迁线表
          </button>
          <button onClick={api.resetScenario} data-testid="lid-reset">
            重置场景
          </button>
          {onOpenRadio && (
            <button className="primary" onClick={onOpenRadio} data-testid="open-radio-game">
              切换到巡天搜寻游戏
            </button>
          )}
        </div>
      </header>

      <div className={`lid-banner lid-banner-${api.result.overall}`} data-testid="overall-banner">
        <span className={`lid-banner-status lid-overall-badge-${api.result.overall}`}>
          {statusLabel(api.result.overall)}
        </span>
        <p>{api.result.overallText}</p>
      </div>

      <main className="lid-layout">
        <div className="lid-center">
          <section className="lid-card lid-chart-card">
            <div className="lid-card-head lid-chart-head">
              <h2>
                联合频谱与预测标记 <span>实际频段坐标 · 点击标记回查读数</span>
              </h2>
              <div className="lid-filter-bar" aria-label="过滤与检出设置">
                <label className="lid-filter-control">
                  平滑 <output>{api.filter.smooth} 格</output>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={1}
                    value={api.filter.smooth}
                    aria-label="平滑半径"
                    onChange={(event) => api.patchFilter({ smooth: Number(event.target.value) })}
                  />
                </label>
                <label className="lid-filter-control">
                  峰高门槛 <output>{api.filter.threshold.toFixed(2)}</output>
                  <input
                    type="range"
                    min={0.15}
                    max={0.8}
                    step={0.01}
                    value={api.filter.threshold}
                    aria-label="候选峰高度门槛"
                    onChange={(event) => api.patchFilter({ threshold: Number(event.target.value) })}
                  />
                </label>
                <label className="check lid-notch-check">
                  <input
                    type="checkbox"
                    checked={api.filter.notch}
                    aria-label="启用已知干扰陷波"
                    onChange={(event) => api.patchFilter({ notch: event.target.checked })}
                  />
                  干扰陷波
                </label>
              </div>
            </div>
            <SpectrumChart
              result={api.result}
              observations={api.observations}
              filter={api.filter}
              rfi={api.rfi}
              selectedCombo={effectiveCombo}
              onInspect={setInspector}
            />
          </section>

          <CandidateCards
            result={api.result}
            selectedCombo={effectiveCombo}
            onSelect={setSelectedCombo}
            onAnchorChange={api.setAnchorChoice}
            onInspectLine={(lineId) => setInspector({ kind: "line", lineId })}
            onShowEvidence={() =>
              document.getElementById("lid-evidence-table")?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          />

          {activeHypothesis && <EvidenceTable hypothesis={activeHypothesis} onInspect={setInspector} />}

          <AttributionPanel result={api.result} onInspectLine={(lineId) => setInspector({ kind: "line", lineId })} />
        </div>

        <aside className="lid-right">
          <SupplementPanel api={api} />
          <HistoryPanel snapshots={api.snapshots} onOpen={setSnapshotView} onCheckpoint={api.checkpoint} />
          <LineLogPanel
            logs={api.logs}
            onTarget={setInspector}
            onDownload={() => downloadLineLog(api.logs, api.snapshots)}
          />
        </aside>
      </main>

      <div id="lid-tables" className="lid-tables-anchor">
        <CatalogPanel api={api} onInspectObservation={(observationId) => setInspector({ kind: "observation", observationId })} />
      </div>

      {snapshotView && (
        <SnapshotModal
          snapshot={snapshotView}
          onClose={() => setSnapshotView(null)}
          onInspect={(target) => {
            setSnapshotView(null);
            setInspector(target);
          }}
        />
      )}

      {inspector && (
        <ReadingInspector
          target={inspector}
          result={inspectResult}
          observations={api.observations}
          filter={inspectFilter}
          rfi={inspectRfi}
          onClose={() => setInspector(null)}
        />
      )}
    </div>
  );
}
