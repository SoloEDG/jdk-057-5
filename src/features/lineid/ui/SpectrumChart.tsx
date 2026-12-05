import { useEffect, useMemo, useRef } from "react";
import type {
  InspectorTarget,
  InterferenceLine,
  LidFilter,
  LineObservation,
  MatchResult,
  PredictionEvidence,
} from "../model/types";
import { bandHi, bandLo, processObservation } from "../lib/spectrum";

const W = 1240;
const H = 380;
const M = { left: 62, right: 20, top: 46, bottom: 58 };

const OBS_COLORS = ["#e4c173", "#7fd0ff", "#b4a5f0", "#87e0b0", "#f0a0c0", "#9be7e0"];

export function statusColor(status: PredictionEvidence["status"]) {
  switch (status) {
    case "matched":
      return "#8fd6a8";
    case "missing-contradiction":
      return "#f38b7a";
    case "masked":
      return "#f3aa99";
    case "ratio-mismatch":
      return "#f0c674";
    case "missing-marginal":
      return "#e0b35a";
    case "missing-consistent":
      return "#7d8aa3";
    case "uncovered":
      return "#8a97ad";
  }
}

interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
  target: InspectorTarget;
}

export function SpectrumChart({
  result,
  observations,
  filter,
  rfi,
  selectedCombo,
  onInspect,
}: {
  result: MatchResult;
  observations: LineObservation[];
  filter: LidFilter;
  rfi: InterferenceLine[];
  selectedCombo: string;
  onInspect: (target: InspectorTarget) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitsRef = useRef<Hit[]>([]);
  const layoutRef = useRef<{ domLo: number; domHi: number }>({ domLo: 0, domHi: 1 });

  const processed = useMemo(
    () => new Map(observations.map((obs) => [obs.id, processObservation(obs, filter, rfi)])),
    [observations, filter, rfi],
  );

  const selectedHypothesis = result.hypotheses.find((h) => h.comboId === selectedCombo);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const hits: Hit[] = [];
    hitsRef.current = hits;

    const los = observations.map(bandLo);
    const his = observations.map(bandHi);
    let domLo = Math.min(...los) - 160;
    let domHi = Math.max(...his) + 160;
    layoutRef.current = { domLo, domHi };
    const plotW = W - M.left - M.right;
    const plotH = H - M.top - M.bottom;
    const xOf = (f: number) => M.left + ((f - domLo) / (domHi - domLo)) * plotW;
    const yBottom = M.top + plotH;
    const yTop = M.top;

    let maxPeak = 0.6;
    for (const obs of observations) {
      const proc = processed.get(obs.id)!;
      for (const v of proc.processed) if (Number.isFinite(v) && v > maxPeak) maxPeak = v;
    }
    const yMax = Math.ceil(maxPeak * 1.12 * 2) / 2;
    const yOf = (v: number) => yBottom - (Math.max(0, Math.min(yMax, v)) / yMax) * plotH;

    // 背景
    ctx.fillStyle = "#0c1528";
    ctx.fillRect(0, 0, W, H);
    // 网格与坐标轴
    ctx.strokeStyle = "#22314a";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#8fa0bd";
    ctx.font = "11px 'IBM Plex Mono', monospace";
    const span = domHi - domLo;
    const tickSteps = [100, 200, 500, 1000, 2000, 5000];
    const step = tickSteps.find((s) => span / s <= 12) ?? 5000;
    for (let f = Math.ceil(domLo / step) * step; f <= domHi; f += step) {
      const x = xOf(f);
      ctx.beginPath();
      ctx.moveTo(x, yTop);
      ctx.lineTo(x, yBottom);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(`${(f / 1000).toFixed(step >= 1000 ? 1 : 2)}`, x, yBottom + 18);
    }
    for (let v = 0; v <= yMax + 1e-9; v += yMax / 4) {
      const y = yOf(v);
      ctx.beginPath();
      ctx.moveTo(M.left, y);
      ctx.lineTo(W - M.right, y);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(v.toFixed(1), M.left - 8, y + 4);
    }
    ctx.strokeStyle = "#3a4d6e";
    ctx.strokeRect(M.left, yTop, plotW, plotH);
    ctx.save();
    ctx.translate(16, yTop + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillStyle = "#9baac0";
    ctx.font = "12px sans-serif";
    ctx.fillText("强度（过滤后读数单位）", 0, 0);
    ctx.restore();
    ctx.textAlign = "center";
    ctx.fillStyle = "#9baac0";
    ctx.fillText("观测频率 / GHz（下轴为实际频段坐标）", M.left + plotW / 2, H - 12);

    // 覆盖带（顶部条）+ 3σ 上限段
    result.coverage.forEach((cov, index) => {
      const color = OBS_COLORS[index % OBS_COLORS.length];
      const x0 = xOf(cov.loMHz);
      const x1 = xOf(cov.hiMHz);
      ctx.fillStyle = `${color}26`;
      ctx.fillRect(x0, 8, Math.max(2, x1 - x0), 18);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x0, 8, Math.max(2, x1 - x0), 18);
      ctx.fillStyle = color;
      ctx.font = "10px 'IBM Plex Mono', monospace";
      ctx.textAlign = "left";
      const label = `${(cov.loMHz / 1000).toFixed(2)}–${(cov.hiMHz / 1000).toFixed(2)} GHz · 3σ=${cov.ul3.toFixed(2)}`;
      if (x1 - x0 > 150) ctx.fillText(label, x0 + 5, 21);
      else {
        ctx.save();
        ctx.translate(x0 + 2, 30);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "left";
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
      hits.push({ x: x0, y: 8, w: Math.max(2, x1 - x0), h: 18, target: { kind: "observation", observationId: cov.observationId } });

      // UL 虚线
      const yUl = yOf(cov.ul3);
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = `${color}aa`;
      ctx.beginPath();
      ctx.moveTo(x0, yUl);
      ctx.lineTo(x1, yUl);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // RFI 掩蔽区
    for (const item of rfi.filter((r) => r.enabled)) {
      const x0 = xOf(item.frequencyMHz - item.maskHalfMHz);
      const x1 = xOf(item.frequencyMHz + item.maskHalfMHz);
      if (x1 < M.left || x0 > W - M.right) continue;
      ctx.fillStyle = "rgba(243,139,122,0.12)";
      ctx.fillRect(x0, yTop, x1 - x0, plotH);
      ctx.strokeStyle = "#f38b7a";
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x0, yTop);
      ctx.lineTo(x0, yBottom);
      ctx.moveTo(x1, yTop);
      ctx.lineTo(x1, yBottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#f3aa99";
      ctx.font = "10px sans-serif";
      ctx.textAlign = "center";
      const rfiLabel = `RFI ${item.frequencyMHz.toFixed(0)}`;
      const labelWidth = ctx.measureText(rfiLabel).width + 10;
      ctx.fillStyle = "rgba(12,21,40,0.82)";
      ctx.fillRect((x0 + x1) / 2 - labelWidth / 2, yTop + 2, labelWidth, 15);
      ctx.fillStyle = "#f3aa99";
      ctx.fillText(rfiLabel, (x0 + x1) / 2, yTop + 13);
    }

    // 各观测频谱曲线
    observations.forEach((obs, index) => {
      const proc = processed.get(obs.id)!;
      const color = OBS_COLORS[index % OBS_COLORS.length];
      ctx.strokeStyle = color;
      ctx.lineWidth = index === 0 ? 1.7 : 1.3;
      ctx.globalAlpha = index === 0 ? 0.95 : 0.85;
      ctx.beginPath();
      proc.processed.forEach((value, i) => {
        const f = bandLo(obs) + (i + 0.5) * (obs.band.spanMHz / obs.band.channels);
        const x = xOf(f);
        const y = yOf(value);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.globalAlpha = 1;
    });

    // 检出线标记
    for (const line of result.lines) {
      const x = xOf(line.frequencyMHz);
      const y = yOf(line.peak);
      const num = line.designation ? line.designation.slice(1) : line.id.replace("line-", "");
      if (line.isRfi) {
        ctx.strokeStyle = "#f3aa99";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 6);
        ctx.lineTo(x + 6, y + 6);
        ctx.moveTo(x + 6, y - 6);
        ctx.lineTo(x - 6, y + 6);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#e4c173";
        ctx.strokeStyle = "#1a2438";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x + 6, y);
        ctx.lineTo(x, y + 7);
        ctx.lineTo(x - 6, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#0c1528";
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(num, x, y + 0.5);
        ctx.textBaseline = "alphabetic";
      }
      hits.push({ x: x - 12, y: y - 12, w: 24, h: 24, target: { kind: "line", lineId: line.id } });
    }

    // 选中假设的预测标记
    if (selectedHypothesis) {
      for (const p of selectedHypothesis.predictions) {
        const color = statusColor(p.status);
        const x = xOf(p.predictedMHz);
        if (x < M.left - 30 || x > W - M.right + 30) continue;
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(x, yTop + 20);
        ctx.lineTo(x, yBottom);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        // 底部状态菱形
        const laneY = yBottom - 8;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, laneY - 5);
        ctx.lineTo(x + 5, laneY);
        ctx.lineTo(x, laneY + 5);
        ctx.lineTo(x - 5, laneY);
        ctx.closePath();
        ctx.fill();
        // 短标签
        ctx.save();
        ctx.translate(x + 3, yBottom - 20);
        ctx.rotate(-Math.PI / 3.2);
        ctx.fillStyle = color;
        ctx.font = "10px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(`${p.molecule} ${(p.predictedMHz / 1000).toFixed(3)}`, 0, 0);
        ctx.restore();
        hits.push({ x: x - 9, y: yTop + 18, w: 18, h: plotH - 18, target: { kind: "prediction", evidenceKey: p.key } });
      }
    }
  }, [result, observations, processed, rfi, selectedHypothesis]);

  function hitTest(clientX: number, clientY: number): Hit | undefined {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    return hitsRef.current.find((hit) => x >= hit.x && x <= hit.x + hit.w && y >= hit.y && y <= hit.y + hit.h);
  }

  return (
    <div className="lid-chart-wrap">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        className="lid-chart"
        aria-label="全频段平均频谱与候选组合预测标记，点击标记回查读数"
        onClick={(event) => {
          const hit = hitTest(event.clientX, event.clientY);
          if (hit) onInspect(hit.target);
        }}
        onMouseMove={(event) => {
          const hit = hitTest(event.clientX, event.clientY);
          event.currentTarget.style.cursor = hit ? "pointer" : "crosshair";
        }}
      />
      <div className="lid-legend">
        <span><i className="lid-dot" style={{ background: OBS_COLORS[0] }} />初始 B1</span>
        {observations.slice(1).map((obs, i) => (
          <span key={obs.id}>
            <i className="lid-dot" style={{ background: OBS_COLORS[(i + 1) % OBS_COLORS.length] }} />
            {obs.label.replace(/^补拍\s*/, "")}
          </span>
        ))}
        <span><i className="lid-diamond" style={{ background: statusColor("matched") }} />匹配</span>
        <span><i className="lid-diamond" style={{ background: statusColor("missing-contradiction") }} />缺线矛盾</span>
        <span><i className="lid-diamond" style={{ background: statusColor("masked") }} />干扰遮蔽</span>
        <span><i className="lid-diamond" style={{ background: statusColor("uncovered") }} />带外未覆盖</span>
        <span className="lid-legend-hint">点击谱线 / 预测竖线 / 顶部频段条 → 回查实际频段与过滤前读数</span>
      </div>
    </div>
  );
}
