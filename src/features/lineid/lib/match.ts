import type {
  CoverageInfo,
  DetectedLine,
  Hypothesis,
  HypothesisVerdict,
  InterferenceLine,
  LidFilter,
  LineObservation,
  MatchResult,
  MixedAnalysis,
  MixedComponent,
  OverallStatus,
  PredictionEvidence,
  Transition,
} from "../model/types";
import {
  frequencyFromRedshift,
  redshiftFromFrequency,
  zToVelocityKms,
} from "../model/types";
import {
  channelWidth,
  coverageAt,
  extractLines,
  processObservation,
} from "./spectrum";

/** 频率匹配容差 MHz（约 90 GHz 处 ±40 km/s，覆盖线宽与质心误差） */
export const MATCH_TOL_MHZ = 12;
/** 质心频率不确定度：频格采样 + 噪声下的单峰插值误差保守估计 */
function centroidDeltaMHz(line: DetectedLine): number {
  return Math.max(line.channelWidthMHz * 1.5, 2.0);
}
/** 强度比测量余量 */
const RATIO_SLACK = 0.15;

export interface AnalyzeInput {
  catalog: Transition[];
  rfi: InterferenceLine[];
  filter: LidFilter;
  observations: LineObservation[];
  /** 每个组合当前选中的锚线 id（缺省由锚提示/最强线决定） */
  anchorLineIds?: Record<string, string>;
  /** 场景编排用的锚线频率提示 */
  anchorHints?: Record<string, number>;
  now?: number;
}

interface ZInterval {
  zLow: number;
  zHigh: number;
  deltaMHz: number;
}

function zInterval(restMHz: number, observedMHz: number, deltaMHz: number): ZInterval {
  return {
    zLow: restMHz / (observedMHz + deltaMHz) - 1,
    zHigh: restMHz / (observedMHz - deltaMHz) - 1,
    deltaMHz,
  };
}

function intersectInterval(a: ZInterval, b: ZInterval): ZInterval | null {
  const zLow = Math.max(a.zLow, b.zLow);
  const zHigh = Math.min(a.zHigh, b.zHigh);
  if (zLow > zHigh) return null;
  return { zLow, zHigh, deltaMHz: a.deltaMHz };
}

function nearestLine(lines: DetectedLine[], frequencyMHz: number, tol: number) {
  let best: { line: DetectedLine; delta: number } | undefined;
  for (const line of lines) {
    if (line.isRfi) continue;
    const delta = Math.abs(line.frequencyMHz - frequencyMHz);
    if (delta <= tol && (!best || delta < best.delta)) best = { line, delta };
  }
  return best;
}

function maskAt(rfi: InterferenceLine[], frequencyMHz: number) {
  return rfi.find(
    (item) => item.enabled && Math.abs(frequencyMHz - item.frequencyMHz) <= item.maskHalfMHz,
  );
}

function coverageInfos(
  observations: LineObservation[],
  rfi: InterferenceLine[],
  filter: LidFilter,
): { coverage: CoverageInfo[]; perObservation: Map<string, ReturnType<typeof processObservation>> } {
  const perObservation = new Map<string, ReturnType<typeof processObservation>>();
  const coverage: CoverageInfo[] = observations.map((observation) => {
    const processed = processObservation(observation, filter, rfi);
    perObservation.set(observation.id, processed);
    return {
      observationId: observation.id,
      label: observation.label,
      kind: observation.kind,
      loMHz: observation.band.centerMHz - observation.band.spanMHz / 2,
      hiMHz: observation.band.centerMHz + observation.band.spanMHz / 2,
      centerMHz: observation.band.centerMHz,
      spanMHz: observation.band.spanMHz,
      channels: observation.band.channels,
      rowCount: observation.rows.length,
      noiseSigma: processed.sigma,
      ul3: processed.ul3,
      clock: observation.clock,
    };
  });
  return { coverage, perObservation };
}

export interface EvaluateComboInput {
  comboId: string;
  comboName: string;
  rows: Transition[];
  anchorLine: DetectedLine;
  molecularLines: DetectedLine[];
  observations: LineObservation[];
  perObservation: Map<string, ReturnType<typeof processObservation>>;
  rfi: InterferenceLine[];
}

/** 对单个候选组合 + 指定锚线做全谱联合匹配 */
export function evaluateCombo(input: EvaluateComboInput): Hypothesis {
  const { rows, anchorLine, molecularLines, observations, perObservation, rfi } = input;
  const anchorRow = rows.find((row) => row.anchor && row.enabled) ?? rows.find((row) => row.enabled)!;
  const z = redshiftFromFrequency(anchorRow.restMHz, anchorLine.frequencyMHz);
  const anchorDelta = centroidDeltaMHz(anchorLine);
  let zRange = zInterval(anchorRow.restMHz, anchorLine.frequencyMHz, anchorDelta);

  const predictions: PredictionEvidence[] = [];
  const claimedLineIds = new Set<string>();
  const matchedLineIds = new Set<string>();

  for (const row of rows) {
    if (!row.enabled) continue;
    const key = `${row.comboId}:${row.id}`;
    const isAnchor = row.id === anchorRow.id;
    const predictedMHz = isAnchor
      ? anchorLine.frequencyMHz
      : frequencyFromRedshift(row.restMHz, z);
    const expectedPeakLow = anchorLine.peak * row.relMin;
    const expectedPeakHigh = anchorLine.peak * row.relMax;

    const evidence: PredictionEvidence = {
      key,
      transitionId: row.id,
      comboId: row.comboId,
      comboName: row.comboName,
      molecule: row.molecule,
      transitionLabel: row.transition,
      restMHz: row.restMHz,
      z,
      predictedMHz,
      relNom: row.relNom,
      relMin: row.relMin,
      relMax: row.relMax,
      expectedPeakLow,
      expectedPeakHigh,
      status: "uncovered",
    };

    if (isAnchor) {
      evidence.status = "matched";
      evidence.matchedLineId = anchorLine.id;
      evidence.matchedFrequencyMHz = anchorLine.frequencyMHz;
      evidence.measuredRatio = 1;
      evidence.deltaMHz = 0;
      claimedLineIds.add(anchorLine.id);
      matchedLineIds.add(anchorLine.id);
      predictions.push(evidence);
      continue;
    }

    // 1) 已知干扰掩蔽优先：允许一条线被已知干扰遮住
    const mask = maskAt(rfi, predictedMHz);
    if (mask) {
      evidence.status = "masked";
      evidence.maskId = mask.id;
      evidence.maskName = mask.name;
      evidence.note = `预测位距 ${mask.name} 中心 ${Math.abs(predictedMHz - mask.frequencyMHz).toFixed(1)} MHz，落在 ±${mask.maskHalfMHz.toFixed(0)} MHz 掩蔽区内；原始读数被强载波污染，不计检出也不计缺线。`;
      predictions.push(evidence);
      continue;
    }

    // 2) 覆盖判断：带外没有拍到 ≠ 没有发射
    const coverage = coverageAt(observations, perObservation, predictedMHz);
    if (!coverage.covered) {
      evidence.status = "uncovered";
      evidence.note = "预测位置不在任何已观测频段内（带外），不能据此判断有无发射；需补观测。";
      predictions.push(evidence);
      continue;
    }
    evidence.ul3 = coverage.ul3;
    evidence.ulObservationId = coverage.observationId;
    evidence.coverObservationId = coverage.observationId;
    evidence.coverBand = coverage.band;

    // 3) 已覆盖：联合匹配全部检出线
    const hit = nearestLine(molecularLines, predictedMHz, MATCH_TOL_MHZ);
    if (hit) {
      const ratio = hit.line.peak / anchorLine.peak;
      evidence.matchedLineId = hit.line.id;
      evidence.matchedFrequencyMHz = hit.line.frequencyMHz;
      evidence.measuredRatio = ratio;
      evidence.deltaMHz = hit.delta;
      claimedLineIds.add(hit.line.id);
      const ratioOk =
        ratio >= row.relMin * (1 - RATIO_SLACK) && ratio <= row.relMax * (1 + RATIO_SLACK);
      if (ratioOk) {
        evidence.status = "matched";
        matchedLineIds.add(hit.line.id);
        const interval = zInterval(row.restMHz, hit.line.frequencyMHz, centroidDeltaMHz(hit.line));
        const intersection = intersectInterval(zRange, interval);
        if (intersection) zRange = intersection;
        evidence.note = `频率差 ${hit.delta.toFixed(2)} MHz；实测强度比 ${ratio.toFixed(2)} 落在允许范围 [${row.relMin.toFixed(2)}, ${row.relMax.toFixed(2)}]。`;
      } else {
        evidence.status = "ratio-mismatch";
        evidence.note = `频率吻合但实测强度比 ${ratio.toFixed(2)} 超出允许范围 [${row.relMin.toFixed(2)}, ${row.relMax.toFixed(2)}]。`;
      }
      predictions.push(evidence);
      continue;
    }

    // 4) 覆盖位未检出：用检出上限区分“矛盾缺线”与“弱到不可见”
    const ul = coverage.ul3 ?? Infinity;
    if (expectedPeakLow > ul) {
      evidence.status = "missing-contradiction";
      evidence.note = `该位置已观测（${coverage.band![0].toFixed(0)}–${coverage.band![1].toFixed(0)} MHz），无谱线；按相对强度下限预测峰高 ≥${expectedPeakLow.toFixed(2)}，而 3σ 检出上限仅 ${ul.toFixed(2)} → 缺线证据。`;
    } else if (expectedPeakHigh < ul) {
      evidence.status = "missing-consistent";
      evidence.note = `已覆盖但预测峰高上限 ${expectedPeakHigh.toFixed(2)} 低于 3σ 上限 ${ul.toFixed(2)}，未检出与弱线预期一致，不排除组合。`;
    } else {
      evidence.status = "missing-marginal";
      evidence.note = `已覆盖且无检出；预测区间 [${expectedPeakLow.toFixed(2)}, ${expectedPeakHigh.toFixed(2)}] 与 3σ 上限 ${ul.toFixed(2)} 交叠，证据不足，需更深积分。`;
    }
    predictions.push(evidence);
  }

  const matchedCount = predictions.filter((p) => p.status === "matched").length;
  const contradictionCount = predictions.filter((p) => p.status === "missing-contradiction").length;
  const maskedCount = predictions.filter((p) => p.status === "masked").length;
  const uncoveredCount = predictions.filter((p) => p.status === "uncovered").length;
  const missingCount = predictions.filter(
    (p) =>
      p.status === "missing-contradiction" ||
      p.status === "missing-consistent" ||
      p.status === "missing-marginal",
  ).length;
  const ratioMismatchCount = predictions.filter((p) => p.status === "ratio-mismatch").length;

  const unexplainedLineIds = molecularLines
    .filter((line) => !claimedLineIds.has(line.id))
    .map((line) => line.id);

  let verdict: HypothesisVerdict;
  let verdictReason: string;
  if (contradictionCount > 0) {
    const names = predictions
      .filter((p) => p.status === "missing-contradiction")
      .map((p) => `${p.molecule} ${p.transitionLabel}@${p.predictedMHz.toFixed(1)}MHz`)
      .join("、");
    verdict = "excluded";
    verdictReason = `联合匹配后存在 ${contradictionCount} 条覆盖位缺线矛盾（${names}）：若该组合与锚线同属一团气体，这些伴线应高于检出上限出现，故该组合作为“同一团红移气体”的解释被排除；单个伴线的巧合吻合不能推翻缺线证据。`;
  } else if (matchedCount >= 3) {
    verdict = "identified";
    verdictReason = `锚线 + ${matchedCount - 1} 条伴线在同一红移 z=${z.toFixed(6)} 下频率与相对强度同时相容；${maskedCount ? `另有 ${maskedCount} 条预测被已知干扰遮蔽（允许）；` : ""}${uncoveredCount ? `${uncoveredCount} 条预测在带外，保留覆盖缺口。` : "全部预测位置均已覆盖。"}`;
  } else {
    verdict = "coverage-limited";
    verdictReason =
      matchedCount === 2
        ? `锚线与 1 条伴线吻合且无矛盾，但其余关键预测位于带外或被遮蔽，尚不能确认同一红移组合。`
        : `仅有锚线自身成立（z=${z.toFixed(6)}），其余 ${uncoveredCount} 条预测位于带外、${maskedCount} 条被干扰遮蔽，伴线覆盖不足，不能证认也不能排除。`;
  }
  if (ratioMismatchCount > 0 && verdict !== "excluded") {
    verdict = "coverage-limited";
    verdictReason += ` 另有 ${ratioMismatchCount} 条吻合频率的线强度比超出编辑表允许范围。`;
  }

  // 排序评分：匹配越多越好，缺线矛盾重罚
  const score =
    matchedCount * 12 -
    contradictionCount * 25 -
    ratioMismatchCount * 8 +
    (verdict === "identified" ? 10 : 0) -
    uncoveredCount * 0.5;

  return {
    id: `${input.comboId}:${anchorLine.id}`,
    comboId: input.comboId,
    comboName: input.comboName,
    anchorTransitionId: anchorRow.id,
    anchorLineId: anchorLine.id,
    anchorFrequencyMHz: anchorLine.frequencyMHz,
    anchorRestMHz: anchorRow.restMHz,
    anchorPeak: anchorLine.peak,
    z,
    zLow: zRange.zLow,
    zHigh: zRange.zHigh,
    vKms: zToVelocityKms(z),
    vLowKms: zToVelocityKms(zRange.zLow),
    vHighKms: zToVelocityKms(zRange.zHigh),
    predictions,
    matchedCount,
    contradictionCount,
    maskedCount,
    uncoveredCount,
    missingCount,
    ratioMismatchCount,
    unexplainedLineIds,
    claimedLineIds: [...claimedLineIds],
    verdict,
    verdictReason,
    score,
  };
}

function chooseAnchorLine(
  molecularLines: DetectedLine[],
  choiceId: string | undefined,
  hintMHz: number | undefined,
): DetectedLine | undefined {
  if (choiceId) {
    const chosen = molecularLines.find((line) => line.id === choiceId);
    if (chosen) return chosen;
  }
  if (hintMHz !== undefined) {
    return molecularLines.reduce<DetectedLine | undefined>((best, line) => {
      if (!best) return line;
      return Math.abs(line.frequencyMHz - hintMHz) < Math.abs(best.frequencyMHz - hintMHz)
        ? line
        : best;
    }, undefined);
  }
  return molecularLines.slice().sort((a, b) => b.peak - a.peak)[0];
}

function buildMixed(
  lines: DetectedLine[],
  hypotheses: Hypothesis[],
): MixedAnalysis {
  const claimMap: Record<string, string[]> = {};
  for (const line of lines) claimMap[line.id] = [];
  for (const hypothesis of hypotheses) {
    for (const lineId of hypothesis.claimedLineIds) {
      claimMap[lineId] = [...(claimMap[lineId] ?? []), hypothesis.id];
    }
  }

  const components: MixedComponent[] = hypotheses
    .filter((h) => h.verdict !== "excluded")
    .map((h) => ({
      comboId: h.comboId,
      comboName: h.comboName,
      z: h.z,
      zLow: h.zLow,
      zHigh: h.zHigh,
      vKms: h.vKms,
      verdict: h.verdict,
      lineIds: h.claimedLineIds,
      evidenceKeys: h.predictions
        .filter((p) => p.status === "matched")
        .map((p) => p.key),
    }));

  const assignedByViable = new Set<string>();
  for (const component of components) for (const id of component.lineIds) assignedByViable.add(id);
  const unassignedLineIds = lines.map((l) => l.id).filter((id) => !assignedByViable.has(id));
  const sharedAnchorLineIds = lines.filter(
    (line) => (claimMap[line.id] ?? []).length >= 2,
  ).map((line) => line.id);

  const identified = components.filter((c) => c.verdict === "identified");
  const tentative = components.filter((c) => c.verdict !== "identified");

  let summary: string;
  if (identified.length >= 2) {
    summary = `联合匹配支持 ${identified.length} 团不同红移的气体并存（混合来源）：` +
      identified
        .map((c) => `${c.comboName.replace(/^[A-Z] · /, "")} z=${c.z.toFixed(6)}（v≈${c.vKms.toFixed(0)} km/s）解释 ${c.lineIds.length} 条线`)
        .join("；") +
      "。最强线的频率简并已由各自的弱伴线与缺线证据拆分。";
  } else if (identified.length === 1) {
    const main = identified[0];
    summary = `同一团红移气体的最佳解释为 ${main.comboName}（z=${main.z.toFixed(6)}，v≈${main.vKms.toFixed(0)} km/s）；` +
      (tentative.length
        ? `另有 ${tentative.map((c) => `${c.comboName}（z≈${c.z.toFixed(4)}，仅 ${c.lineIds.length} 条线、伴线覆盖不足）`).join("、")} 作为混合来源候选，尚未证认。`
        : "全部可用谱线均已归入该组合。") +
      (sharedAnchorLineIds.length ? " 最强线与被排除的简并组合存在频率重合，不构成同一团气体的证据。" : "");
  } else {
    summary = "现有覆盖下没有任何组合达到多伴线自洽证认；多条预测位于带外，结论为覆盖不足，不能把带外未拍摄当作无发射。";
  }

  return { components, claimMap, unassignedLineIds, sharedAnchorLineIds, summary };
}

function buildOverall(
  lines: DetectedLine[],
  hypotheses: Hypothesis[],
  mixed: MixedAnalysis,
): { overall: OverallStatus; text: string } {
  const identified = hypotheses.filter((h) => h.verdict === "identified");
  const excluded = hypotheses.filter((h) => h.verdict === "excluded");
  const coverageLimited = hypotheses.filter((h) => h.verdict === "coverage-limited" || h.verdict === "weak");
  const allLinesClaimedById = lines.every((line) =>
    identified.some((h) => h.claimedLineIds.includes(line.id)),
  );

  const identifiedComponents = mixed.components.filter((c) => c.verdict === "identified");
  let overall: OverallStatus;
  if (identified.length >= 1 && allLinesClaimedById && identifiedComponents.length >= 1) {
    overall = "identified";
  } else if (identified.length >= 1) {
    overall = "mixed";
  } else {
    overall = "coverage";
  }

  const parts: string[] = [];
  if (identified.length) {
    parts.push(
      `已识别 ${identified.map((h) => `${h.comboName}（z=${h.z.toFixed(6)}，相容区间 ${formatZShort(h.zLow)}–${formatZShort(h.zHigh)}）`).join("；")}`,
    );
  }
  if (excluded.length) {
    parts.push(
      `缺线证据排除 ${excluded.map((h) => h.comboName).join("、")}`,
    );
  }
  if (coverageLimited.length) {
    parts.push(
      `覆盖不足候选 ${coverageLimited.map((h) => `${h.comboName}（匹配 ${h.matchedCount} 条、带外预测 ${h.uncoveredCount} 条）`).join("、")}`,
    );
  }
  if (mixed.unassignedLineIds.length) {
    parts.push(`有 ${mixed.unassignedLineIds.length} 条检出线未被任何可行组合归属`);
  }
  parts.push(mixed.summary);
  return { overall, text: parts.join("。") + "。" };
}

function formatZShort(z: number) {
  return `${(z * 1e3).toFixed(3)}e-3`;
}

export function analyzeLineId(input: AnalyzeInput): MatchResult {
  const { catalog, rfi, filter, observations } = input;
  const { lines, perObservation } = extractLines(observations, filter, rfi);
  const molecularLines = lines.filter((line) => !line.isRfi);
  const { coverage } = coverageInfos(observations, rfi, filter);

  const enabledRows = catalog.filter((row) => row.enabled);
  const comboIds = [...new Set(enabledRows.map((row) => row.comboId))];
  const hypotheses: Hypothesis[] = [];

  for (const comboId of comboIds) {
    const rows = enabledRows.filter((row) => row.comboId === comboId);
    const comboName = rows[0]?.comboName ?? comboId;
    const choice = input.anchorLineIds?.[comboId];
    const hint = input.anchorHints?.[comboId];
    const anchorLine = chooseAnchorLine(molecularLines, choice, hint);
    if (!anchorLine) continue;
    hypotheses.push(
      evaluateCombo({
        comboId,
        comboName,
        rows,
        anchorLine,
        molecularLines,
        observations,
        perObservation,
        rfi,
      }),
    );
  }

  hypotheses.sort((a, b) => {
    const rank = (h: Hypothesis) =>
      h.verdict === "identified" ? 0 : h.verdict === "excluded" ? 2 : 1;
    return rank(a) - rank(b) || b.score - a.score;
  });

  const mixed = buildMixed(molecularLines, hypotheses);
  const { overall, text } = buildOverall(molecularLines, hypotheses, mixed);
  const noiseSigma = coverage.length
    ? coverage.reduce((sum, c) => sum + c.noiseSigma, 0) / coverage.length
    : 0;

  return {
    lines,
    molecularLines,
    hypotheses,
    coverage,
    mixed,
    overall,
    overallText: text,
    noiseSigma,
    analyzedAt: input.now ?? Date.now(),
  };
}

export function findEvidence(result: MatchResult, key: string): PredictionEvidence | undefined {
  return result.hypotheses
    .flatMap((h) => h.predictions)
    .find((p) => p.key === key);
}

/** 比较两版结果，生成“更新原因”用的实质变化摘要 */
export function summarizeUpdate(previous: MatchResult | undefined, next: MatchResult): string {
  if (!previous) return "首次联合匹配。";
  const previousEvidence = new Map(
    previous.hypotheses.flatMap((h) => h.predictions).map((p) => [p.key, p]),
  );
  const newMatches: string[] = [];
  const newContradictions: string[] = [];
  const resolved: string[] = [];
  for (const h of next.hypotheses) {
    for (const p of h.predictions) {
      const prev = previousEvidence.get(p.key);
      if (p.status === "matched" && prev && prev.status !== "matched") {
        newMatches.push(
          `${p.comboName.split(" · ")[0]} ${p.molecule}@${p.matchedFrequencyMHz?.toFixed(1)}MHz`,
        );
      }
      if (p.status === "missing-contradiction" && prev && prev.status !== "missing-contradiction") {
        newContradictions.push(
          `${p.comboName.split(" · ")[0]} ${p.molecule}@${p.predictedMHz.toFixed(1)}MHz`,
        );
      }
      if (prev?.status === "missing-contradiction" && p.status !== "missing-contradiction") {
        resolved.push(p.key);
      }
    }
  }
  const parts: string[] = [];
  if (newMatches.length) parts.push(`新检出并吻合：${newMatches.join("、")}`);
  if (newContradictions.length) parts.push(`新增缺线矛盾：${newContradictions.join("、")}`);
  if (resolved.length) parts.push(`${resolved.length} 条原矛盾因处理/覆盖变化解除`);
  if (previous.overall !== next.overall) {
    parts.push(`总体状态由「${statusLabel(previous.overall)}」更新为「${statusLabel(next.overall)}」`);
  }
  if (!parts.length) parts.push("新增数据后重算，结论与上一版一致（读数/上限更精确）。");
  return parts.join("；") + "。";
}

export function statusLabel(status: OverallStatus) {
  return status === "identified" ? "已识别" : status === "mixed" ? "仍有混合" : "覆盖不足";
}

export function verdictLabel(verdict: HypothesisVerdict) {
  switch (verdict) {
    case "identified":
      return "已识别";
    case "excluded":
      return "缺线排除";
    case "coverage-limited":
      return "覆盖不足";
    case "weak":
      return "证据薄弱";
  }
}
