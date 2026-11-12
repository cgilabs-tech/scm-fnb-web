import { useState, type FormEvent } from 'react';
import { ApiError, errorMessage, resourceApi } from '../../lib/api';
import type { DomainRecord } from '../../lib/contract';
import type { ScreenConfig } from '../operations/registry';
import { serviceDayOptions, settingCatalog, type SettingKind } from './setting-catalog';

type SettingFormProps = { screen: ScreenConfig; record?: DomainRecord; onSaved: () => void; onCancel: () => void };

function initialKind(record?: DomainRecord): SettingKind | '' {
  const key = String(record?.key ?? record?.nama ?? '');
  if (key.startsWith('stockMinimum:')) return 'stockMinimum';
  return settingCatalog.some((item) => item.key === key) ? key as SettingKind : '';
}

function initialText(record?: DomainRecord): string {
  const value = record?.value ?? record?.nilai;
  if (value && typeof value === 'object' && 'minimumYearsAfterCalendarYear' in value) return String((value as Record<string, unknown>).minimumYearsAfterCalendarYear);
  return Array.isArray(value) || value == null ? '' : String(value);
}

export function SettingForm({ screen, record, onSaved, onCancel }: SettingFormProps) {
  const [kind, setKind] = useState<SettingKind | ''>(() => initialKind(record));
  const [textValue, setTextValue] = useState(() => initialText(record));
  const [serviceDays, setServiceDays] = useState<string[]>(() => {
    const value = record?.value ?? record?.nilai;
    return Array.isArray(value) ? value.map(String) : [];
  });
  const [reason, setReason] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const selected = settingCatalog.find((setting) => setting.key === kind);

  function settingValue(): unknown {
    if (kind === 'serviceDays') return serviceDays;
    if (kind === 'crossSubsidyLimitRupiah') return Number(textValue);
    if (kind === 'financeEvidenceRetention') return { minimumYearsAfterCalendarYear: Number(textValue) };
    return textValue;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true); setError(''); setFieldErrors({});
    try {
      const key = String(record?.key ?? '');
      await resourceApi.updateSingleton(screen.endpoint, { key, value: settingValue(), reason, effectiveFrom });
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
      if (cause instanceof ApiError) setFieldErrors(Object.fromEntries((cause.body.details ?? []).filter((detail) => detail.field).map((detail) => [detail.field!, detail.message ?? cause.message])));
    } finally { setPending(false); }
  }

  const textLabel = kind === 'defaultBufferPercent' || kind === 'seasoningPercent' ? 'Persentase'
    : kind === 'crossSubsidyLimitRupiah' ? 'Batas nominal'
      : kind === 'sampleStorageMaxCelsius' ? 'Suhu maksimum'
        : kind === 'sampleRetentionHours' ? 'Masa simpan'
          : kind === 'expiryAlertDays' ? 'Jarak peringatan'
            : kind === 'financeEvidenceRetention' ? 'Masa retensi' : 'Nilai stok minimum';
  const integer = ['crossSubsidyLimitRupiah', 'sampleRetentionHours', 'expiryAlertDays', 'financeEvidenceRetention'].includes(kind);

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
    <section className="dialog wide" role="dialog" aria-modal="true" aria-labelledby="setting-form-title">
      <div className="dialog-header"><div><span className="eyebrow">Perubahan terkontrol</span><h2 id="setting-form-title">Atur nilai {selected?.label ?? 'pengaturan'}</h2></div><button type="button" className="icon-button" aria-label="Tutup formulir" onClick={onCancel}>×</button></div>
      <form onSubmit={submit}>
        <aside className="context-note"><strong>Digunakan untuk</strong><span>{selected?.description ?? String(record?.kegunaan ?? 'Pengaturan dapur terkontrol.')}</span></aside>
        <aside className="context-note"><strong>Nama tetap</strong><span>{kind === 'stockMinimum' ? 'Bahan tidak dapat diubah dari formulir ini. Anda hanya menetapkan ambangnya; perubahan tersimpan sebagai versi baru.' : 'Nama pengaturan tidak dapat diubah. Anda hanya menetapkan nilainya; perubahan tersimpan sebagai versi baru.'}</span></aside>
        <p className="required-fields-note">- Inputan bertanda <span className="required-marker" aria-hidden="true">*</span> wajib diisi.</p>
        <div className="form-grid setting-form-grid">
          <label className="field full"><span>Nama pengaturan</span><input readOnly aria-readonly="true" value={selected?.label ?? String(record?.nama ?? '')} /></label>

          {kind === 'serviceDays' && <fieldset className="setting-options full"><legend>Hari layanan <span className="required-marker">*</span></legend><div>{serviceDayOptions.map((day) => <label className="check-field" key={day}><input type="checkbox" checked={serviceDays.includes(day)} onChange={(event) => setServiceDays(event.target.checked ? [...serviceDays, day] : serviceDays.filter((item) => item !== day))} /><span>{day}</span></label>)}</div>{serviceDays.length === 0 && <small className="field-help">Pilih sedikitnya satu hari layanan.</small>}</fieldset>}

          {kind === 'stockMinimum' && <label className="field full"><span>Bahan</span><input readOnly aria-readonly="true" value={String(record?.bahanNama ?? '')} /></label>}

          {kind && kind !== 'serviceDays' && <label className="field"><span>{textLabel} <span className="required-marker">*</span></span><span className="setting-value-control"><input required type="number" min={kind === 'sampleStorageMaxCelsius' ? undefined : kind === 'financeEvidenceRetention' ? '10' : '0'} max={kind === 'defaultBufferPercent' || kind === 'seasoningPercent' ? '100' : kind === 'expiryAlertDays' ? '365' : kind === 'financeEvidenceRetention' ? '100' : undefined} step={integer ? '1' : 'any'} value={textValue} onChange={(event) => setTextValue(event.target.value)} />{selected && 'unit' in selected && selected.unit && <span>{kind === 'crossSubsidyLimitRupiah' ? 'Rp' : selected.unit}</span>}</span>{kind === 'financeEvidenceRetention' && <small className="field-help">Minimal 10 tahun dan maksimal 100 tahun setelah akhir tahun kalender.</small>}{fieldErrors.nilai && <small className="field-error" role="alert">{fieldErrors.nilai}</small>}</label>}

          <label className="field"><span>Berlaku dari <span className="required-marker">*</span></span><input required type="date" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} />{fieldErrors.berlakuDari && <small className="field-error" role="alert">{fieldErrors.berlakuDari}</small>}</label>
          <label className="field full"><span>Alasan perubahan <span className="required-marker">*</span></span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={kind === 'stockMinimum' ? 'Jelaskan dasar penetapan ambang persediaan bahan ini.' : 'Jelaskan dasar perubahan pengaturan ini.'} />{fieldErrors.alasan && <small className="field-error" role="alert">{fieldErrors.alasan}</small>}</label>
        </div>
        {error && <div className="inline-alert" role="alert">{error}</div>}
        <div className="dialog-actions"><button type="button" className="button" onClick={onCancel}>Batal</button><button className="button primary" disabled={pending || !kind || (kind === 'serviceDays' && serviceDays.length === 0)}>{pending ? 'Menyimpan...' : 'Simpan versi pengaturan'}</button></div>
      </form>
    </section>
  </div>;
}
