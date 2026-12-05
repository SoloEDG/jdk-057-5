import { useState } from "react";
import type { Hypothesis, InspectorTarget, PredStatus } from "../model/types";
import { statusColor } from "./SpectrumChart";

const STATUS_LABEL: Record<PredStatus, string> = {
  matched: "匹配",
  "ratio-mismatch": "强度比越界",
  masked: "干扰遮蔽",
  uncovered: "带外未覆盖",
  "missing-contradiction": "缺线矛盾",
  "missing-consistent": "弱于上限",
  "missing-marginal": "上限交叠",
};

const FILTERS: { id: string; label: string; match: (s: PredStatus) => boolean }[] = [
  { id: "all", label: "全部", match: () => true },
  { id: "evidence", label: "需裁决", match: (s) => s === "missing-contradiction" || s === "ratio-mismatch" || s === "missing-marginal" },
  { id: "match", label: "匹配", match: (s) => s === "matched" },
  { id: "masked", label: "遮蔽", match: (s) => s === "masked" },
  { id: "out", label: "带外", match: (s) => s === "uncovered" },
];

export function EvidenceTable({
  hypothesis,
  onInspect,
}: {
  hypothesis: Hypothesis;
  onInspect: (target: InspectorTarget) => void;
}) {
  const [filter, setFilter] = useState("all");
  const activeFilter = FILTERS.find((item) => item.id === filter) ?? FILTERS[0];
  const rows = hypothesis.predictions.filter((p) => activeFilter.match(p.status));

  return (
    <section className="lid-card lid-evidence" id="lid-evidence-table" data-testid="evidence-table">
      <div className="lid-card-head">
        <h2>
          联合匹配证据 · {hypothesis.comboName}
          <span>全部跃迁逐条裁决，点击行回查实际频段与过滤前读数</span>
        </h2>
        <div className="lid-filter-chips" role="tablist" aria-label="证据筛选">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              data-testid={`evidence-filter-${item.id}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="lid-table-scroll">
        <table className="lid-table lid-evidence-table-inner">
          <thead>
            <tr>
              <th>裁决</th>
              <th>跃迁</th>
              <th className="num">静止频率 MHz</th>
              <th className="num">预测频率 MHz</th>
              <th className="num">实测 / 差值</th>
              <th className="num">强度比（允许范围）</th>
              <th className="num">3σ 上限 / 覆盖频段</th>
              <th>解释</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr
                key={p.key}
                className={`lid-ev-row lid-status-${p.status}`}
                onClick={() => onInspect({ kind: "prediction", evidenceKey: p.key })}
                data-testid={`evidence-row-${p.status}`}
              >
                <td>
                  <span className="lid-status-tag" style={{ color: statusColor(p.status), borderColor: `${statusColor(p.status)}66`, background: `${statusColor(p.status)}14` }}>
                    {STATUS_LABEL[p.status]}
                  </span>
                </td>
                <td>
                  <strong>{p.molecule}</strong>
                  <span className="lid-transition-label">{p.transitionLabel}</span>
                </td>
                <td className="num mono">{p.restMHz.toFixed(3)}</td>
                <td className="num mono">
                  {p.predictedMHz.toFixed(2)}
                  <span className="lid-z-sub">z={p.z.toFixed(5)}</span>
                </td>
                <td className="num mono">
                  {p.matchedFrequencyMHz !== undefined ? (
                    <>
                      {p.matchedFrequencyMHz.toFixed(2)}
                      <span className="lid-z-sub">Δ {p.deltaMHz?.toFixed(1)} MHz</span>
                    </>
                  ) : p.coverBand ? (
                    <span className="lid-muted">无峰</span>
                  ) : (
                    <span className="lid-muted">未拍</span>
                  )}
                </td>
                <td className="num mono">
                  {p.measuredRatio !== undefined ? (
                    <>
                      <span className={p.status === "matched" ? "success" : "warning"}>
                        {p.measuredRatio.toFixed(2)}
                      </span>
                      <span className="lid-z-sub">
                        [{p.relMin.toFixed(2)}–{p.relMax.toFixed(2)}]
                      </span>
                    </>
                  ) : (
                    <span className="lid-z-sub">
                      预测峰 {p.expectedPeakLow.toFixed(2)}–{p.expectedPeakHigh.toFixed(2)}
                    </span>
                  )}
                </td>
                <td className="num mono">
                  {p.ul3 !== undefined ? (
                    <>
                      {p.ul3.toFixed(2)}
                      <span className="lid-z-sub">
                        {p.coverBand ? `${(p.coverBand[0] / 1000).toFixed(2)}–${(p.coverBand[1] / 1000).toFixed(2)} GHz` : ""}
                      </span>
                    </>
                  ) : (
                    <span className="lid-muted">—</span>
                  )}
                </td>
                <td className="lid-ev-note">{p.note ?? "—"}</td>
                <td>
                  <button
                    className="lid-icon-btn lid-inspect-btn"
                    aria-label={`回查 ${p.molecule} 读数`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onInspect({ kind: "prediction", evidenceKey: p.key });
                    }}
                  >
                    回查
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="lid-note">
        判读规则：落入启用中的已知干扰掩蔽区 → 记为「干扰遮蔽」，允许一条线被遮住；预测位置不在任何观测频段 → 记为「带外未覆盖」，
        <strong>不能把带外没有拍到当成没有发射</strong>；已覆盖且预测强度下限高于 3σ 上限却无峰 → 缺线矛盾，可排除该组合。
      </p>
    </section>
  );
}
