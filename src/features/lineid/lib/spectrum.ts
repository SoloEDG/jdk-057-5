import type {
  DetectedLine,
  InterferenceLine,
  LidFilter,
  LineObservation,
} from "../model/types";
import { designationForFrequency } from "../model/scenario";

export function bandLo(observation: LineObservation) {
  return observation.band.centerMHz - observation.band.spanMHz / 2;
}

export function bandHi(observation: LineObservation) {
  return observation.band.centerMHz + observation.band.spanMHz / 2;
}

export function channelWidth(observation: LineObservation) {
  return observation.band.spanMHz / observation.band.channels;
}

export function frequencyAtChannel(observation: LineObservation, index: number) {
  const width = channelWidth(observation);
  return bandLo(observation) + (index + 0.5) * width;
}

export function channelAtFrequency(observation: LineObservation, frequencyMHz: number) {
  const width = channelWidth(observation);
  return Math.max(
    0,
    Math.min(
      observation.band.channels - 1,
      Math.floor((frequencyMHz - bandLo(observation)) / width),
    ),
  );
}

/** 过滤前：全部积分行的平均原始读数 */
export function rawMeanSpectrum(observation: LineObservation): number[] {
  const n = observation.rows[0]?.length ?? 0;
  const output = new Array<number>(n).fill(0);
  for (const row of observation.rows) {
    for (let i = 0; i < n; i++) output[i] += row[i] / observation.rows.length;
  }
  return output;
}

/** 稳健噪声估计：中位绝对偏差 × 1.4826（峰与 RFI 只占少量频格） */
export function robustNoiseSigma(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const deviations = values.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
  const mad = deviations[Math.floor(deviations.length / 2)] ?? 0;
  return Math.max(1e-4, 1.4826 * mad);
}

export interface ProcessedSpectrum {
  raw: number[];
  processed: number[];
  sigma: number;
  ul3: number;
  /** 被陷波置零的频格 */
  notchedBins: boolean[];
  smoothedBins: boolean[];
}

/**
 * 处理管线：原始行平均 → 盒式平滑 → 已知干扰陷波置零。
 * 原始读数始终保留，供“回查过滤前读数”。
 */
export function processObservation(
  observation: LineObservation,
  filter: LidFilter,
  rfi: InterferenceLine[],
): ProcessedSpectrum {
  const raw = rawMeanSpectrum(observation);
  const radius = Math.max(0, Math.round(filter.smooth));
  const smoothed = raw.map((_, index) => {
    const start = Math.max(0, index - radius);
    const end = Math.min(raw.length, index + radius + 1);
    let sum = 0;
    for (let i = start; i < end; i++) sum += raw[i];
    return sum / (end - start);
  });

  const activeMasks = rfi.filter((item) => item.enabled);
  const notchedBins = new Array<boolean>(raw.length).fill(false);
  const processed = smoothed.map((value, index) => {
    const f = frequencyAtChannel(observation, index);
    const blocked = activeMasks.some(
      (item) => Math.abs(f - item.frequencyMHz) <= item.maskHalfMHz,
    );
    if (filter.notch && blocked) {
      notchedBins[index] = true;
      return 0;
    }
    return value;
  });

  const sigma = robustNoiseSigma(raw);
  return {
    raw,
    processed,
    sigma,
    ul3: 3 * sigma,
    notchedBins,
    smoothedBins: new Array<boolean>(raw.length).fill(radius > 0),
  };
}

interface Peak {
  index: number;
  frequencyMHz: number;
  peak: number;
  channelWidthMHz: number;
  snr: number;
  rfiId?: string;
}

/** 同一宽线翼上的局部峰合并距离 MHz（小于该间隔的峰只保留最强者） */
const PEAK_SEPARATION_MHZ = 16;

/** 在处理后频谱上找局部峰，抛物线插值得到质心与峰高，并抑制宽线翼上的次级峰 */
export function findPeaks(
  observation: LineObservation,
  processed: number[],
  sigma: number,
  threshold: number,
  rfi: InterferenceLine[],
): Peak[] {
  const width = channelWidth(observation);
  const rawPeaks: Peak[] = [];
  for (let i = 1; i < processed.length - 1; i++) {
    const value = processed[i];
    if (value < threshold) continue;
    if (!(value >= processed[i - 1] && value > processed[i + 1])) continue;
    // 抛物线插值
    const y0 = processed[i - 1];
    const y1 = processed[i];
    const y2 = processed[i + 1];
    const denom = y0 - 2 * y1 + y2;
    let offset = 0;
    let apex = y1;
    if (denom < 0) {
      offset = 0.5 * ((y0 - y2) / denom);
      offset = Math.max(-1, Math.min(1, offset));
      apex = y1 - 0.25 * (y0 - y2) * offset;
    }
    const frequency = bandLo(observation) + (i + 0.5 + offset) * width;
    const mask = rfi.find(
      (item) => item.enabled && Math.abs(frequency - item.frequencyMHz) <= item.maskHalfMHz,
    );
    rawPeaks.push({
      index: i,
      frequencyMHz: frequency,
      peak: Math.max(y1, apex),
      channelWidthMHz: width,
      snr: apex / sigma,
      rfiId: mask?.id,
    });
  }

  // 最强峰优先的非极大抑制：宽高斯翼上的噪声小峰与主峰距离小于阈值时丢弃
  const ordered = rawPeaks.slice().sort((a, b) => b.peak - a.peak);
  const accepted: Peak[] = [];
  for (const peak of ordered) {
    const crowded = accepted.some(
      (kept) => Math.abs(kept.frequencyMHz - peak.frequencyMHz) < PEAK_SEPARATION_MHZ,
    );
    if (!crowded) accepted.push(peak);
  }
  // 对保留峰做强度加权质心精修（窗口约 ±14 MHz），降低单峰插值在宽线上的偏差
  for (const peak of accepted) {
    const halfBins = Math.max(3, Math.ceil(14 / width));
    let weightSum = 0;
    let moment = 0;
    for (let offset = -halfBins; offset <= halfBins; offset++) {
      const index = peak.index + offset;
      if (index < 0 || index >= processed.length) continue;
      const weight = Math.max(0, processed[index]);
      weightSum += weight;
      moment += weight * (bandLo(observation) + (index + 0.5) * width);
    }
    if (weightSum > 0) peak.frequencyMHz = moment / weightSum;
  }
  return accepted.sort((a, b) => a.frequencyMHz - b.frequencyMHz);
}

/** 对全部观测提峰并按频率合并（容差内视为同一条线） */
export function extractLines(
  observations: LineObservation[],
  filter: LidFilter,
  rfi: InterferenceLine[],
): { lines: DetectedLine[]; perObservation: Map<string, ReturnType<typeof processObservation>> } {
  const perObservation = new Map<string, ProcessedSpectrum>();
  const allPeaks: { peak: Peak; observation: LineObservation }[] = [];
  for (const observation of observations) {
    const processed = processObservation(observation, filter, rfi);
    perObservation.set(observation.id, processed);
    const peaks = findPeaks(
      observation,
      processed.processed,
      processed.sigma,
      filter.threshold,
      rfi,
    );
    for (const peak of peaks) allPeaks.push({ peak, observation });
  }

  const mergeTolMHz = 12;
  const clusters: {
    frequency: number;
    peak: number;
    snr: number;
    channelWidth: number;
    observationId: string;
    mergedIds: string[];
    rfiId?: string;
    isRfi: boolean;
    designation?: string;
  }[] = [];

  for (const item of allPeaks) {
    const existing = clusters.find(
      (cluster) => Math.abs(cluster.frequency - item.peak.frequencyMHz) <= mergeTolMHz,
    );
    if (!existing) {
      clusters.push({
        frequency: item.peak.frequencyMHz,
        peak: item.peak.peak,
        snr: item.peak.snr,
        channelWidth: item.peak.channelWidthMHz,
        observationId: item.observation.id,
        mergedIds: [item.observation.id],
        rfiId: item.peak.rfiId,
        isRfi: Boolean(item.peak.rfiId),
      });
    } else {
      existing.mergedIds.push(item.observation.id);
      // 以峰高最高的读数为主记录
      if (item.peak.peak > existing.peak) {
        existing.frequency = item.peak.frequencyMHz;
        existing.peak = item.peak.peak;
        existing.snr = item.peak.snr;
        existing.channelWidth = item.peak.channelWidthMHz;
        existing.observationId = item.observation.id;
      }
      if (item.peak.rfiId) {
        existing.rfiId = item.peak.rfiId;
        existing.isRfi = true;
      }
    }
  }

  clusters.sort((a, b) => a.frequency - b.frequency);
  const lines: DetectedLine[] = clusters.map((cluster, index) => ({
    id: `line-${index + 1}`,
    designation: cluster.isRfi ? undefined : designationForFrequency(cluster.frequency),
    frequencyMHz: cluster.frequency,
    peak: cluster.peak,
    channelWidthMHz: cluster.channelWidth,
    snr: cluster.snr,
    observationId: cluster.observationId,
    mergedObservationIds: [...new Set(cluster.mergedIds)],
    isRfi: cluster.isRfi,
    rfiId: cluster.rfiId,
  }));
  return { lines, perObservation };
}

/** 频率处的覆盖与最优（最低）3σ 上限 */
export function coverageAt(
  observations: LineObservation[],
  perObservation: Map<string, ProcessedSpectrum>,
  frequencyMHz: number,
): { covered: boolean; ul3?: number; observationId?: string; band?: [number, number] } {
  let best: { ul3: number; observationId: string; band: [number, number] } | undefined;
  for (const observation of observations) {
    const lo = bandLo(observation);
    const hi = bandHi(observation);
    if (frequencyMHz < lo - 0.5 || frequencyMHz > hi + 0.5) continue;
    const processed = perObservation.get(observation.id);
    if (!processed) continue;
    if (!best || processed.ul3 < best.ul3) {
      best = {
        ul3: processed.ul3,
        observationId: observation.id,
        band: [lo, hi],
      };
    }
  }
  return best ? { covered: true, ...best } : { covered: false };
}
