import { useEffect, useMemo, useRef, useState } from "react";
import type {
  InspectorTarget,
  InterferenceLine,
  LidFilter,
  LineObservation,
  MatchResult,
  PredictionEvidence,
} from "../model/types";
import { lineLabel } from "../model/types";
import { bandHi, bandLo, channelWidth, processObservation, rawMeanSpectrum } from "../lib/spectrum";
import { findEvidence } from "../lib/match";
import { statusColor } from "./SpectrumChart";

const IW = 820;
const IH = 300;
const IM = { left: 58, right: 16, top: 18, bottom: 40 };

function InspectorChart({
  observation,
  filter,
  rfi,
  centerMHz,
  windowMHz,
  markers,
  ul3,
}: {
  observation: LineObservation;
  filter: LidFilter;
  rfi: InterferenceLine[];
  centerMHz: number;
  windowMHz: number;
  markers: { f: number; color: string; label?: string }[];
  ul3: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const proc = useMemo(() => processObservation(observation, filter, rfi), [observation, filter, rfi]);
  const raw = useMemo(() => rawMeanSpectrum(observation), [observation]);

  // 打开回查时把目标频格滚动到读数表中央
  useEffect(() => {
    const wrap = tableWrapRef.current;
    if (!wrap) return;
    const target = wrap.querySelector<HTMLElement>("tr.lid-reading-target");
    if (target) wrap.scrollTop = target.offsetTop - wrap.clientHeight / 2 + target.clientHeight / 2;
  }, [centerMHz, windowMHz, observation.id]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const lo = bandLo(observation);
    const hi = bandHi(observation);
    const domLo = windowMHz === 0 ? lo : Math.max(lo, centerMHz - windowMHz);
    const domHi = windowMHz === 0 ? hi : Math.min(hi, centerMHz + windowMHz);
    const plotW = IW - IM.left - IM.right;
    const plotH = IH - IM.top - IM.bottom;
    const xOf = (f: number) => IM.left + ((f - domLo) / Math.max(1e-9, domHi - domLo)) * plotW;
    const yBottom = IM.top + plotH;

    let yMax = 0.5;
    const binWidth = channelWidth(observation);
    for (let i = 0; i < raw.length; i++) {
      const f = lo + (i + 0.5) * binWidth;
      if (f < domLo - binWidth || f > domHi + binWidth) continue;
      if (Number.isFinite(raw[i]) && raw[i] > yMax) yMax = raw[i];
      const processedValue = proc.processed[i];
      if (Number.isFinite(processedValue) && processedValue > yMax) yMax = processedValue;
    }
    yMax = Math.ceil(yMax * 1.12 * 20) / 20;
    const yOf = (v: number) => yBottom - (Math.max(0, Math.min(yMax, v)) / yMax) * plotH;

    ctx.fillStyle = "#0c1528";
    ctx.fillRect(0, 0, IW, IH);
    ctx.strokeStyle = "#22314a";
    ctx.fillStyle = "#8fa0bd";
    ctx.font = "10px 'IBM Plex Mono', monospace";
    for (let v = 0; v <= yMax + 1e-9; v += yMax / 3) {
      const y = yOf(v);
      ctx.beginPath();
      ctx.moveTo(IM.left, y);
      ctx.lineTo(IW - IM.right, y);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(v.toFixed(2), IM.left - 6, y + 3);
    }
    const tick = (domHi - domLo) / 6;
    for (let k = 0; k <= 6; k++) {
      const f = domLo + k * tick;
      const x = xOf(f);
      ctx.beginPath();
      ctx.moveTo(x, IM.top);
      ctx.lineTo(x, yBottom);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(f.toFixed(1), x, yBottom + 15);
    }
    ctx.strokeStyle = "#3a4d6e";
    ctx.strokeRect(IM.left, IM.top, plotW, plotH);

    // RFI 掩蔽
    for (const item of rfi.filter((r) => r.enabled)) {
      const x0 = xOf(item.frequencyMHz - item.maskHalfMHz);
      const x1 = xOf(item.frequencyMHz + item.maskHalfMHz);
      if (x1 < IM.left || x0 > IW - IM.right) continue;
      ctx.fillStyle = "rgba(243,139,122,0.14)";
      ctx.fillRect(x0, IM.top, x1 - x0, plotH);
    }
    // UL
    const yUl = yOf(ul3);
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#f38b7a";
    ctx.beginPath();
    ctx.moveTo(IM.left, yUl);
    ctx.lineTo(IW - IM.right, yUl);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#f3aa99";
    ctx.textAlign = "left";
    ctx.fillText(`3σ 检出上限 ${ul3.toFixed(3)}`, IM.left + 6, yUl - 4);

    const drawCurve = (values: number[], color: string, width: number, alpha: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      values.forEach((value, i) => {
        const f = lo + (i + 0.5) * channelWidth(observation);
        if (f < domLo - channelWidth(observation) || f > domHi + channelWidth(observation)) return;
        const x = xOf(f);
        const y = yOf(value);
        if (i === 0 || f < domLo) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    drawCurve(raw, "#7fd0ff", 1.2, 0.85);
    drawCurve(proc.processed, "#e4c173", 1.8, 1);

    // 目标与标记
    for (const marker of markers) {
      if (marker.f < domLo || marker.f > domHi) continue;
      const x = xOf(marker.f);
      ctx.strokeStyle = marker.color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x, IM.top);
      ctx.lineTo(x, yBottom);
      ctx.stroke();
      ctx.setLineDash([]);
      if (marker.label) {
        ctx.fillStyle = marker.color;
        ctx.font = "10px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(marker.label, Math.min(x + 4, IW - 150), IM.top + 12);
      }
    }
  }, [observation, proc, raw, filter, rfi, centerMHz, windowMHz, markers, ul3]);

  const lo = bandLo(observation);
  const hi = bandHi(observation);
  const width = channelWidth(observation);
  const tableHalfBins = windowMHz === 0 ? Math.floor(observation.band.channels / 2) : Math.min(30, Math.ceil(60 / width));
  const centerBin = Math.max(0, Math.min(observation.band.channels - 1, Math.floor((centerMHz - lo) / width)));
  const rows: { index: number; f: number; raw: number; processed: number; notched: boolean }[] = [];
  for (let i = Math.max(0, centerBin - tableHalfBins); i <= Math.min(observation.band.channels - 1, centerBin + tableHalfBins); i++) {
    rows.push({
      index: i,
      f: lo + (i + 0.5) * width,
      raw: raw[i],
      processed: proc.processed[i],
      notched: proc.notchedBins[i],
    });
  }
  const targetBin = rows.find((row) => row.index === centerBin) ?? rows[Math.floor(rows.length / 2)];

  return (
    <div>
      <canvas ref={canvasRef} width={IW} height={IH} className="lid-inspector-chart" aria-label="回查频谱：蓝色为过滤前原始平均读数，金色为过滤后读数" />
      <div className="lid-legend">
        <span><i className="lid-line-swatch" style={{ background: "#7fd0ff" }} />过滤前 rawMean（{observation.rows.length} 积分行平均）</span>
        <span><i className="lid-line-swatch" style={{ background: "#e4c173" }} />过滤后（平滑半径 {filter.smooth} · 陷波 {filter.notch ? "开" : "关"}）</span>
        <span className="lid-legend-hint">红虚线为 3σ 上限；竖线为解释目标</span>
      </div>
      <div className="lid-reading-table-wrap" ref={tableWrapRef}>
        <table className="lid-table lid-reading-table">
          <thead>
            <tr>
              <th>频格</th>
              <th className="num">频率 MHz</th>
              <th className="num">过滤前读数</th>
              <th className="num">过滤后读数</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.index} className={row.index === centerBin ? "lid-reading-target" : ""}>
                <td className="mono">{row.index}</td>
                <td className="num mono">{row.f.toFixed(3)}</td>
                <td className="num mono">{row.raw.toFixed(4)}</td>
                <td className="num mono">{row.processed.toFixed(4)}</td>
                <td>{row.notched ? <span className="lid-status-tag" style={{ color: "#f3aa99" }}>陷波置零</span> : row.index === centerBin ? <span className="lid-status-tag" style={{ color: "#e4c173" }}>目标频格</span> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {targetBin && (
        <details className="lid-raw-rows">
          <summary>目标频格 #{targetBin.index} 的 {observation.rows.length} 个积分行过滤前原始读数</summary>
          <div className="lid-raw-row-values">
            {observation.rows.map((rowValues, i) => (
              <span key={i} className="mono">
                行{i + 1}: {rowValues[targetBin.index]?.toFixed(3)}
              </span>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export function ReadingInspector({
  target,
  result,
  observations,
  filter,
  rfi,
  onClose,
}: {
  target: InspectorTarget;
  result: MatchResult;
  observations: LineObservation[];
  filter: LidFilter;
  rfi: InterferenceLine[];
  onClose: () => void;
}) {
  const [obsId, setObsId] = useState<string | undefined>(undefined);
  const [windowMHz, setWindowMHz] = useState(120);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // 解析目标 → 证据/谱线 + 中心频率 + 候选观测
  let title = "读数回查";
  let explanation = "";
  let centerMHz: number | undefined;
  let evidence: PredictionEvidence | undefined;
  let lineId: string | undefined;
  let explicitObsId: string | undefined;

  if (target.kind === "prediction") {
    evidence = findEvidence(result, target.evidenceKey);
    if (evidence) {
      title = `回查 · ${evidence.molecule} ${evidence.transitionLabel}`;
      explanation = evidence.note ?? "";
      centerMHz = evidence.predictedMHz;
      explicitObsId = evidence.coverObservationId ?? evidence.ulObservationId;
    }
  } else if (target.kind === "line") {
    const line = result.lines.find((item) => item.id === target.lineId);
    if (line) {
      title = `回查 · 检出谱线 ${lineLabel(line)}`;
      explanation = `实测质心 ${line.frequencyMHz.toFixed(3)} MHz，峰高 ${line.peak.toFixed(2)}，SNR ${line.snr.toFixed(1)}；主来源观测 ${line.observationId}，合并观测 ${line.mergedObservationIds.length} 条。`;
      centerMHz = line.frequencyMHz;
      lineId = line.id;
      explicitObsId = line.observationId;
    }
  } else {
    const obs = observations.find((item) => item.id === target.observationId);
    if (obs) {
      title = `回查 · 实际观测频段 ${obs.label}`;
      explanation = `该观测的实际接收频段为 ${(bandLo(obs) / 1000).toFixed(4)}–${(bandHi(obs) / 1000).toFixed(4)} GHz，${obs.band.channels} 频格、${obs.rows.length} 个积分行；下表为过滤前原始读数与过滤后读数。`;
      centerMHz = obs.band.centerMHz;
      explicitObsId = obs.id;
    }
  }

  // 覆盖该频率的全部观测（用于切换）
  const covering = observations.filter((obs) => {
    if (centerMHz === undefined) return false;
    return centerMHz >= bandLo(obs) - 1 && centerMHz <= bandHi(obs) + 1;
  });
  const fallbackObs =
    observations.find((obs) => obs.id === obsId) ??
    observations.find((obs) => obs.id === explicitObsId) ??
    covering[0] ??
    observations.reduce<LineObservation | undefined>((best, obs) => {
      if (centerMHz === undefined) return best ?? obs;
      const dist = Math.abs(obs.band.centerMHz - centerMHz);
      if (!best) return obs;
      return dist < Math.abs(best.band.centerMHz - centerMHz) ? obs : best;
    }, undefined);
  const activeObs = obsId ? observations.find((obs) => obs.id === obsId) ?? fallbackObs : fallbackObs;

  useEffect(() => {
    setObsId(undefined);
    setWindowMHz(target.kind === "observation" ? 0 : 120);
  }, [target]);

  const markers: { f: number; color: string; label?: string }[] = [];
  if (evidence) {
    markers.push({ f: evidence.predictedMHz, color: statusColor(evidence.status), label: `预测 ${evidence.predictedMHz.toFixed(1)}` });
    if (evidence.matchedFrequencyMHz !== undefined)
      markers.push({ f: evidence.matchedFrequencyMHz, color: "#8fd6a8", label: `实测 ${evidence.matchedFrequencyMHz.toFixed(1)}` });
  }
  if (lineId) {
    const line = result.lines.find((item) => item.id === lineId);
    if (line) markers.push({ f: line.frequencyMHz, color: line.isRfi ? "#f3aa99" : "#8fd6a8", label: `检出 ${line.frequencyMHz.toFixed(1)}` });
  }
  for (const item of rfi.filter((r) => r.enabled)) {
    if (centerMHz !== undefined && Math.abs(item.frequencyMHz - centerMHz) < 200)
      markers.push({ f: item.frequencyMHz, color: "#f38b7a", label: `RFI ${item.frequencyMHz}` });
  }

  const activeProc = activeObs ? processObservation(activeObs, filter, rfi) : undefined;

  // 同一频率附近的标记（如锚线的“预测/实测”重合）只保留一个
  const dedupedMarkers = markers.filter(
    (marker, index) =>
      !markers.some((other, otherIndex) => otherIndex < index && Math.abs(other.f - marker.f) < 0.5),
  );

  return (
    <div className="lid-modal-backdrop" onClick={onClose} data-testid="reading-inspector-backdrop">
      <div
        className="lid-modal lid-inspector"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        data-testid="reading-inspector"
      >
        <header className="lid-modal-head">
          <div>
            <h2>{title}</h2>
            <p className="lid-inspector-explain">{explanation}</p>
          </div>
          <button className="lid-modal-close" onClick={onClose} aria-label="关闭回查">
            ✕
          </button>
        </header>

        {activeObs && centerMHz !== undefined ? (
          <>
            <div className="lid-inspector-provenance">
              <div>
                <span className="lid-prov-label">实际频段</span>
                <strong className="mono">
                  {bandLo(activeObs).toFixed(2)} – {bandHi(activeObs).toFixed(2)} MHz（
                  {(bandLo(activeObs) / 1000).toFixed(4)}–{(bandHi(activeObs) / 1000).toFixed(4)} GHz）
                </strong>
              </div>
              <div>
                <span className="lid-prov-label">观测</span>
                <select
                  aria-label="切换回查观测"
                  value={activeObs.id}
                  onChange={(event) => setObsId(event.target.value)}
                >
                  {observations.map((obs) => (
                    <option key={obs.id} value={obs.id}>
                      {obs.label}（{bandLo(obs).toFixed(0)}–{bandHi(obs).toFixed(0)} MHz）
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span className="lid-prov-label">读数窗口</span>
                <div className="lid-window-switch">
                  {[40, 120, 0].map((w) => (
                    <button key={w} aria-pressed={windowMHz === w} onClick={() => setWindowMHz(w)}>
                      {w === 0 ? "全频段" : `±${w} MHz`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <InspectorChart
              observation={activeObs}
              filter={filter}
              rfi={rfi}
              centerMHz={centerMHz}
              windowMHz={windowMHz}
              markers={dedupedMarkers}
              ul3={activeProc?.ul3 ?? 0.2}
            />
          </>
        ) : (
          <p className="lid-note">未找到对应观测读数。</p>
        )}
      </div>
    </div>
  );
}
