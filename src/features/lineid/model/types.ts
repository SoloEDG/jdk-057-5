// 谱线红移联合证认工作台 —— 领域模型

export type LidLogKind = "identified" | "mixed" | "coverage" | "system";

/** 已知跃迁线表中的一行：某候选分子组合内的一条已知跃迁及其相对强度允许范围 */
export interface Transition {
  id: string;
  /** 所属候选分子组合 id（同一物理跃迁可在不同组合中承担不同角色） */
  comboId: string;
  comboName: string;
  molecule: string;
  transition: string;
  /** 静止频率 MHz */
  restMHz: number;
  /** 相对该组合锚线峰高的名义比值 */
  relNom: number;
  /** 相对强度允许范围下限 */
  relMin: number;
  /** 相对强度允许范围上限 */
  relMax: number;
  /** 是否为该组合的锚线（与观测到的最强线配对） */
  anchor: boolean;
  enabled: boolean;
  builtin?: boolean;
}

/** 已知干扰（地面载波 / RFI）及其掩蔽半宽 */
export interface InterferenceLine {
  id: string;
  name: string;
  frequencyMHz: number;
  /** 掩蔽半宽 MHz：预测线落入 [f-w, f+w] 即视为被已知干扰遮住 */
  maskHalfMHz: number;
  enabled: boolean;
}

/** 一次观测的实际接收频段 */
export interface ReceiverBand {
  centerMHz: number;
  spanMHz: number;
  channels: number;
}

/** 一次观测：若干积分行的原始（过滤前）读数 */
export interface LineObservation {
  id: string;
  label: string;
  kind: "initial" | "supplement";
  seq: number;
  /** 补观测时填写的更新原因 */
  reason?: string;
  band: ReceiverBand;
  /** rows[row][channel]，原始未滤波强度 */
  rows: number[][];
  /** 模拟时钟（秒），用于日志排序展示 */
  clock: number;
}

/** 检出的谱线（跨观测合并后） */
export interface DetectedLine {
  id: string;
  /** 场景语义标号（D0–D7），由频率与内置真值标定；未匹配时回退为频序编号 */
  designation?: string;
  frequencyMHz: number;
  /** 抛物线插值得到的峰高（过滤后谱单位） */
  peak: number;
  /** 质心插值附近的频格宽度估计 MHz */
  channelWidthMHz: number;
  snr: number;
  /** 主要来源观测 */
  observationId: string;
  /** 合并到该线的全部观测 */
  mergedObservationIds: string[];
  isRfi: boolean;
  rfiId?: string;
}

export function lineLabel(line: DetectedLine): string {
  return line.designation ?? line.id.replace("line-", "D");
}

export type PredStatus =
  | "matched" // 在容差内找到检出线且强度比在允许范围
  | "ratio-mismatch" // 找到线但强度比超出允许范围
  | "masked" // 落入已知干扰掩蔽区，允许被遮住
  | "uncovered" // 预测位置不在任何已观测频段（带外，不得判无发射）
  | "missing-contradiction" // 已覆盖、无检出，且预测强度下限高于 3σ 上限 → 缺线排除证据
  | "missing-consistent" // 已覆盖、无检出，但预测强度整体低于检出上限
  | "missing-marginal"; // 已覆盖、无检出，预测区间与上限交叠

export interface PredictionEvidence {
  key: string;
  transitionId: string;
  comboId: string;
  comboName: string;
  molecule: string;
  transitionLabel: string;
  restMHz: number;
  z: number;
  predictedMHz: number;
  relNom: number;
  relMin: number;
  relMax: number;
  /** 由锚线实测峰高 × 相对范围得到的预测峰高区间 */
  expectedPeakLow: number;
  expectedPeakHigh: number;
  status: PredStatus;
  matchedLineId?: string;
  matchedFrequencyMHz?: number;
  measuredRatio?: number;
  deltaMHz?: number;
  /** 该位置适用的 3σ 检出上限（峰高单位） */
  ul3?: number;
  ulObservationId?: string;
  coverObservationId?: string;
  coverBand?: [number, number];
  maskId?: string;
  maskName?: string;
  note?: string;
}

export type HypothesisVerdict = "identified" | "excluded" | "coverage-limited" | "weak";

export interface Hypothesis {
  id: string;
  comboId: string;
  comboName: string;
  anchorTransitionId: string;
  anchorLineId: string;
  anchorFrequencyMHz: number;
  anchorRestMHz: number;
  anchorPeak: number;
  z: number;
  /** 全部配对线频率不确定度相交后的相容红移区间 */
  zLow: number;
  zHigh: number;
  vLowKms: number;
  vHighKms: number;
  vKms: number;
  predictions: PredictionEvidence[];
  matchedCount: number;
  contradictionCount: number;
  maskedCount: number;
  uncoveredCount: number;
  missingCount: number;
  ratioMismatchCount: number;
  unexplainedLineIds: string[];
  /** 哪些检出线被该假设的预测所声称 */
  claimedLineIds: string[];
  verdict: HypothesisVerdict;
  verdictReason: string;
  score: number;
}

export interface CoverageInfo {
  observationId: string;
  label: string;
  kind: "initial" | "supplement";
  loMHz: number;
  hiMHz: number;
  centerMHz: number;
  spanMHz: number;
  channels: number;
  rowCount: number;
  noiseSigma: number;
  ul3: number;
  clock: number;
}

export interface MixedComponent {
  comboId: string;
  comboName: string;
  z: number;
  zLow: number;
  zHigh: number;
  vKms: number;
  verdict: HypothesisVerdict;
  lineIds: string[];
  evidenceKeys: string[];
}

export interface MixedAnalysis {
  components: MixedComponent[];
  /** 每条检出线被哪些假设声称（含被排除的简并假设） */
  claimMap: Record<string, string[]>;
  unassignedLineIds: string[];
  sharedAnchorLineIds: string[];
  summary: string;
}

export type OverallStatus = "identified" | "mixed" | "coverage";

export interface MatchResult {
  lines: DetectedLine[];
  molecularLines: DetectedLine[];
  hypotheses: Hypothesis[];
  coverage: CoverageInfo[];
  mixed: MixedAnalysis;
  overall: OverallStatus;
  overallText: string;
  noiseSigma: number;
  analyzedAt: number;
}

export interface LidFilter {
  /** 平滑半径（频格） */
  smooth: number;
  /** 是否启用已知干扰陷波/置零 */
  notch: boolean;
  /** 候选峰绝对峰高门槛 */
  threshold: number;
}

export interface LidLogEntry {
  id: string;
  time: number;
  kind: LidLogKind;
  text: string;
  snapshotId?: string;
  /** 点击日志可定位的解释目标 */
  target?: InspectorTarget;
}

export interface AnalysisSnapshot {
  id: string;
  seq: number;
  title: string;
  reason: string;
  clock: number;
  observationIds: string[];
  catalog: Transition[];
  rfi: InterferenceLine[];
  filter: LidFilter;
  result: MatchResult;
  overall: OverallStatus;
}

/** 解释回查目标：预测证据 / 检出线 / 某条观测频段 */
export type InspectorTarget =
  | { kind: "prediction"; evidenceKey: string; resultSnapshotId?: string }
  | { kind: "line"; lineId: string; resultSnapshotId?: string }
  | { kind: "observation"; observationId: string };

export const SPEED_OF_LIGHT_KMS = 299792.458;

export function redshiftFromFrequency(restMHz: number, observedMHz: number) {
  return restMHz / observedMHz - 1;
}

export function frequencyFromRedshift(restMHz: number, z: number) {
  return restMHz / (1 + z);
}

export function zToVelocityKms(z: number) {
  return SPEED_OF_LIGHT_KMS * z;
}

export function formatMHz(value: number, digits = 3) {
  return value.toFixed(digits);
}

export function formatGHz(mhz: number, digits = 4) {
  return (mhz / 1000).toFixed(digits);
}

export function formatZ(z: number) {
  const ppm = z * 1e6;
  if (Math.abs(ppm) >= 1000) return `${(z * 1e3).toFixed(3)}×10⁻³`;
  return `${ppm.toFixed(1)} ppm`;
}
