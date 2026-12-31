import { useState } from 'react';
import { additionalNutrients, primaryNutrients } from '../../shared/nutritionComponents';

const components = [...primaryNutrients, ...additionalNutrients];
const unitLabels = { KKAL: 'kkal', KJ: 'kJ', KG: 'kg', G: 'g', MG: 'mg', MCG: 'mcg' };
type Unit = keyof typeof unitLabels;
type ComponentKey = typeof components[number][0];
type Limit = 'min' | 'max';
type Mode = '' | Limit | 'both';
type Row = { key: ComponentKey; unit: Unit; mode: Mode; min: string; max: string };

export function targetRows(target: unknown): Row[] {
  const stored = target && typeof target === 'object' ? target as Record<string, unknown> : {};
  return components.flatMap(([key, , unit], index) => {
    const value = stored[key];
    if (index >= primaryNutrients.length && !value) return [];
    const range = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    const min = String(range.min ?? '');
    const max = String(range.max ?? '');
    const mode: Mode = min && max ? 'both' : min ? 'min' : max ? 'max' : '';
    return [{ key, unit: String(range.unit ?? unit).toUpperCase() as Unit, mode, min, max }];
  });
}

export function targetPayload(rows: Row[]) {
  return Object.fromEntries(rows.filter((row) => row.mode).map((row) => [row.key, {
    unit: row.unit,
    ...(row.mode !== 'max' && { min: row.min }),
    ...(row.mode !== 'min' && { max: row.max }),
  }]));
}

export function NutritionTargetEditor({ rows, onChange }: { rows: Row[]; onChange: (rows: Row[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [pendingUnit, setPendingUnit] = useState<{ key: ComponentKey; unit: Unit } | null>(null);
  const available = additionalNutrients.filter(([key]) => !rows.some((row) => row.key === key));
  function update(key: ComponentKey, change: Partial<Row>) {
    onChange(rows.map((row) => row.key === key ? { ...row, ...change } : row));
  }
  return <section className="nutrition-target-editor full" aria-labelledby="field-target">
    <div className="form-section-heading">
      <strong id="field-target" tabIndex={-1}>Kebutuhan zat gizi</strong>
      <span>Atur batas untuk minimal satu komponen. Komponen yang tidak diatur tidak ikut disimpan.</span>
    </div>
    {rows.map((row, index) => {
      const name = components.find(([key]) => key === row.key)![1];
      const limits: Limit[] = row.mode === 'both' ? ['min', 'max'] : row.mode ? [row.mode] : [];
      return <div className="nutrition-target-row" key={row.key}>
        <strong>{name}</strong>
        <select aria-label={`Satuan ${name}`} value={row.unit} onChange={(event) => {
          const unit = event.target.value as Unit;
          if (row.min || row.max) setPendingUnit({ key: row.key, unit });
          else update(row.key, { unit });
        }}>
          {(row.key === 'energiKkal' ? ['KKAL', 'KJ'] as const : ['KG', 'G', 'MG', 'MCG'] as const).map((unit) => <option key={unit} value={unit}>{unitLabels[unit]}</option>)}
        </select>
        <select id={`field-target.${row.key}`} aria-label={`Batas ${name}`} value={row.mode} onChange={(event) => update(row.key, { mode: event.target.value as Mode })}>
          <option value="">Belum diatur</option>
          <option value="min">Minimum</option>
          <option value="max">Maksimum</option>
          <option value="both">Minimum dan maksimum</option>
        </select>
        <div className="nutrition-target-limits">
          {limits.map((limit) => {
            const label = limit === 'min' ? 'Minimum' : 'Maksimum';
            return <label key={limit}>
              {row.mode === 'both' && <span>{label}</span>}
              <input id={`field-target.${row.key}.${limit}`} type="number" inputMode="decimal" step="any" min="0" required
                aria-label={`${name} ${label.toLowerCase()} (${unitLabels[row.unit]})`} placeholder={label}
                value={row[limit]} onChange={(event) => update(row.key, { [limit]: event.target.value })} />
            </label>;
          })}
        </div>
        {index >= primaryNutrients.length && <button type="button" className="text-button" aria-label={`Hapus ${name}`} onClick={() => onChange(rows.filter((item) => item !== row))}>Hapus</button>}
        {pendingUnit?.key === row.key && <div className="nutrition-unit-confirm" role="group" aria-label={`Konfirmasi satuan ${name}`}>
          <span role="status">Ubah satuan {name} ke {unitLabels[pendingUnit.unit]}? Nilai lama akan dikosongkan dan perlu diisi ulang.</span>
          <button type="button" className="button" onClick={() => setPendingUnit(null)}>Pertahankan satuan</button>
          <button type="button" className="button primary" onClick={() => { update(row.key, { unit: pendingUnit.unit, min: '', max: '' }); setPendingUnit(null); }}>Ubah satuan</button>
        </div>}
      </div>;
    })}
    {adding ? <div className="nutrition-target-add">
      <select autoFocus aria-label="Komponen gizi tambahan" value="" onChange={(event) => {
        const selected = available.find(([key]) => key === event.target.value);
        if (!selected) return;
        onChange([...rows, { key: selected[0], unit: selected[2].toUpperCase() as Unit, mode: '', min: '', max: '' }]);
        setAdding(false);
      }}>
        <option value="">Pilih komponen gizi</option>
        {available.map(([key, name, unit]) => <option key={key} value={key}>{name} ({unit})</option>)}
      </select>
      <button className="text-button" type="button" onClick={() => setAdding(false)}>Batal</button>
    </div> : available.length > 0 && <button className="button" type="button" onClick={() => setAdding(true)}>+ Tambah komponen gizi</button>}
  </section>;
}
