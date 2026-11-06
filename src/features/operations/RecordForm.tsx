import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest, errorMessage, makeIdempotencyKey, resourceApi } from '../../lib/api';
import type { DomainRecord } from '../../lib/contract';
import { canEditSalary } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { isPositiveDecimal } from '../../shared/decimal';
import { humanize } from '../../shared/format';
import type { FieldSpec, LookupSpec, RepeaterSpec, ScreenConfig } from './registry';

type FieldValue = string | boolean | string[];
type RowValue = Record<string, string | boolean>;

function initialValues(fields: FieldSpec[]) {
  return Object.fromEntries(fields.filter((field) => field.type !== 'file').map((field) => [field.key, field.type === 'checkbox' ? false : field.type === 'multi-lookup' ? [] : ''])) as Record<string, FieldValue>;
}

function recordValues(fields: FieldSpec[], record?: DomainRecord) {
  if (!record) return initialValues(fields);
  return Object.fromEntries(fields.filter((field) => field.type !== 'file').map((field) => {
    const value = record[field.key];
    if (field.type === 'checkbox') return [field.key, Boolean(value)];
    if (field.type === 'multi-lookup') return [field.key, Array.isArray(value) ? value.map(String) : []];
    return [field.key, value == null ? '' : String(value)];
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
    return [repeater.key, rows.length ? rows : [emptyRow(repeater)]];
  }));
}

function emptyRow(repeater: RepeaterSpec): RowValue {
  return Object.fromEntries(repeater.fields.map((field) => [field.key, field.type === 'checkbox' ? false : '']));
}

function LookupField({ field, value, onChange, onRecord, multiple = false }: { field: FieldSpec; value: string | string[]; onChange: (value: string | string[]) => void; onRecord?: (record: DomainRecord) => void; multiple?: boolean }) {
  const lookup = field.lookup as LookupSpec;
  const [search, setSearch] = useState('');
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
  return <div className="lookup-field">
    {lookup.searchable && <div className="lookup-search"><span aria-hidden="true">⌕</span><input type="search" aria-label={`Cari ${field.label}`} placeholder={`Ketik untuk mencari ${field.label.toLowerCase()}...`} value={search} onChange={(event) => setSearch(event.target.value)} /></div>}
    <select
      aria-label={`${field.label}${field.required ? ' *' : ''}`}
      required={field.required}
      multiple={multiple}
      value={value}
      onChange={(event) => {
        const visibleSelection = Array.from(event.currentTarget.selectedOptions, (option) => option.value);
        const next = multiple ? [...new Set([...selectedValues.filter((id) => !visibleIds.has(id)), ...visibleSelection])] : event.currentTarget.value;
        onChange(next);
        if (!multiple) { const selected = records.find((record) => record.id === next); if (selected) onRecord?.(selected); }
      }}
      aria-describedby={query.error ? `${field.key}-lookup-error` : undefined}
    >
      {!multiple && <option value="">{query.isLoading ? 'Memuat pilihan...' : 'Pilih...'}</option>}
      {selectedValues.filter((id) => !visibleIds.has(id)).map((id) => <option key={`selected-${id}`} value={id}>{knownLabels[id] ?? 'Pilihan saat ini'}</option>)}
      {records.map((record) => <option key={record.id} value={record.id}>{lookupLabel(record, lookup)}</option>)}
    </select>
    {multiple && <small className="field-help">Pilih satu atau beberapa opsi. Tahan Ctrl atau Cmd untuk memilih beberapa sekaligus.</small>}
    {multiple && selectedValues.length > 0 && <div className="lookup-selections" aria-label={`${field.label} terpilih`}>{selectedValues.map((id) => <span key={id}>{knownLabels[id] ?? id}<button type="button" aria-label={`Hapus ${knownLabels[id] ?? id}`} onClick={() => onChange(selectedValues.filter((selected) => selected !== id))}>×</button></span>)}</div>}
    {query.error && <small id={`${field.key}-lookup-error`} className="field-error">Pilihan gagal dimuat. Tutup form dan coba lagi.</small>}
  </div>;
}

function lookupLabel(record: DomainRecord, lookup: LookupSpec): string {
  return `${String(record[lookup.labelKey] ?? record.id)}${lookup.secondaryKey && record[lookup.secondaryKey] != null ? ` - ${String(record[lookup.secondaryKey])}` : ''}`;
}

function FieldControl({ field, value, onChange, onRecord, files, setFiles }: { field: FieldSpec; value: FieldValue; onChange: (value: FieldValue) => void; onRecord?: (record: DomainRecord) => void; files?: Record<string, File | undefined>; setFiles?: (files: Record<string, File | undefined>) => void }) {
  if (field.type === 'lookup' || field.type === 'multi-lookup') return <LookupField field={field} value={value as string | string[]} onChange={onChange} onRecord={onRecord} multiple={field.type === 'multi-lookup'} />;
  if (field.type === 'textarea') return <textarea required={field.required} placeholder={field.placeholder} value={String(value)} onChange={(event) => onChange(event.target.value)} />;
  if (field.type === 'file') return <input type="file" required={field.required} accept="image/*,.pdf" onChange={(event) => setFiles?.({ ...(files ?? {}), [field.key]: event.target.files?.[0] })} />;
  if (field.type === 'checkbox') return <span className="check-field"><input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} /><span>Ya</span></span>;
  if (field.options) return <select required={field.required} value={String(value)} onChange={(event) => onChange(event.target.value)}><option value="">Pilih...</option>{field.options.map((option) => <option key={option} value={option}>{field.optionLabels?.[option] ?? option}</option>)}</select>;
  const numeric=['number','integer','money','decimal'].includes(field.type??'');
  return <input required={field.required} type={numeric?'number':field.type ?? 'text'} step={field.type === 'decimal'||field.type==='number' ? 'any' : numeric?'1':undefined} placeholder={field.placeholder} value={String(value)} onChange={(event) => onChange(event.target.value)} />;
}

function RepeaterEditor({ repeater, rows, onChange }: { repeater: RepeaterSpec; rows: RowValue[]; onChange: (rows: RowValue[]) => void }) {
  function update(index: number, key: string, value: FieldValue) {
    onChange(rows.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: Array.isArray(value) ? value.join(',') : value } : row));
  }
  return <fieldset className="repeater full">
    <legend>{repeater.label}</legend>
    <div className="repeater-list">
      {rows.map((row, index) => <section className="repeater-row" key={`${repeater.key}-${index}`}>
        <div className="repeater-heading"><strong>{repeater.fixedOptions ? `Porsi ${humanize(row[repeater.fixedOptions.field])}` : `Item ${index + 1}`}</strong>{!repeater.fixedOptions && rows.length > 1 && <button type="button" className="text-button danger" onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}>Hapus</button>}</div>
        <div className="form-grid">
          {repeater.fields.filter((field) => field.key !== repeater.fixedOptions?.field).map((field) => {
            const content = <><span>{field.label}{field.required && ' *'}</span><FieldControl field={field} value={row[field.key] ?? ''} onChange={(value) => update(index, field.key, value)} /></>;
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

export function RecordForm({ screen, record, onSaved, onCancel }: { screen: ScreenConfig; record?: DomainRecord; onSaved: () => void; onCancel: () => void }) {
  const role = useSession((state) => state.user?.role);
  const fields = (screen.fields ?? []).filter((field) => field.sensitive !== 'salary' || canEditSalary(role));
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

  function applyLookup(field: FieldSpec, record: DomainRecord) {
    const lookup = field.lookup;
    if (!lookup) return;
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
      for (const repeater of screen.repeaters ?? []) body[repeater.key] = repeaters[repeater.key].map((row) => serializeRow(repeater, row));
      for (const [key, file] of Object.entries(files)) {
        if (!file) continue;
        const form = new FormData(); form.append('file', file);
        const uploaded = await apiRequest<{ id: string }>('/lampiran', { method: 'POST', body: form, idempotencyKey: makeIdempotencyKey() });
        body[`${key}LampiranId`] = uploaded.id;
      }
      const directContract = ['/pengadaan/po', '/gudang/penerimaan', '/keuangan/invoice', '/keuangan/nota-kredit', '/fondasi/pengguna'].includes(screen.endpoint);
       const versionSourceId = screen.versionSourceField ? String(body[screen.versionSourceField] ?? '') : '';
       if (screen.versionSourceField) delete body[screen.versionSourceField];
       if(record&&screen.recordMutation==='PATCH')await resourceApi.patch(screen.endpoint,record.id,record.version??1,body,directContract);
       else if(record&&screen.recordMutation==='VERSION')await resourceApi.version(screen.endpoint,record.id,body);
       else if(versionSourceId)await resourceApi.version(screen.endpoint,versionSourceId,body);
      else if (screen.mutationMethod === 'PATCH') await resourceApi.updateSingleton(screen.endpoint, body);
      else await resourceApi.create(screen.endpoint, body, undefined, directContract);
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
      if (cause instanceof ApiError) setFieldErrors(Object.fromEntries((cause.body.details ?? []).filter((detail) => detail.field).map((detail) => [detail.field!, detail.message ?? cause.message])));
    } finally { setPending(false); }
  }

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
    <section className="dialog wide" role="dialog" aria-modal="true" aria-labelledby="form-title">
      <div className="dialog-header"><div><span className="eyebrow">{record?(screen.updateLabel ?? (screen.recordMutation==='VERSION'?'Versi baru':'Perbarui data')):'Entri baru'}</span><h2 id="form-title">{record?screen.title:screen.createLabel ?? screen.title}</h2></div><button className="icon-button" aria-label="Tutup formulir" onClick={onCancel}>×</button></div>
      <form onSubmit={submit}>
        {record && screen.recordMutation === 'VERSION' && <aside className="context-note"><strong>Riwayat tetap tersimpan</strong><span>Perubahan ini disimpan sebagai versi baru dan tidak menimpa data sebelumnya.</span></aside>}
        <div className="form-grid">
          {fields.map((field) => {
            const className = field.type === 'textarea' || field.type === 'file' || field.type === 'multi-lookup' ? 'field full' : 'field';
            const content = <><span>{field.label}{field.required && ' *'}</span><FieldControl field={field} value={values[field.key]} onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))} onRecord={(record) => applyLookup(field, record)} files={files} setFiles={setFiles} />{fieldErrors[field.key] && <small className="field-error" role="alert">{fieldErrors[field.key]}</small>}</>;
            return field.type === 'lookup' || field.type === 'multi-lookup'
              ? <div className={className} key={field.key}>{content}</div>
              : <label className={className} key={field.key}>{content}</label>;
          })}
          {(screen.repeaters ?? []).map((repeater) => <RepeaterEditor key={repeater.key} repeater={repeater} rows={repeaters[repeater.key]} onChange={(rows) => setRepeaters({ ...repeaters, [repeater.key]: rows })} />)}
        </div>
        {error && <div className="inline-alert" role="alert">{error}</div>}
        <div className="dialog-actions"><button type="button" className="button" onClick={onCancel}>Batal</button><button className="button primary" disabled={pending}>{pending ? 'Menyimpan...' : 'Simpan'}</button></div>
      </form>
    </section>
  </div>;
}
