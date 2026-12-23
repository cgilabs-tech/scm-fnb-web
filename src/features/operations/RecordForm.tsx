import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { useQuery } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, apiRequest, errorMessage, makeIdempotencyKey, resourceApi } from '../../lib/api';
import type { DomainRecord } from '../../lib/contract';
import { canEditSalary } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { isPositiveDecimal } from '../../shared/decimal';
import { enumLabel, humanize } from '../../shared/format';
import type { FieldSpec, LookupSpec, RepeaterSpec, ScreenConfig } from './registry';
import { SettingForm } from '../fondasi/SettingForm';
import { ComboBox } from '../../shared/ui/ComboBox';
import { Dialog } from '../../shared/ui/Dialog';
import { SearchIcon } from '../../shared/SearchIcon';

type FieldValue = string | boolean | string[];
type RowValue = Record<string, string | boolean>;

function initialValues(fields: FieldSpec[]) {
  return Object.fromEntries(fields.filter((field) => field.type !== 'file').map((field) => [field.key, field.defaultValue ?? (field.type === 'checkbox' ? false : field.type === 'multi-lookup' ? [] : '')])) as Record<string, FieldValue>;
}

function recordValues(fields: FieldSpec[], record?: DomainRecord) {
  if (!record) return initialValues(fields);
  const target = record.target && typeof record.target === 'object' && !Array.isArray(record.target) ? record.target as Record<string, unknown> : {};
  const targetField = (key: string): unknown => {
    const match = /^(energi|protein|lemak|karbohidrat|serat)(Min|Max)$/.exec(key);
    if (!match) return undefined;
    const nutrientKey = `${match[1]}${match[1] === 'energi' ? 'Kkal' : 'G'}`;
    const range = target[nutrientKey];
    if (!range || typeof range !== 'object' || Array.isArray(range)) return undefined;
    return (range as Record<string, unknown>)[match[2].toLowerCase()];
  };
  return Object.fromEntries(fields.filter((field) => field.type !== 'file').map((field) => {
    const value = record[field.key] ?? targetField(field.key);
    if (field.type === 'checkbox') return [field.key, Boolean(value)];
    if (field.type === 'multi-lookup') return [field.key, Array.isArray(value) ? value.map(String) : []];
    return [field.key, value == null ? field.defaultValue ?? '' : String(value)];
  })) as Record<string, FieldValue>;
}

function recordRows(repeaters: RepeaterSpec[], record?: DomainRecord) {
  return Object.fromEntries(repeaters.map((repeater) => {
    const source = record && Array.isArray(record[repeater.key]) ? record[repeater.key] as Array<Record<string, unknown>> : [];
    const legacy = record && source.length === 0 && repeater.legacyMap ? [Object.fromEntries(Object.entries(repeater.legacyMap).map(([target, rawSources]) => {
      const sources = Array.isArray(rawSources) ? rawSources : [rawSources];
      return [target, sources.map((key) => record[key]).find((value) => value !== undefined && value !== null)];
    }))] : [];
    const available = [...source, ...legacy];
    const normalized = repeater.fixedOptions ? repeater.fixedOptions.values.map((value) => ({
      ...repeater.fixedOptions!.defaults,
      ...(available.find((item) => String(item[repeater.fixedOptions!.field]) === value) ?? {}),
      [repeater.fixedOptions!.field]: value,
    })) : available;
    const rows = normalized.map((item) => Object.fromEntries(repeater.fields.map((field) => [field.key,
      field.type === 'checkbox' ? Boolean(item[field.key]) : String(item[field.key] ?? '')])) as RowValue);
    return [repeater.key, rows.length ? rows : repeater.optional ? [] : [emptyRow(repeater)]];
  }));
}

function emptyRow(repeater: RepeaterSpec): RowValue {
  return Object.fromEntries(repeater.fields.map((field) => [field.key, field.type === 'checkbox' ? false : '']));
}

function LookupField({ field, value, onChange, onRecord, multiple = false, controlId, errorId, invalid }: { field: FieldSpec; value: string | string[]; onChange: (value: string | string[]) => void; onRecord?: (record: DomainRecord) => void; multiple?: boolean; controlId?: string; errorId?: string; invalid?: boolean }) {
  const lookup = field.lookup as LookupSpec;
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [knownLabels, setKnownLabels] = useState<Record<string, string>>({});
  const params = new URLSearchParams({ limit: '50', offset: '0' });
  if (lookup.searchable && search.trim()) params.set('q', search.trim());
  const query = useQuery({
    queryKey: ['lookup', lookup.endpoint, lookup.status, lookup.searchable ? search.trim() : ''],
    queryFn: ({ signal }) => resourceApi.list(lookup.endpoint, params, signal),
    staleTime: 60_000,
  });
  const records = (query.data?.items ?? []).filter((record) => !lookup.status || record.status === lookup.status || record.recordStatus === lookup.status);
  useEffect(() => {
    const loaded = query.data?.items ?? [];
    if (!loaded.length) return;
    setKnownLabels((current) => ({ ...current, ...Object.fromEntries(loaded.map((record) => [record.id, lookupLabel(record, lookup)])) }));
  }, [query.data?.items, lookup.labelKey, lookup.secondaryKey]);
  const selectedValues = Array.isArray(value) ? value : value ? [value] : [];
  const visibleIds = new Set(records.map((record) => record.id));
  if (lookup.inlineSearch && !multiple) {
    const selectedLabel = typeof value === 'string' && value ? knownLabels[value] : undefined;
    const options = records.map((record) => ({ id: record.id, label: lookupLabel(record, lookup) }));
    if (typeof value === 'string' && value && !options.some((option) => option.id === value)) options.unshift({ id: value, label: selectedLabel ?? 'Pilihan saat ini' });
    return <div className="lookup-field searchable-combobox">
      <ComboBox
        label={`${field.label}${field.required ? ' *' : ''}`}
        inputId={controlId}
        value={typeof value === 'string' ? value : ''}
        inputValue={selectedLabel && !open ? selectedLabel : search}
        onInputChange={(nextSearch) => {
          setSearch(nextSearch);
          setOpen(true);
          if (value && nextSearch !== selectedLabel) onChange('');
        }}
        onChange={(next, option) => {
          onChange(next);
          const record = records.find((item) => item.id === next);
          if (record) onRecord?.(record);
          if (option) {
            setKnownLabels((current) => ({ ...current, [next]: option.label }));
            setSearch(option.label);
          }
          setOpen(false);
        }}
        options={options}
        isRequired={field.required}
        isInvalid={invalid}
        errorId={errorId}
        isLoading={query.isLoading}
        errorMessage={query.error ? 'Pilihan gagal dimuat. Tutup form dan coba lagi.' : undefined}
        placeholder={`Cari dan pilih ${field.label.toLowerCase()}...`}
      />
    </div>;
  }
  if (multiple) return <div className="lookup-field multi-lookup-field">
    {lookup.searchable && <div className="lookup-search"><SearchIcon /><input type="search" aria-label={`Cari ${field.label}`} placeholder={`Ketik untuk mencari ${field.label.toLowerCase()}...`} value={search} onChange={(event) => setSearch(event.target.value)} /></div>}
    <fieldset id={controlId} className="multi-lookup-options" aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : query.error ? `${field.key}-lookup-error` : undefined}>
      <legend className="sr-only">{field.label}</legend>
      {query.isLoading ? <span>Memuat pilihan...</span> : records.length ? records.map((record) => { const label = lookupLabel(record, lookup); const checked = selectedValues.includes(record.id); return <label key={record.id}><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked ? [...selectedValues, record.id] : selectedValues.filter((id) => id !== record.id))} /><span>{label}</span></label>; }) : <span>Tidak ada pilihan yang sesuai.</span>}
    </fieldset>
    <small className="field-help">Centang satu atau beberapa opsi. Pilihan terpilih ditampilkan di bawah.</small>
    {selectedValues.length > 0 && <div className="lookup-selections" aria-label={`${field.label} terpilih`}>{selectedValues.map((id) => { const selectedLabel = knownLabels[id] ?? 'Pilihan tersimpan'; return <span key={id}>{selectedLabel}<button type="button" aria-label={`Hapus ${selectedLabel}`} onClick={() => onChange(selectedValues.filter((selected) => selected !== id))}>×</button></span>; })}</div>}
    {query.error && <small id={`${field.key}-lookup-error`} className="field-error">Pilihan gagal dimuat. Tutup form dan coba lagi.</small>}
  </div>;
  return <div className="lookup-field">
    <SearchableSelect
      id={controlId}
      aria-label={`${field.label}${field.required ? ' *' : ''}`}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? errorId : query.error ? `${field.key}-lookup-error` : undefined}
      required={field.required}
      multiple={multiple}
      value={value}
      onSearchChange={lookup.searchable ? setSearch : undefined}
      searchPlaceholder={`Cari dan pilih ${field.label.toLowerCase()}...`}
      onChange={(event) => {
        const visibleSelection = Array.from(event.currentTarget.selectedOptions, (option) => option.value);
        const next = multiple ? [...new Set([...selectedValues.filter((id) => !visibleIds.has(id)), ...visibleSelection])] : event.currentTarget.value;
        onChange(next);
        if (!multiple) { const selected = records.find((record) => record.id === next); if (selected) onRecord?.(selected); }
      }}
    >
      {!multiple && <option value="">{query.isLoading ? 'Memuat pilihan...' : 'Pilih...'}</option>}
      {selectedValues.filter((id) => !visibleIds.has(id)).map((id) => <option key={`selected-${id}`} value={id}>{knownLabels[id] ?? 'Pilihan saat ini'}</option>)}
      {records.map((record) => <option key={record.id} value={record.id}>{lookupLabel(record, lookup)}</option>)}
    </SearchableSelect>
    {query.error && <small id={`${field.key}-lookup-error`} className="field-error">Pilihan gagal dimuat. Tutup form dan coba lagi.</small>}
  </div>;
}

function lookupLabel(record: DomainRecord, lookup: LookupSpec): string {
  return `${String(record[lookup.labelKey] ?? 'Nama belum tersedia')}${lookup.secondaryKey && record[lookup.secondaryKey] != null ? ` - ${String(record[lookup.secondaryKey])}` : ''}`;
}

function FieldControl({ field, value, onChange, onRecord, files, setFiles, controlId, errorId, invalid }: { field: FieldSpec; value: FieldValue; onChange: (value: FieldValue) => void; onRecord?: (record: DomainRecord) => void; files?: Record<string, File | undefined>; setFiles?: (files: Record<string, File | undefined>) => void; controlId?: string; errorId?: string; invalid?: boolean }) {
  const accessibility = { id: controlId, 'aria-invalid': invalid || undefined, 'aria-describedby': invalid ? errorId : undefined };
  if (field.type === 'lookup' || field.type === 'multi-lookup') return <LookupField field={field} value={value as string | string[]} onChange={onChange} onRecord={onRecord} multiple={field.type === 'multi-lookup'} controlId={controlId} errorId={errorId} invalid={invalid} />;
  if (field.readOnly) return <input {...accessibility} readOnly aria-readonly="true" required={field.required} value={field.optionLabels?.[String(value)] ?? String(value)} placeholder="Mengikuti kelompok bahan yang dipilih" />;
  if (field.type === 'textarea') return <textarea {...accessibility} required={field.required} placeholder={field.placeholder} value={String(value)} onChange={(event) => onChange(event.target.value)} />;
  if (field.type === 'file') return <input {...accessibility} type="file" required={field.required} accept="image/*,.pdf" onChange={(event) => setFiles?.({ ...(files ?? {}), [field.key]: event.target.files?.[0] })} />;
  if (field.type === 'checkbox') return <span className="check-field"><input {...accessibility} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} /><span>Ya</span></span>;
  if (field.options) return <SearchableSelect {...accessibility} required={field.required} value={String(value)} onChange={(event) => onChange(event.target.value)}><option value="">Pilih...</option>{field.options.map((option) => <option key={option} value={option}>{field.optionLabels?.[option] ?? enumLabel(option)}</option>)}</SearchableSelect>;
  const numeric=['number','integer','money','decimal'].includes(field.type??'');
  return <input {...accessibility} required={field.required} type={numeric?'number':field.type ?? 'text'} step={field.type === 'decimal'||field.type==='number' ? 'any' : numeric?'1':undefined} placeholder={field.placeholder} value={String(value)} onChange={(event) => onChange(event.target.value)} />;
}

function FieldLabel({ field }: { field: FieldSpec }) {
  return <span>{field.label}{field.required && <> <span className="required-marker" title="Wajib diisi">*</span></>}</span>;
}

function RepeaterEditor({ repeater, rows, onChange }: { repeater: RepeaterSpec; rows: RowValue[]; onChange: (rows: RowValue[]) => void }) {
  function applyLookup(index: number, field: FieldSpec, record: DomainRecord) {
    const mapped = field.lookup?.mapFields;
    if (!mapped) return;
    onChange(rows.map((row, rowIndex) => rowIndex === index ? {
      ...row,
      [field.key]: record.id,
      ...Object.fromEntries(Object.entries(mapped).map(([target, source]) => [target, String(record[source] ?? '')])),
    } : row));
  }
  function updateField(index: number, field: FieldSpec, value: FieldValue) {
    const normalized = Array.isArray(value) ? value.join(',') : value;
    const mappedTargets = !normalized && field.lookup?.mapFields ? Object.keys(field.lookup.mapFields) : [];
    onChange(rows.map((row, rowIndex) => rowIndex === index ? {
      ...row,
      [field.key]: normalized,
      ...Object.fromEntries(mappedTargets.map((target) => [target, ''])),
    } : row));
  }
  return <fieldset className="repeater full">
    <legend>{repeater.label}</legend>
    <div className="repeater-list">
      {rows.map((row, index) => <section className="repeater-row" key={`${repeater.key}-${index}`}>
        <div className="repeater-heading"><strong>{repeater.fixedOptions ? `Porsi ${humanize(row[repeater.fixedOptions.field])}` : `Item ${index + 1}`}</strong>{!repeater.fixedOptions && rows.length > 1 && <button type="button" className="text-button danger" onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}>Hapus</button>}</div>
        <div className="form-grid">
          {repeater.fields.filter((field) => field.key !== repeater.fixedOptions?.field).map((field) => {
            const content = <>{!(field.type === 'lookup' && field.lookup?.inlineSearch) && <FieldLabel field={field} />}<FieldControl field={field} controlId={`${repeater.key}-${index}-${field.key}`} value={row[field.key] ?? ''} onChange={(value) => updateField(index, field, value)} onRecord={(record) => applyLookup(index, field, record)} /></>;
            return field.type === 'lookup' || field.type === 'multi-lookup'
              ? <div className="field" key={field.key}>{content}</div>
              : <label className="field" key={field.key}>{content}</label>;
          })}
        </div>
      </section>)}
    </div>
    {!repeater.fixedOptions && <button type="button" className="button compact" onClick={() => onChange([...rows, emptyRow(repeater)])}>+ {repeater.addLabel}</button>}
  </fieldset>;
}

function serializeField(field: FieldSpec, value: FieldValue): unknown {
  if (field.type === 'integer' || field.type === 'money') return value === '' ? undefined : Number(value);
  if (field.type === 'number' || field.type === 'decimal') return value === '' ? undefined : String(value);
  if (field.type === 'checkbox') return Boolean(value);
  if (field.type === 'multi-lookup') return value;
  return value === '' ? undefined : value;
}

function serializeRow(repeater: RepeaterSpec, row: RowValue): Record<string, unknown> {
  return Object.fromEntries(repeater.fields.map((field) => [field.key, serializeField(field, row[field.key] ?? '')]).filter(([, value]) => value !== undefined));
}

function nutritionTarget(values: Record<string, FieldValue>): Record<string, unknown> {
  const entries = [
    ['energiKkal', 'energi', 'KKAL'], ['proteinG', 'protein', 'G'], ['lemakG', 'lemak', 'G'],
    ['karbohidratG', 'karbohidrat', 'G'], ['seratG', 'serat', 'G'],
  ] as const;
  return Object.fromEntries(entries.flatMap(([key, prefix, unit]) => {
    const min = values[`${prefix}Min`];
    const max = values[`${prefix}Max`];
    return min || max ? [[key, { ...(min ? { min: String(min) } : {}), ...(max ? { max: String(max) } : {}), unit }]] : [];
  }));
}

export function RecordForm(props: { screen: ScreenConfig; record?: DomainRecord; onSaved: () => void; onCancel: () => void }) {
  if (props.screen.key === 'setting' || props.screen.key === 'stock-minimum') return <SettingForm {...props} />;
  return <GenericRecordForm {...props} />;
}

function GenericRecordForm({ screen, record, onSaved, onCancel }: { screen: ScreenConfig; record?: DomainRecord; onSaved: () => void; onCancel: () => void }) {
  const role = useSession((state) => state.user?.role);
  const fields = (screen.fields ?? []).filter((field) => field.sensitive !== 'salary' || canEditSalary(role));
  const visibleFields = fields.filter((field) => !(record && field.key === screen.versionSourceField));
  const canChooseNewVersionSource = Boolean(screen.versionSourceField && screen.newVersionSourceOption && !record);
  const [versionSourceMode, setVersionSourceMode] = useState<'EXISTING' | 'NEW'>('EXISTING');
  const [values, setValues] = useState<Record<string, FieldValue>>(() => {
    const initial = recordValues(fields, record);
    if (record && screen.versionSourceField) initial[screen.versionSourceField] = record.id;
    return initial;
  });
  const [repeaters, setRepeaters] = useState<Record<string, RowValue[]>>(recordRows(screen.repeaters??[],record));
  const [files, setFiles] = useState<Record<string, File | undefined>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  function requestClose() {
    if (pending) return;
    if (dirty) { setConfirmCancel(true); return; }
    onCancel();
  }

  function updateValues(update: (current: Record<string, FieldValue>) => Record<string, FieldValue>) {
    setDirty(true);
    setValues(update);
  }

  useEffect(() => {
    if (!error && Object.keys(fieldErrors).length === 0) return;
    errorSummaryRef.current?.focus();
  }, [error, fieldErrors]);

  function changeVersionSourceMode(mode: 'EXISTING' | 'NEW') {
    setVersionSourceMode(mode);
    setValues(initialValues(fields));
    setFieldErrors({});
    setError('');
    setDirty(true);
  }

  function applyLookup(field: FieldSpec, record: DomainRecord) {
    const lookup = field.lookup;
    if (!lookup) return;
    setDirty(true);
    if (lookup.mapFields) setValues((current) => ({ ...current, ...Object.fromEntries(Object.entries(lookup.mapFields!).map(([target, source]) => [target, String(record[source] ?? '')])) }));
    if (lookup.mapRepeater) {
      const rawSource = lookup.mapRepeater.source === '$record' ? [record] : Array.isArray(record[lookup.mapRepeater.source]) ? record[lookup.mapRepeater.source] as Record<string, unknown>[] : [];
      const source = lookup.mapRepeater.positiveField ? rawSource.filter((item) => isPositiveDecimal(item[lookup.mapRepeater!.positiveField!])) : rawSource;
      const rows = source.map((item) => Object.fromEntries(Object.entries(lookup.mapRepeater!.fields).map(([target, sourceKey]) => [target, typeof item[sourceKey] === 'boolean' ? item[sourceKey] : String(item[sourceKey] ?? '')])) as RowValue);
      if (rows.length) setRepeaters((current) => ({ ...current, [lookup.mapRepeater!.target]: rows }));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true); setError(''); setFieldErrors({});
    try {
      const fieldByKey = new Map(fields.map((field) => [field.key, field]));
      const body = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, fieldByKey.has(key) ? serializeField(fieldByKey.get(key)!, value) : value]).filter(([, value]) => value !== undefined && value !== '')) as Record<string, unknown>;
      if (screen.key === 'target-gizi') {
        body.target = nutritionTarget(values);
        for (const key of Object.keys(body)) if (/^(energi|protein|lemak|karbohidrat|serat)(Min|Max)$/.test(key)) delete body[key];
        if (typeof body.berlakuDari === 'string' && body.berlakuDari < jakartaDate() && typeof body.alasanBackdate !== 'string') {
          throw new ApiError({ statusCode: 422, code: 'VALIDASI', message: 'Alasan berlaku surut wajib diisi untuk tanggal lampau.', details: [{ field: 'alasanBackdate', message: 'Alasan berlaku surut wajib diisi.' }] });
        }
      }
      for (const repeater of screen.repeaters ?? []) body[repeater.key] = repeaters[repeater.key].map((row) => serializeRow(repeater, row));
      for (const [key, file] of Object.entries(files)) {
        if (!file) continue;
        const form = new FormData(); form.append('file', file);
        const uploaded = await apiRequest<{ id: string }>('/lampiran', { method: 'POST', body: form, idempotencyKey: makeIdempotencyKey() });
        body[`${key}LampiranId`] = uploaded.id;
      }
      const directContract = ['/pengadaan/po', '/gudang/penerimaan', '/keuangan/invoice', '/keuangan/nota-kredit', '/fondasi/pengguna', '/master/bdd-operasional'].includes(screen.endpoint);
       const versionSourceId = screen.versionSourceField ? String(body[screen.versionSourceField] ?? '') : '';
       if (screen.versionSourceField) delete body[screen.versionSourceField];
       if(record&&screen.recordMutation==='PATCH')await resourceApi.patch(screen.endpoint,record.id,record.version??1,body,directContract);
       else if(record&&screen.recordMutation==='VERSION')await resourceApi.version(screen.endpoint,record.id,body,screen.key === 'bdd-operasional');
       else if(versionSourceId)await resourceApi.version(screen.endpoint,versionSourceId,body);
      else if (screen.mutationMethod === 'PATCH') await resourceApi.updateSingleton(screen.endpoint, body);
      else await resourceApi.create(screen.endpoint, body, undefined, directContract);
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
      if (cause instanceof ApiError) setFieldErrors(Object.fromEntries((cause.body.details ?? []).filter((detail) => detail.field).map((detail) => [detail.field!, detail.message ?? cause.message])));
    } finally { setPending(false); }
  }

  return <Dialog title={record ? screen.title : screen.createLabel ?? screen.title} eyebrow={record ? (screen.updateLabel ?? (screen.recordMutation === 'VERSION' ? 'Versi baru' : 'Perbarui data')) : 'Entri baru'} onClose={requestClose} closeLabel="Tutup formulir" wide isDismissDisabled={pending}>
      <form onSubmit={submit}>
        <div className={`form-save-state ${dirty ? 'dirty' : ''}`} role="status"><span aria-hidden="true" />{dirty ? 'Perubahan belum disimpan' : 'Belum ada perubahan'}</div>
        <p className="required-fields-note">- Inputan bertanda <span className="required-marker" aria-hidden="true">*</span> wajib diisi.</p>
        {(error || Object.keys(fieldErrors).length > 0) && <div ref={errorSummaryRef} className="form-error-summary" role="alert" tabIndex={-1}><strong>Periksa kembali formulir</strong>{error && <p>{error}</p>}{Object.entries(fieldErrors).map(([key, message]) => <button type="button" key={key} onClick={() => document.getElementById(`field-${key}`)?.focus()}>{message}</button>)}</div>}
        {screen.key === 'jadwal-menu' && <aside className="context-note"><strong>Mengikuti Hari layanan</strong><span>Setiap tanggal akan diperiksa terhadap versi pengaturan Hari layanan yang berlaku pada tanggal tersebut. Tanggal di luar hari aktif atau tanpa pengaturan efektif akan ditolak.</span></aside>}
        {screen.key === 'target-gizi' && <aside className="context-note"><strong>Tanggal berlaku dan dampak historis</strong><span>Jika versi baru berlaku surut, alasan wajib diisi. Backend menandai draf terdampak untuk dihitung ulang dan membuat restatement append-only untuk hasil final tanpa mengubah snapshot atau transaksi lama.</span></aside>}
        {record && screen.recordMutation === 'VERSION' && <aside className="context-note"><strong>Riwayat tetap tersimpan</strong><span>Perubahan ini disimpan sebagai versi baru dan tidak menimpa data sebelumnya.</span></aside>}
        {screen.key === 'menu' && <aside className="context-note menu-nutrition-snapshot-note"><strong>Snapshot gizi versi Menu</strong><span>Nilai final dibekukan saat Menu disetujui dan dipakai kembali untuk tanggal layanan lain tanpa menghitung ulang master bahan. Penyesuaian nilai gizi dilakukan per bahan pada tab Gizi Kalkulasi Menu; total tidak dapat diinput manual.</span></aside>}
        {canChooseNewVersionSource && <>
          <div className="segmented source-mode" role="group" aria-label="Cara melengkapi bahan pokok">
            <button type="button" className={versionSourceMode === 'EXISTING' ? 'active' : ''} aria-pressed={versionSourceMode === 'EXISTING'} onClick={() => changeVersionSourceMode('EXISTING')}>{screen.newVersionSourceOption!.existingLabel}</button>
            <button type="button" className={versionSourceMode === 'NEW' ? 'active' : ''} aria-pressed={versionSourceMode === 'NEW'} onClick={() => changeVersionSourceMode('NEW')}>{screen.newVersionSourceOption!.newLabel}</button>
          </div>
          {versionSourceMode === 'NEW' && <aside className="context-note source-mode-note"><strong>Bahan pokok baru</strong><span>{screen.newVersionSourceOption!.newDescription}</span></aside>}
        </>}
        <div className="form-grid">
          {visibleFields.filter((field) => versionSourceMode !== 'NEW' || field.key !== screen.versionSourceField).map((field) => {
            const className = field.type === 'textarea' || field.type === 'file' || field.type === 'multi-lookup' ? 'field full' : 'field';
            const controlId = `field-${field.key}`;
            const errorId = `${controlId}-error`;
            const lockedDisplay = record && field.lockOnEdit
              ? String(record[field.editDisplayKey ?? field.key] ?? 'Data terpilih')
              : '';
            const content = <>{!(field.type === 'lookup' && field.lookup?.inlineSearch) && <FieldLabel field={field} />}{record && field.lockOnEdit
              ? <input id={controlId} aria-label={`${field.label}${field.required ? ' *' : ''}`} value={lockedDisplay} readOnly aria-readonly="true" />
              : <FieldControl field={field} controlId={controlId} errorId={errorId} invalid={Boolean(fieldErrors[field.key])} value={values[field.key]} onChange={(value) => updateValues((current) => ({ ...current, [field.key]: value }))} onRecord={(record) => applyLookup(field, record)} files={files} setFiles={(next) => { setDirty(true); setFiles(next); }} />}{fieldErrors[field.key] && <small id={errorId} className="field-error" role="alert">{fieldErrors[field.key]}</small>}</>;
            const fieldElement = field.type === 'lookup' || field.type === 'multi-lookup'
              ? <div className={className} key={field.key}>{content}</div>
              : <label className={className} key={field.key}>{content}</label>;
            return <Fragment key={field.key}>{field.sectionTitle && <div className="form-section-heading full"><strong>{field.sectionTitle}</strong>{field.sectionDescription && <span>{field.sectionDescription}</span>}</div>}{fieldElement}</Fragment>;
          })}
          {(screen.repeaters ?? []).map((repeater) => <RepeaterEditor key={repeater.key} repeater={repeater} rows={repeaters[repeater.key]} onChange={(rows) => { setDirty(true); setRepeaters({ ...repeaters, [repeater.key]: rows }); }} />)}
        </div>
        <div className="dialog-actions sticky-form-actions"><span>{dirty ? 'Ada perubahan yang belum disimpan.' : record ? 'Simpan untuk membuat catatan sesuai data yang ditampilkan.' : 'Lengkapi formulir sebelum menyimpan.'}</span><button type="button" className="button" disabled={pending} onClick={requestClose}>Batal</button><button className="button primary" disabled={pending}>{pending ? 'Menyimpan...' : versionSourceMode === 'NEW' ? 'Simpan bahan dan gizi' : 'Simpan'}</button></div>
      </form>
      {confirmCancel && <div className="nested-confirm form-cancel-confirm" role="alertdialog" aria-labelledby="cancel-form-title"><strong id="cancel-form-title">Buang perubahan yang belum disimpan?</strong><p>Isian pada formulir ini akan hilang dan tidak dapat dipulihkan.</p><div className="button-row"><button type="button" className="button" onClick={() => setConfirmCancel(false)}>Lanjut mengisi</button><button type="button" className="button danger" onClick={onCancel}>Buang perubahan</button></div></div>}
  </Dialog>;
}

function jakartaDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
