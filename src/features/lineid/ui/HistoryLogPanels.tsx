import { useState } from "react";
import type { AnalysisSnapshot, InspectorTarget, LidLogEntry } from "../model/types";
import { statusLabel, verdictLabel } from "../lib/match";

const KIND_META: Record<LidLogEntry["kind"], { label: string; cls: string }> = {
  identified: { label: "已识别", cls: "lid-log-identified" },
  mixed: { label: "仍有混合", cls: "lid-log-mixed" },
  coverage: { label: "覆盖不足", cls: "lid-log-coverage" },
  system: { label: "表/系统", cls: "lid-log-system" },
};

export function HistoryPanel({
  snapshots,
  onOpen,
  onCheckpoint,
}: {
  snapshots: AnalysisSnapshot[];
  onOpen: (snapshot: AnalysisSnapshot) => void;
  onCheckpoint: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <section className="lid-card lid-history" data-testid="history-panel">
      <div className="lid-card-head">
        <h2>
          判断版本历史 <span>旧依据不可改写</span>
        </h2>
      </div>
      <div className="lid-checkpoint">
        <input
          type="text"
          placeholder="为本轮判断写一句依据说明，存档为新版本"
          aria-label="存档原因"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <button
          onClick={() => {
            onCheckpoint(reason.trim());
            setReason("");
          }}
          data-testid="checkpoint-button"
        >
          保存当前版本
        </button>
      </div>
      <ol className="lid-snapshot-list">
        {snapshots.slice().reverse().map((snapshot) => (
          <li key={snapshot.id} className="lid-snapshot-item">
            <div className="lid-snapshot-top">
              <strong>{snapshot.title}</strong>
              <span className={`lid-badge lid-overall-badge-${snapshot.overall}`}>{statusLabel(snapshot.overall)}</span>
            </div>
            <p className="lid-snapshot-reason">{snapshot.reason}</p>
            <p className="lid-snapshot-meta mono">
              T+{snapshot.clock}s · {snapshot.observationIds.length} 条观测 · {snapshot.catalog.length} 行线表 ·{" "}
              {snapshot.result.hypotheses.length} 个假设
            </p>
            <button className="lid-snapshot-open" onClick={() => onOpen(snapshot)} data-testid={`open-snapshot-${snapshot.seq}`}>
              查看当时判断依据
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function LineLogPanel({
  logs,
  onTarget,
  onDownload,
}: {
  logs: LidLogEntry[];
  onTarget: (target: InspectorTarget) => void;
  onDownload: () => void;
}) {
  const [filter, setFilter] = useState<"all" | LidLogEntry["kind"]>("all");
  const visible = logs.filter((entry) => filter === "all" || entry.kind === filter);
  const chips: { id: "all" | LidLogEntry["kind"]; label: string }[] = [
    { id: "all", label: "全部" },
    { id: "identified", label: "已识别" },
    { id: "mixed", label: "仍有混合" },
    { id: "coverage", label: "覆盖不足" },
  ];
  return (
    <section className="lid-card lid-log-panel" data-testid="line-log-panel">
      <div className="lid-card-head">
        <h2>
          分析日志 <span>按结论状态分类</span>
        </h2>
        <button className="subtle" onClick={onDownload} data-testid="download-line-log">
          下载
        </button>
      </div>
      <div className="lid-filter-chips lid-log-chips">
        {chips.map((chip) => (
          <button key={chip.id} aria-pressed={filter === chip.id} onClick={() => setFilter(chip.id)} data-testid={`log-filter-${chip.id}`}>
            {chip.label}
          </button>
        ))}
      </div>
      <ol className="lid-log-list">
        {visible
          .slice()
          .reverse()
          .map((entry) => {
            const meta = KIND_META[entry.kind];
            return (
              <li key={entry.id} className={meta.cls} data-testid="log-entry">
                <div className="lid-log-meta">
                  <span className="mono">T+{entry.time}s</span>
                  <span className={`lid-log-kind lid-log-kind-${entry.kind}`}>{meta.label}</span>
                </div>
                <p>{entry.text}</p>
                {entry.target && (
                  <button className="lid-log-recheck" onClick={() => onTarget(entry.target!)} data-testid="log-recheck">
                    点此回查实际频段与过滤前读数 →
                  </button>
                )}
              </li>
            );
          })}
      </ol>
    </section>
  );
}

export function SnapshotModal({
  snapshot,
  onClose,
  onInspect,
}: {
  snapshot: AnalysisSnapshot;
  onClose: () => void;
  onInspect: (target: InspectorTarget) => void;
}) {
  return (
    <div className="lid-modal-backdrop" onClick={onClose} data-testid="snapshot-backdrop">
      <div className="lid-modal lid-snapshot-modal" role="dialog" aria-modal="true" aria-label={snapshot.title} onClick={(event) => event.stopPropagation()} data-testid="snapshot-modal">
        <header className="lid-modal-head">
          <div>
            <h2>{snapshot.title} · 原判断依据（冻结）</h2>
            <p className="lid-inspector-explain">
              更新原因：{snapshot.reason}
            </p>
          </div>
          <button className="lid-modal-close" onClick={onClose} aria-label="关闭历史版本">
            ✕
          </button>
        </header>
        <div className="lid-snapshot-body">
          <div className={`lid-overall lid-overall-${snapshot.overall}`}>
            <span className="lid-overall-label">{statusLabel(snapshot.overall)}</span>
            <p>{snapshot.result.overallText}</p>
          </div>
          <h3>当时观测频段</h3>
          <ul className="lid-snap-bands">
            {snapshot.result.coverage.map((cov) => (
              <li key={cov.observationId} className="mono">
                {cov.label}：{cov.loMHz.toFixed(1)}–{cov.hiMHz.toFixed(1)} MHz（
                {(cov.loMHz / 1000).toFixed(3)}–{(cov.hiMHz / 1000).toFixed(3)} GHz）· {cov.channels} 格 × {cov.rowCount} 行 · 3σ={cov.ul3.toFixed(2)}
              </li>
            ))}
          </ul>
          <h3>当时候选假设与逐条证据</h3>
          {snapshot.result.hypotheses.map((h) => (
            <div key={h.id} className={`lid-snap-hyp lid-verdict-${h.verdict}`}>
              <div className="lid-snap-hyp-head">
                <strong>{h.comboName}</strong>
                <span className={`lid-badge lid-badge-${h.verdict}`}>{verdictLabel(h.verdict)}</span>
                <span className="mono">
                  z={h.z.toFixed(6)} · 匹配 {h.matchedCount} · 矛盾 {h.contradictionCount} · 遮蔽 {h.maskedCount} · 带外 {h.uncoveredCount}
                </span>
              </div>
              <p className="lid-snap-reason">{h.verdictReason}</p>
              <div className="lid-snap-evidences">
                {h.predictions.map((p) => (
                  <button
                    key={p.key}
                    className={`lid-snap-ev lid-status-${p.status}`}
                    onClick={() => onInspect({ kind: "prediction", evidenceKey: p.key, resultSnapshotId: snapshot.id })}
                    title={p.note}
                  >
                    <span className="lid-status-tag" style={{ color: p.status === "matched" ? "#8fd6a8" : p.status === "missing-contradiction" ? "#f38b7a" : "#9baac0" }}>
                      {p.status}
                    </span>
                    {p.molecule} {p.transitionLabel} @ {p.predictedMHz.toFixed(1)}
                    {p.matchedFrequencyMHz !== undefined ? ` → 实测 ${p.matchedFrequencyMHz.toFixed(1)}` : ""}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
