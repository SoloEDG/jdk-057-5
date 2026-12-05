import { useState } from "react";
import type { InterferenceLine, Transition } from "../model/types";
import type { LineIdApi } from "../useLineId";

function NumberCell({
  value,
  onCommit,
  step,
  ariaLabel,
  width = 78,
}: {
  value: number;
  onCommit: (value: number) => void;
  step?: string;
  ariaLabel: string;
  width?: number;
}) {
  return (
    <input
      aria-label={ariaLabel}
      type="number"
      step={step ?? "any"}
      defaultValue={value}
      key={value}
      style={{ width }}
      onBlur={(event) => {
        const next = Number(event.target.value);
        if (Number.isFinite(next) && next !== value) onCommit(next);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") (event.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function CatalogPanel({
  api,
  onInspectObservation,
}: {
  api: LineIdApi;
  onInspectObservation?: (observationId: string) => void;
}) {
  const { catalog, rfi, patchTransition, addTransition, removeTransition, resetCatalogTable, patchRfi, addRfi, removeRfi } = api;
  const [adding, setAdding] = useState(false);
  const [newComboName, setNewComboName] = useState("");
  const [form, setForm] = useState({
    comboId: "combo-a",
    comboName: "A · HCO⁺ 致密组合",
    molecule: "",
    transition: "J=1–0",
    restMHz: 90000,
    relNom: 1,
    relMin: 0.5,
    relMax: 1.5,
    anchor: false,
  });
  const [rfiForm, setRfiForm] = useState({ name: "", frequencyMHz: 88720, maskHalfMHz: 18 });

  const combos = [...new Map(catalog.map((row) => [row.comboId, row.comboName])).entries()].map(
    ([id, name]) => ({ id, name }),
  );

  function submitTransition() {
    if (!form.molecule.trim() || !Number.isFinite(form.restMHz)) return;
    let comboId = form.comboId;
    let comboName = form.comboName;
    if (form.comboId === "__new__") {
      comboId = `combo-${Date.now().toString(36)}`;
      comboName = newComboName.trim() || "自定义组合";
    }
    const created = addTransition({
      comboId,
      comboName,
      molecule: form.molecule.trim(),
      transition: form.transition.trim() || "—",
      restMHz: form.restMHz,
      relNom: form.relNom,
      relMin: Math.min(form.relMin, form.relNom),
      relMax: Math.max(form.relMax, form.relNom),
      anchor: form.anchor,
      enabled: true,
    });
    if (form.anchor) {
      catalog
        .filter((row) => row.comboId === comboId && row.id !== created.id)
        .forEach((row) => patchTransition(row.id, { anchor: false }));
    }
    setAdding(false);
    setForm((current) => ({ ...current, molecule: "" }));
  }

  function submitRfi() {
    if (!rfiForm.name.trim()) return;
    addRfi({
      name: rfiForm.name.trim(),
      frequencyMHz: rfiForm.frequencyMHz,
      maskHalfMHz: rfiForm.maskHalfMHz,
      enabled: true,
    });
    setRfiForm({ name: "", frequencyMHz: 88720, maskHalfMHz: 18 });
  }

  return (
    <section className="lid-tables" aria-label="已知跃迁线表与干扰表">
      <div className="lid-catalog-card lid-card">
        <div className="lid-card-head">
          <h2>
            已知跃迁线表 <span>可编辑 · 相对强度允许范围参与联合匹配</span>
          </h2>
          <div className="actions">
            <button className="subtle" onClick={resetCatalogTable} data-testid="reset-catalog">
              恢复内置表
            </button>
            <button className="primary" onClick={() => setAdding((value) => !value)} aria-expanded={adding}>
              {adding ? "取消新增" : "＋ 新增跃迁"}
            </button>
          </div>
        </div>

        {adding && (
          <div className="lid-add-form" data-testid="add-transition-form">
            <label>
              组合
              <select
                value={form.comboId}
                onChange={(event) => {
                  const id = event.target.value;
                  const found = combos.find((combo) => combo.id === id);
                  setForm((current) => ({
                    ...current,
                    comboId: id,
                    comboName: found?.name ?? current.comboName,
                  }));
                }}
                aria-label="新跃迁所属组合"
              >
                {combos.map((combo) => (
                  <option key={combo.id} value={combo.id}>
                    {combo.name}
                  </option>
                ))}
                <option value="__new__">＋ 新建组合…</option>
              </select>
            </label>
            {form.comboId === "__new__" && (
              <label>
                新组合名称
                <input
                  type="text"
                  value={newComboName}
                  onChange={(event) => setNewComboName(event.target.value)}
                  placeholder="例如 D · 新分子组合"
                  aria-label="新组合名称"
                />
              </label>
            )}
            <label>
              分子
              <input
                type="text"
                value={form.molecule}
                onChange={(event) => setForm((current) => ({ ...current, molecule: event.target.value }))}
                placeholder="例如 CO"
                aria-label="分子名称"
              />
            </label>
            <label>
              跃迁
              <input
                type="text"
                value={form.transition}
                onChange={(event) => setForm((current) => ({ ...current, transition: event.target.value }))}
                aria-label="跃迁标号"
              />
            </label>
            <label>
              静止频率 MHz
              <input
                type="number"
                step="any"
                value={form.restMHz}
                onChange={(event) => setForm((current) => ({ ...current, restMHz: Number(event.target.value) }))}
                aria-label="静止频率 MHz"
              />
            </label>
            <label>
              相对强度下限
              <input
                type="number"
                step="0.01"
                value={form.relMin}
                onChange={(event) => setForm((current) => ({ ...current, relMin: Number(event.target.value) }))}
                aria-label="相对强度下限"
              />
            </label>
            <label>
              名义比值
              <input
                type="number"
                step="0.01"
                value={form.relNom}
                onChange={(event) => setForm((current) => ({ ...current, relNom: Number(event.target.value) }))}
                aria-label="名义相对强度"
              />
            </label>
            <label>
              相对强度上限
              <input
                type="number"
                step="0.01"
                value={form.relMax}
                onChange={(event) => setForm((current) => ({ ...current, relMax: Number(event.target.value) }))}
                aria-label="相对强度上限"
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={form.anchor}
                onChange={(event) => setForm((current) => ({ ...current, anchor: event.target.checked }))}
              />
              设为该组合锚线
            </label>
            <button className="primary" onClick={submitTransition} data-testid="submit-transition">
              加入线表并重算
            </button>
          </div>
        )}

        <div className="lid-table-scroll">
          <table className="lid-table" data-testid="catalog-table">
            <thead>
              <tr>
                <th>启用</th>
                <th>锚</th>
                <th>候选组合</th>
                <th>分子</th>
                <th>跃迁</th>
                <th className="num">静止频率 / MHz</th>
                <th className="num">相对强度允许范围 [min–nom–max]</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {catalog.map((row: Transition) => (
                <tr key={row.id} data-testid="catalog-row" className={row.enabled ? "" : "lid-row-disabled"}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`启用 ${row.molecule} ${row.transition}`}
                      checked={row.enabled}
                      onChange={(event) => patchTransition(row.id, { enabled: event.target.checked })}
                    />
                  </td>
                  <td>
                    <input
                      type="radio"
                      name={`anchor-${row.comboId}`}
                      aria-label={`设 ${row.molecule} 为 ${row.comboName} 锚线`}
                      checked={row.anchor}
                      onChange={() => {
                        patchTransition(row.id, { anchor: true });
                        catalog
                          .filter((other) => other.comboId === row.comboId && other.id !== row.id && other.anchor)
                          .forEach((other) => patchTransition(other.id, { anchor: false }));
                      }}
                    />
                  </td>
                  <td>
                    <select
                      aria-label={`${row.molecule} 所属组合`}
                      value={row.comboId}
                      onChange={(event) => {
                        const combo = combos.find((item) => item.id === event.target.value);
                        patchTransition(row.id, { comboId: event.target.value, comboName: combo?.name ?? row.comboName });
                      }}
                    >
                      {combos.map((combo) => (
                        <option key={combo.id} value={combo.id}>
                          {combo.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="lid-mol">{row.molecule}</td>
                  <td>{row.transition}</td>
                  <td className="num">
                    <NumberCell
                      ariaLabel={`${row.molecule} 静止频率`}
                      value={row.restMHz}
                      step="0.001"
                      width={92}
                      onCommit={(restMHz) => patchTransition(row.id, { restMHz })}
                    />
                  </td>
                  <td className="num lid-ratio-range">
                    <NumberCell ariaLabel={`${row.molecule} 强度下限`} value={row.relMin} step="0.01" width={56} onCommit={(relMin) => patchTransition(row.id, { relMin })} />
                    <span className="lid-ratio-sep">–</span>
                    <NumberCell ariaLabel={`${row.molecule} 名义比值`} value={row.relNom} step="0.01" width={56} onCommit={(relNom) => patchTransition(row.id, { relNom })} />
                    <span className="lid-ratio-sep">–</span>
                    <NumberCell ariaLabel={`${row.molecule} 强度上限`} value={row.relMax} step="0.01" width={56} onCommit={(relMax) => patchTransition(row.id, { relMax })} />
                  </td>
                  <td>
                    <button className="lid-icon-btn" aria-label={`删除 ${row.molecule} ${row.transition}`} onClick={() => removeTransition(row.id)}>
                      删
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="lid-note">
          相对强度以各组合锚线实测峰高为 1；缺线判定使用「锚线峰高 × 允许下限」与该预测位置实际频段的 3σ 检出上限比较。
          修改表格后全部假设即时重算，历史快照保留当时的表副本与依据。
        </p>
      </div>

      <div className="lid-tables-right">
      <div className="lid-rfi-card lid-card">
        <div className="lid-card-head">
          <h2>已知干扰掩蔽表 <span>一条预测线可落在掩蔽区内</span></h2>
        </div>
        <div className="lid-table-scroll">
          <table className="lid-table" data-testid="rfi-table">
            <thead>
              <tr>
                <th>启用</th>
                <th>干扰源</th>
                <th className="num">中心 / MHz</th>
                <th className="num">掩蔽半宽 / MHz</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rfi.map((item: InterferenceLine) => (
                <tr key={item.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`启用干扰 ${item.name}`}
                      checked={item.enabled}
                      onChange={(event) => patchRfi(item.id, { enabled: event.target.checked })}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      aria-label="干扰源名称"
                      defaultValue={item.name}
                      key={item.name}
                      onBlur={(event) => patchRfi(item.id, { name: event.target.value })}
                    />
                  </td>
                  <td className="num">
                    <NumberCell ariaLabel="干扰中心频率" value={item.frequencyMHz} step="0.1" onCommit={(frequencyMHz) => patchRfi(item.id, { frequencyMHz })} />
                  </td>
                  <td className="num">
                    <NumberCell ariaLabel="掩蔽半宽" value={item.maskHalfMHz} step="1" onCommit={(maskHalfMHz) => patchRfi(item.id, { maskHalfMHz })} />
                  </td>
                  <td>
                    <button className="lid-icon-btn" aria-label={`删除干扰 ${item.name}`} onClick={() => removeRfi(item.id)}>
                      删
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="lid-add-rfi">
          <input
            type="text"
            placeholder="新干扰名称（如 雷达载波）"
            aria-label="新干扰名称"
            value={rfiForm.name}
            onChange={(event) => setRfiForm((current) => ({ ...current, name: event.target.value }))}
          />
          <input
            type="number"
            aria-label="新干扰中心频率"
            value={rfiForm.frequencyMHz}
            onChange={(event) => setRfiForm((current) => ({ ...current, frequencyMHz: Number(event.target.value) }))}
          />
          <input
            type="number"
            aria-label="新干扰掩蔽半宽"
            value={rfiForm.maskHalfMHz}
            onChange={(event) => setRfiForm((current) => ({ ...current, maskHalfMHz: Number(event.target.value) }))}
          />
          <button className="primary" onClick={submitRfi} data-testid="add-rfi">
            添加干扰
          </button>
        </div>
      </div>

      <div className="lid-coverage-card lid-card" data-testid="coverage-card">
        <div className="lid-card-head">
          <h2>观测频段与检出上限 <span>3σ 上限由过滤前原始读数稳健估计</span></h2>
        </div>
        <div className="lid-table-scroll">
          <table className="lid-table">
            <thead>
              <tr>
                <th>观测频段</th>
                <th className="num">覆盖 MHz</th>
                <th className="num">频格×行</th>
                <th className="num">σ</th>
                <th className="num">3σ 上限</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {api.result.coverage.map((cov) => (
                <tr key={cov.observationId} onClick={() => onInspectObservation?.(cov.observationId)}>
                  <td>{cov.label}</td>
                  <td className="num mono">
                    {cov.loMHz.toFixed(0)}–{cov.hiMHz.toFixed(0)}
                  </td>
                  <td className="num mono">
                    {cov.channels}×{cov.rowCount}
                  </td>
                  <td className="num mono">{cov.noiseSigma.toFixed(3)}</td>
                  <td className="num mono lid-coverage-ul">{cov.ul3.toFixed(3)}</td>
                  <td>
                    <button
                      className="lid-icon-btn lid-inspect-btn"
                      aria-label={`回查 ${cov.label} 频段读数`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onInspectObservation?.(cov.observationId);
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
          缺线证据只在「已覆盖」频段成立；预测位置落在这些区间之外时标记为带外未覆盖，不得推断为无发射。补观测后上限随新读数更新，历史版本保留当时上限。
        </p>
      </div>
      </div>
    </section>
  );
}
