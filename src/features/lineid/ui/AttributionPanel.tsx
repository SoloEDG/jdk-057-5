import type { InspectorTarget, MatchResult } from "../model/types";
import { lineLabel } from "../model/types";
import { verdictLabel } from "../lib/match";

export function AttributionPanel({
  result,
  onInspectLine,
}: {
  result: MatchResult;
  onInspectLine: (lineId: string) => void;
}) {
  const hypothesisById = new Map(result.hypotheses.map((h) => [h.id, h]));
  const obsLabel = new Map(result.coverage.map((c) => [c.observationId, c.label]));

  return (
    <section className="lid-card lid-attribution" data-testid="attribution-panel">
      <div className="lid-card-head">
        <h2>
          全部谱线归属与混合来源 <span>联合匹配后每条线的候选来源；点击行回查读数</span>
        </h2>
      </div>

      <div className="lid-mixed-box" data-testid="mixed-summary">
        <div className={`lid-overall lid-overall-${result.overall}`}>
          <span className="lid-overall-label">
            总体判定 · {result.overall === "identified" ? "已识别" : result.overall === "mixed" ? "仍有混合" : "覆盖不足"}
          </span>
          <p>{result.overallText}</p>
        </div>
        <div className="lid-components">
          {result.mixed.components.map((component) => (
            <div key={component.comboId} className={`lid-component lid-component-${component.verdict}`}>
              <div className="lid-component-head">
                <strong>{component.comboName}</strong>
                <span className={`lid-badge lid-badge-${component.verdict}`}>{verdictLabel(component.verdict)}</span>
              </div>
              <p className="mono">
                z = {component.z.toFixed(6)}（[{component.zLow.toFixed(6)}, {component.zHigh.toFixed(6)}]）· v ≈ {component.vKms.toFixed(0)} km/s
              </p>
              <p className="lid-component-lines">
                归属谱线：
                {component.lineIds.map((id) => {
                  const line = result.lines.find((item) => item.id === id);
                  return (
                    <button
                      key={id}
                      className="lid-line-pill"
                      onClick={() => onInspectLine(id)}
                      title={`回查 ${line?.frequencyMHz.toFixed(2)} MHz 读数`}
                    >
                      {line ? lineLabel(line) : id} · {line?.frequencyMHz.toFixed(1)}
                    </button>
                  );
                })}
              </p>
            </div>
          ))}
        </div>
        {result.mixed.sharedAnchorLineIds.length > 0 && (
          <p className="lid-shared-callout">
            ⚠ 共用最强线：
            {result.mixed.sharedAnchorLineIds.map((id) => {
              const line = result.lines.find((item) => item.id === id);
              const claimants = result.mixed.claimMap[id] ?? [];
              return (
                <button key={id} className="lid-line-pill lid-line-pill-shared" onClick={() => onInspectLine(id)}>
                  {line ? lineLabel(line) : id} @ {line?.frequencyMHz.toFixed(2)} MHz 被 {claimants.length} 个假设共用
                </button>
              );
            })}
            频率重合本身不能区分组合，须依靠较弱伴线与覆盖位缺线裁决。
          </p>
        )}
      </div>

      <div className="lid-table-scroll">
        <table className="lid-table">
          <thead>
            <tr>
              <th>谱线</th>
              <th className="num">频率 MHz</th>
              <th className="num">峰高 / SNR</th>
              <th>主要来源频段</th>
              <th>归属假设</th>
              <th>干扰标记</th>
            </tr>
          </thead>
          <tbody>
            {result.lines.map((line) => {
              const claimants = result.mixed.claimMap[line.id] ?? [];
              return (
                <tr
                  key={line.id}
                  className={line.isRfi ? "lid-row-rfi" : ""}
                  onClick={() => onInspectLine(line.id)}
                  data-testid="attribution-row"
                >
                  <td>
                    <strong className="mono">{lineLabel(line)}</strong>
                  </td>
                  <td className="num mono">{line.frequencyMHz.toFixed(3)}</td>
                  <td className="num mono">
                    {line.peak.toFixed(2)} / {line.snr.toFixed(1)}σ
                  </td>
                  <td className="lid-muted">{obsLabel.get(line.observationId) ?? line.observationId}</td>
                  <td>
                    {claimants.length ? (
                      claimants.map((hid) => {
                        const h = hypothesisById.get(hid);
                        if (!h) return null;
                        return (
                          <span key={hid} className={`lid-claim lid-claim-${h.verdict}`}>
                            {h.comboName.split(" · ")[0]} · {verdictLabel(h.verdict)}
                          </span>
                        );
                      })
                    ) : (
                      <span className="lid-muted">无假设声称（可能为未归属来源或噪声峰）</span>
                    )}
                  </td>
                  <td>{line.isRfi ? <span className="lid-status-tag" style={{ color: "#f3aa99", borderColor: "#f3aa9966" }}>已知干扰峰</span> : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function openLineTarget(lineId: string): InspectorTarget {
  return { kind: "line", lineId };
}
