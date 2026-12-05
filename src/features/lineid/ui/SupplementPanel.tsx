import { useState } from "react";
import { SUPPLEMENT_PRESETS } from "../model/scenario";
import type { SupplementRequest } from "../useLineId";
import type { LineIdApi } from "../useLineId";

export function SupplementPanel({ api }: { api: LineIdApi }) {
  const [open, setOpen] = useState(false);
  const [centerGHz, setCenterGHz] = useState(100.1);
  const [spanGHz, setSpanGHz] = useState(0.8);
  const [channels, setChannels] = useState(512);
  const [rows, setRows] = useState(6);
  const [reason, setReason] = useState("自定义补观测：扩展覆盖以检验候选组合的伴线/缺线预测。");
  const [lastSeq, setLastSeq] = useState<number | null>(null);

  function runPreset(presetId: string) {
    const preset = SUPPLEMENT_PRESETS.find((item) => item.id === presetId)!;
    const snapshot = api.addSupplement({
      label: `补拍 ${preset.title}`,
      band: { ...preset.band },
      rows: preset.rows,
      reason: preset.reason,
      presetId: preset.id,
    });
    setLastSeq(snapshot.seq);
  }

  function runCustom() {
    const request: SupplementRequest = {
      label: `自定义补拍 ${centerGHz.toFixed(3)} GHz ± ${(spanGHz / 2).toFixed(3)}`,
      band: { centerMHz: centerGHz * 1000, spanMHz: spanGHz * 1000, channels },
      rows,
      reason: reason.trim() || "自定义补观测。",
    };
    const snapshot = api.addSupplement(request);
    setLastSeq(snapshot.seq);
    setOpen(false);
  }

  return (
    <section className="lid-card lid-supplement" data-testid="supplement-panel">
      <div className="lid-card-head">
        <h2>
          补观测 <span>新频段 / 加深积分</span>
        </h2>
      </div>
      <p className="lid-note lid-note-tight">
        补拍后自动重算并冻结新版本；<strong>v1 原判断依据与更新原因始终保留</strong>。带外位置永远不会被当作未检出。
      </p>
      <div className="lid-preset-list">
        {SUPPLEMENT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            className="lid-preset-btn"
            data-testid={preset.testId}
            onClick={() => runPreset(preset.id)}
          >
            <strong>{preset.title}</strong>
            <span>{preset.expect}</span>
          </button>
        ))}
      </div>
      <button className="full lid-custom-open" onClick={() => setOpen(true)} data-testid="open-custom-supplement">
        自定义频段 / 积分行数…
      </button>
      {lastSeq !== null && <p className="lid-success-text">已生成判断版本 v{lastSeq}，见右侧历史与日志。</p>}

      {open && (
        <div className="lid-modal-backdrop" onClick={() => setOpen(false)}>
          <div className="lid-modal lid-supplement-dialog" role="dialog" aria-modal="true" aria-label="自定义补观测" onClick={(event) => event.stopPropagation()}>
            <header className="lid-modal-head">
              <h2>自定义补观测</h2>
              <button className="lid-modal-close" onClick={() => setOpen(false)} aria-label="关闭">
                ✕
              </button>
            </header>
            <div className="lid-form-grid">
              <label>
                中心频率 / GHz
                <input type="number" step="0.001" value={centerGHz} onChange={(e) => setCenterGHz(Number(e.target.value))} aria-label="中心频率 GHz" />
              </label>
              <label>
                带宽 / GHz
                <input type="number" step="0.01" min="0.05" value={spanGHz} onChange={(e) => setSpanGHz(Number(e.target.value))} aria-label="带宽 GHz" />
              </label>
              <label>
                频格数
                <input type="number" step="64" min="64" value={channels} onChange={(e) => setChannels(Number(e.target.value))} aria-label="频格数" />
              </label>
              <label>
                积分行数
                <input type="number" step="1" min="1" max="32" value={rows} onChange={(e) => setRows(Number(e.target.value))} aria-label="积分行数" />
              </label>
            </div>
            <label>
              更新原因（写入版本历史与日志）
              <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="更新原因" />
            </label>
            <div className="actions lid-dialog-actions">
              <button onClick={() => setOpen(false)}>取消</button>
              <button className="primary" onClick={runCustom} data-testid="confirm-custom-supplement">
                执行补拍并生成新版本
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
