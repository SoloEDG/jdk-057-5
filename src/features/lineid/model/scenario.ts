import type {
  InterferenceLine,
  LineObservation,
  ReceiverBand,
  Transition,
} from "./types";

/** 场景基准频率（MHz） */
export const SCENARIO = {
  /** 最强共用线 D0 */
  anchorFreqMHz: 88500.0,
  /** 未归属弱线 D3（实为 C 团 CS 锚线） */
  weakLineFreqMHz: 89056.1,
  /** 已知干扰载波 RFI-1 */
  rfiFreqMHz: 88720.0,
  rfiMaskHalfMHz: 18,
  /** 初始窄带 B1 */
  initialBand: { centerMHz: 88500, spanMHz: 3400, channels: 1024 } satisfies ReceiverBand,
  initialRows: 6,
  /** 每积分行噪声标准差（强度单位） */
  rowNoiseSigma: 0.16,
};

export const DEFAULT_CATALOG: Transition[] = [
  // ---------- 组合 A：HCO⁺ 系（真实红移团块 z≈0.00778） ----------
  {
    id: "a-hco",
    comboId: "combo-a",
    comboName: "A · HCO⁺ 致密组合",
    molecule: "HCO⁺",
    transition: "J=1–0",
    restMHz: 89188.5253,
    relNom: 1,
    relMin: 0.9,
    relMax: 1.1,
    anchor: true,
    enabled: true,
    builtin: true,
  },
  {
    id: "a-hcn",
    comboId: "combo-a",
    comboName: "A · HCO⁺ 致密组合",
    molecule: "HCN",
    transition: "J=1–0",
    restMHz: 88631.6023,
    relNom: 0.24,
    relMin: 0.12,
    relMax: 0.42,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "a-hnc",
    comboId: "combo-a",
    comboName: "A · HCO⁺ 致密组合",
    molecule: "HNC",
    transition: "J=1–0",
    restMHz: 90663.564,
    relNom: 0.18,
    relMin: 0.08,
    relMax: 0.32,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    // 静止频率按 zA 与 RFI 位置标定，用于演示“伴线被已知干扰遮住”
    id: "a-meoh",
    comboId: "combo-a",
    comboName: "A · HCO⁺ 致密组合",
    molecule: "CH₃OH",
    transition: "5₁–4₀ E",
    restMHz: 89410.24,
    relNom: 0.1,
    relMin: 0.05,
    relMax: 0.2,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "a-cs",
    comboId: "combo-a",
    comboName: "A · HCO⁺ 致密组合",
    molecule: "CS",
    transition: "J=2–1",
    restMHz: 97980.953,
    relNom: 0.35,
    relMin: 0.2,
    relMax: 0.6,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "a-n2h",
    comboId: "combo-a",
    comboName: "A · HCO⁺ 致密组合",
    molecule: "N₂H⁺",
    transition: "J=1–0",
    restMHz: 93173.7,
    relNom: 0.3,
    relMin: 0.15,
    relMax: 0.5,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "a-sio",
    comboId: "combo-a",
    comboName: "A · HCO⁺ 致密组合",
    molecule: "SiO",
    transition: "J=2–1",
    restMHz: 86846.96,
    relNom: 0.16,
    relMin: 0.08,
    relMax: 0.3,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "a-hn13c",
    comboId: "combo-a",
    comboName: "A · HCO⁺ 致密组合",
    molecule: "HN¹³C",
    transition: "J=1–0",
    restMHz: 87090.85,
    relNom: 0.08,
    relMin: 0.04,
    relMax: 0.16,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  // ---------- 组合 B：HCN 组合（与 A 共用最强线 D0 的简并候选，实为跨红移巧合） ----------
  {
    id: "b-hcn",
    comboId: "combo-b",
    comboName: "B · HCN 组合（共用最强线）",
    molecule: "HCN",
    transition: "J=1–0",
    restMHz: 88631.6023,
    relNom: 1,
    relMin: 0.9,
    relMax: 1.1,
    anchor: true,
    enabled: true,
    builtin: true,
  },
  {
    id: "b-hco",
    comboId: "combo-b",
    comboName: "B · HCN 组合（共用最强线）",
    molecule: "HCO⁺",
    transition: "J=1–0",
    restMHz: 89188.5253,
    relNom: 0.16,
    relMin: 0.08,
    relMax: 0.3,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "b-hn13c",
    comboId: "combo-b",
    comboName: "B · HCN 组合（共用最强线）",
    molecule: "HN¹³C",
    transition: "J=1–0",
    restMHz: 87090.85,
    relNom: 0.22,
    relMin: 0.12,
    relMax: 0.4,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "b-sio",
    comboId: "combo-b",
    comboName: "B · HCN 组合（共用最强线）",
    molecule: "SiO",
    transition: "J=2–1",
    restMHz: 86846.96,
    relNom: 0.3,
    relMin: 0.15,
    relMax: 0.5,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "b-hnc",
    comboId: "combo-b",
    comboName: "B · HCN 组合（共用最强线）",
    molecule: "HNC",
    transition: "J=1–0",
    restMHz: 90663.564,
    relNom: 0.2,
    relMin: 0.1,
    relMax: 0.35,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "b-h13cn",
    comboId: "combo-b",
    comboName: "B · HCN 组合（共用最强线）",
    molecule: "H¹³CN",
    transition: "J=1–0",
    restMHz: 86339.92,
    relNom: 0.1,
    relMin: 0.05,
    relMax: 0.2,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  // ---------- 组合 C：高红移 CS/CO 组合（D3 的真实归属，补拍 B4 后证认） ----------
  {
    id: "c-cs",
    comboId: "combo-c",
    comboName: "C · 高红移 CS/CO 组合",
    molecule: "CS",
    transition: "J=2–1",
    restMHz: 97980.953,
    relNom: 1,
    relMin: 0.9,
    relMax: 1.1,
    anchor: true,
    enabled: true,
    builtin: true,
  },
  {
    id: "c-13co",
    comboId: "combo-c",
    comboName: "C · 高红移 CS/CO 组合",
    molecule: "¹³CO",
    transition: "J=1–0",
    restMHz: 110201.354,
    relNom: 1.5,
    relMin: 1.0,
    relMax: 2.2,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "c-c18o",
    comboId: "combo-c",
    comboName: "C · 高红移 CS/CO 组合",
    molecule: "C¹⁸O",
    transition: "J=1–0",
    restMHz: 109782.173,
    relNom: 0.55,
    relMin: 0.3,
    relMax: 0.8,
    anchor: false,
    enabled: true,
    builtin: true,
  },
  {
    id: "c-co",
    comboId: "combo-c",
    comboName: "C · 高红移 CS/CO 组合",
    molecule: "CO",
    transition: "J=1–0",
    restMHz: 115271.202,
    relNom: 2,
    relMin: 1.2,
    relMax: 3,
    anchor: false,
    enabled: true,
    builtin: true,
  },
];

export const DEFAULT_RFI: InterferenceLine[] = [
  {
    id: "rfi-1",
    name: "已知地面载波 RFI-1（台站发射）",
    frequencyMHz: SCENARIO.rfiFreqMHz,
    maskHalfMHz: SCENARIO.rfiMaskHalfMHz,
    enabled: true,
  },
];

/** 合成数据中真实存在的发射线（生成观测时按频段注入；B 的缺线位刻意不注入） */
export interface TruthEmission {
  id: string;
  frequencyMHz: number;
  amplitude: number;
  sigmaMHz: number;
  rfi?: boolean;
}

export const TRUTH_EMISSIONS: TruthEmission[] = [
  { id: "truth-d0", frequencyMHz: 88500.0, amplitude: 4.6, sigmaMHz: 10 },
  { id: "truth-d1", frequencyMHz: 87947.38, amplitude: 1.15, sigmaMHz: 9 },
  { id: "truth-d2", frequencyMHz: 89963.65, amplitude: 0.85, sigmaMHz: 9 },
  { id: "truth-d3", frequencyMHz: 89056.1, amplitude: 0.62, sigmaMHz: 8 },
  { id: "truth-masked", frequencyMHz: 88720.06, amplitude: 0.5, sigmaMHz: 8 },
  { id: "truth-rfi", frequencyMHz: 88720.0, amplitude: 9.0, sigmaMHz: 1.6, rfi: true },
  // B2 下沿补拍
  { id: "truth-d4", frequencyMHz: 86176.51, amplitude: 0.72, sigmaMHz: 8 },
  { id: "truth-d5", frequencyMHz: 86418.52, amplitude: 0.36, sigmaMHz: 7 },
  // B4 高红移补拍
  { id: "truth-d6", frequencyMHz: 99782.37, amplitude: 0.42, sigmaMHz: 8 },
  { id: "truth-d7", frequencyMHz: 100163.37, amplitude: 0.95, sigmaMHz: 9 },
];

/** 检出谱线的语义标号（与日志/脚本叙述一致），按真值频率标定 */
export const LINE_DESIGNATIONS: { frequencyMHz: number; label: string }[] = [
  { frequencyMHz: 88500.0, label: "D0" },
  { frequencyMHz: 87947.38, label: "D1" },
  { frequencyMHz: 89963.65, label: "D2" },
  { frequencyMHz: 89056.1, label: "D3" },
  { frequencyMHz: 86176.51, label: "D4" },
  { frequencyMHz: 86418.52, label: "D5" },
  { frequencyMHz: 99782.37, label: "D6" },
  { frequencyMHz: 100163.37, label: "D7" },
];

export function designationForFrequency(frequencyMHz: number): string | undefined {
  let best: string | undefined;
  let bestDelta = 6;
  for (const item of LINE_DESIGNATIONS) {
    const delta = Math.abs(item.frequencyMHz - frequencyMHz);
    if (delta < bestDelta) {
      bestDelta = delta;
      best = item.label;
    }
  }
  return best;
}

export interface SupplementPreset {
  id: string;
  testId: string;
  title: string;
  band: ReceiverBand;
  rows: number;
  reason: string;
  expect: string;
}

export const SUPPLEMENT_PRESETS: SupplementPreset[] = [
  {
    id: "sup-low",
    testId: "supplement-low",
    title: "下沿补拍 86.00–87.00 GHz",
    band: { centerMHz: 86500, spanMHz: 1000, channels: 512 },
    rows: 6,
    reason:
      "补拍下沿频段 B2（86.000–87.000 GHz）：检验 A 的 SiO(2–1)@86176.5、HN¹³C@86418.5，以及 B 的 SiO(2–1)@86718.0 缺线位。",
    expect: "A 新增 2 条伴线；B 的 SiO 预测位构成第二条缺线证据",
  },
  {
    id: "sup-up",
    testId: "supplement-up",
    title: "上沿补拍 90.20–91.10 GHz",
    band: { centerMHz: 90650, spanMHz: 900, channels: 512 },
    rows: 6,
    reason:
      "补拍上沿频段 B3（90.200–91.100 GHz）：检验组合 B 的 HNC(1–0) 预测位 90528.9 MHz。",
    expect: "B 的 HNC 覆盖位仍无检出，排除证据进一步加强",
  },
  {
    id: "sup-z",
    testId: "supplement-z",
    title: "高红移追踪 99.70–100.50 GHz",
    band: { centerMHz: 100100, spanMHz: 800, channels: 512 },
    rows: 6,
    reason:
      "补拍 B4（99.700–100.500 GHz）：追踪未归属弱线 D3@89056.1 对应 C 团 CS(2–1)、z≈0.1002 的 ¹³CO/C¹⁸O 伴线区。",
    expect: "检出 ¹³CO@100163.4 与 C¹⁸O@99782.4，D3 证认为第二团气体",
  },
  {
    id: "sup-deep",
    testId: "supplement-deep",
    title: "加深初始窄带 86.80–90.20 GHz（16 积分行）",
    band: { ...SCENARIO.initialBand },
    rows: 16,
    reason:
      "对初始窄带 B1 加深积分（16 行）：降低 3σ 检出上限，复核 B 的 HN¹³C 缺线结论与 D3 读数。",
    expect: "检出上限下降；缺线结论维持，D0–D3 读数更精确",
  },
];

/** 每个组合默认的锚线提示频率（场景编排：A/B 共用 D0，C 锚定 D3） */
export const ANCHOR_HINTS: Record<string, number> = {
  "combo-a": SCENARIO.anchorFreqMHz,
  "combo-b": SCENARIO.anchorFreqMHz,
  "combo-c": SCENARIO.weakLineFreqMHz,
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 由频段生成一条合成观测的全部原始积分行（过滤前读数） */
export function synthesizeObservation(params: {
  id: string;
  label: string;
  kind: LineObservation["kind"];
  seq: number;
  band: ReceiverBand;
  rows: number;
  clock: number;
  reason?: string;
}): LineObservation {
  const { band } = params;
  const lo = band.centerMHz - band.spanMHz / 2;
  const hi = band.centerMHz + band.spanMHz / 2;
  const width = band.spanMHz / band.channels;
  const rng = mulberry32(hashString(params.id));
  const rows: number[][] = Array.from({ length: params.rows }, (_, row) => {
    const values = new Array<number>(band.channels);
    for (let i = 0; i < band.channels; i++) {
      const f = lo + (i + 0.5) * width;
      // Box–Muller 高斯噪声（每行独立）
      const u1 = Math.max(1e-9, rng());
      const u2 = rng();
      const noise = SCENARIO.rowNoiseSigma * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      let value = 0.04 + noise;
      for (const emission of TRUTH_EMISSIONS) {
        if (emission.frequencyMHz < lo - width || emission.frequencyMHz > hi + width) continue;
        const d = (f - emission.frequencyMHz) / emission.sigmaMHz;
        value += emission.amplitude * Math.exp(-0.5 * d * d);
      }
      values[i] = value;
    }
    return values;
  });
  return { ...params, band: { ...band }, rows };
}

/** 首次加载时的初始观测 */
export function createInitialObservation(): LineObservation {
  return synthesizeObservation({
    id: "obs-b1-initial",
    label: "初始窄带 B1 · 86.80–90.20 GHz",
    kind: "initial",
    seq: 1,
    band: SCENARIO.initialBand,
    rows: SCENARIO.initialRows,
    clock: 0,
  });
}
