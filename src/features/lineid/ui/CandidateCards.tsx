import type { Hypothesis, MatchResult } from "../model/types";
import { formatGHz, formatZ, lineLabel } from "../model/types";
import { verdictLabel } from "../lib/match";

function VerdictBadge({ verdict }: { verdict: Hypothesis["verdict"] }) {
  return <span className={`lid-badge lid-badge-${verdict}`}>{verdictLabel(verdict)}</span>;
}

export function CandidateCards({
  result,
  selectedCombo,
  onSelect,
  onAnchorChange,
  onInspectLine,
  onShowEvidence,
}: {
  result: MatchResult;
  selectedCombo: string;
  onSelect: (comboId: string) => void;
  onAnchorChange: (comboId: string, lineId: string) => void;
  onInspectLine: (lineId: string) => void;
  onShowEvidence: () => void;
}) {
  return (
    <div className="lid-cards" data-testid="candidate-cards">
      {result.hypotheses.map((h) => {
        const selected = h.comboId === selectedCombo;
        const anchorLine = result.lines.find((line) => line.id === h.anchorLineId);
        return (
          <article
            key={h.id}
            className={`lid-card lid-hyp-card lid-verdict-${h.verdict}${selected ? " lid-selected" : ""}`}
            onClick={() => onSelect(h.comboId)}
            data-testid={`candidate-${h.comboId}`}
          >
            <div className="lid-hyp-head">
              <div>
                <h3>{h.comboName}</h3>
                <p className="lid-hyp-anchor">
                  锚线 {h.anchorRestMHz.toFixed(3)} MHz → 实测 {h.anchorFrequencyMHz.toFixed(2)} MHz（
                  {formatGHz(h.anchorFrequencyMHz, 4)} GHz）· 峰高 {h.anchorPeak.toFixed(2)}
                </p>
              </div>
              <VerdictBadge verdict={h.verdict} />
            </div>

            <div className="lid-z-grid">
              <div>
                <span className="lid-z-label">相容红移 z（点估计）</span>
                <strong className="mono">{formatZ(h.z)}</strong>
                <span className="lid-z-v">v ≈ {h.vKms.toFixed(0)} km/s</span>
              </div>
              <div>
                <span className="lid-z-label">全部配对相交后的 z 范围</span>
                <strong className="mono lid-z-range">
                  [{(h.zLow * 1e3).toFixed(3)}, {(h.zHigh * 1e3).toFixed(3)}] ×10⁻³
                </strong>
                <span className="lid-z-v">
                  v ∈ [{h.vLowKms.toFixed(0)}, {h.vHighKms.toFixed(0)}] km/s
                </span>
              </div>
            </div>

            <div className="lid-stat-chips">
              <span className="lid-chip lid-chip-match">匹配 {h.matchedCount}</span>
              <span className={`lid-chip ${h.contradictionCount ? "lid-chip-bad" : ""}`}>
                缺线矛盾 {h.contradictionCount}
              </span>
              <span className="lid-chip lid-chip-mask">干扰遮蔽 {h.maskedCount}</span>
              <span className="lid-chip lid-chip-out">带外未覆盖 {h.uncoveredCount}</span>
              {h.ratioMismatchCount > 0 && <span className="lid-chip lid-chip-warn">强度比异常 {h.ratioMismatchCount}</span>}
            </div>

            <p className="lid-verdict-reason">{h.verdictReason}</p>

            <div className="lid-hyp-actions" onClick={(event) => event.stopPropagation()}>
              <label className="lid-anchor-select">
                更换锚线
                <select
                  aria-label={`${h.comboName} 锚线选择`}
                  value={h.anchorLineId}
                  onChange={(event) => onAnchorChange(h.comboId, event.target.value)}
                >
                  {result.molecularLines.map((line) => (
                    <option key={line.id} value={line.id}>
                      {lineLabel(line)} · {line.frequencyMHz.toFixed(2)} MHz · 峰 {line.peak.toFixed(2)}
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={() => anchorLine && onInspectLine(anchorLine.id)}>回查锚线读数</button>
              <button className="primary" aria-pressed={selected} onClick={onShowEvidence}>
                {selected ? "查看下方证据表" : "聚焦该组合证据"}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
