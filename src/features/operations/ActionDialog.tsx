import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { useState, type FormEvent } from 'react';
import { apiRequest, errorMessage, makeIdempotencyKey } from '../../lib/api';
import type { DomainRecord } from '../../lib/contract';
import type { FieldSpec, ScreenAction } from './registry';
import { enumLabel } from '../../shared/format';

function initialValue(field: FieldSpec) {
  if (field.type === 'checkbox') return false;
  return '';
}

function actionImpact(action: ScreenAction): string {
  if (action.impact) return action.impact;
  if (action.tone === 'danger') return 'Tindakan ini mengubah status catatan dan dapat menghentikan proses berikutnya. Riwayat tindakan tetap tersimpan.';
  if (action.key === 'setujui') return 'Setelah disetujui, catatan dapat melanjutkan ke tahap operasional berikutnya. Keputusan dan identitas pelaksana dicatat dalam riwayat.';
  if (action.key === 'verifikasi') return 'Verifikasi menandai catatan telah diperiksa dan dapat membuka tahap berikutnya. Keputusan ini dicatat dalam riwayat.';
  if (action.key === 'tutup' || action.key === 'selesai') return 'Tindakan ini menandai pekerjaan selesai. Catatan lama tetap tersedia dalam riwayat.';
  return 'Tindakan ini memperbarui status catatan. Data sebelumnya dan identitas pelaksana tetap tercatat dalam riwayat.';
}

export interface ActionSubmission { reason?: string; evidenceKey?: string; data: Record<string, unknown>; }

export function ActionDialog({ record, action, pending, onCancel, onSubmit }: { record: DomainRecord; action: ScreenAction; pending: boolean; onCancel: () => void; onSubmit: (submission: ActionSubmission) => void }) {
  const [values, setValues] = useState<Record<string, string | boolean>>(Object.fromEntries((action.fields ?? []).map((field) => [field.key, initialValue(field)])));
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState<File>();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    try {
      let evidenceKey: string | undefined;
      if (action.requiresEvidence) {
        if (!evidence) return setError('Bukti penyelesaian wajib dipilih.');
        setUploading(true);
        const form = new FormData(); form.append('file', evidence);
        evidenceKey = (await apiRequest<{ id: string }>('/lampiran', { method: 'POST', body: form, idempotencyKey: makeIdempotencyKey() })).id;
      }
      const data = Object.fromEntries((action.fields ?? []).map((field) => {
        const value = values[field.key];
        return [field.key, ['integer','money'].includes(field.type??'') && value !== '' ? Number(value) : value];
      }).filter(([, value]) => value !== ''));
      onSubmit({ reason: reason || undefined, evidenceKey, data });
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setUploading(false); }
  }

  const busy = pending || uploading;
  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (!busy && event.target === event.currentTarget) onCancel(); }}>
    <section className="dialog action-dialog" role="dialog" aria-modal="true" aria-labelledby="action-title">
      <div className="dialog-header"><div><span className="eyebrow">Konfirmasi tindakan</span><h2 id="action-title">{action.label}</h2><p>{String(record.nama ?? record.nomor ?? record.judul ?? 'Catatan terpilih')}</p></div><button className="icon-button" disabled={busy} aria-label="Tutup dialog" onClick={onCancel}>×</button></div>
      <form onSubmit={submit}>
        <aside className={`action-impact ${action.tone === 'danger' ? 'danger' : ''}`}><strong>Dampak setelah dikonfirmasi</strong><span>{actionImpact(action)}</span></aside>
        <div className="form-grid">
          {(action.fields ?? []).map((field) => <label className={field.type === 'textarea' ? 'field full' : 'field'} key={field.key}><span>{field.label}{field.required && ' *'}</span>{field.type === 'textarea' ? <textarea required={field.required} value={String(values[field.key])} onChange={(event) => setValues({ ...values, [field.key]: event.target.value })} /> : field.options ? <SearchableSelect required={field.required} value={String(values[field.key])} onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}><option value="">Pilih...</option>{field.options.map((option) => <option key={option} value={option}>{field.optionLabels?.[option] ?? enumLabel(option)}</option>)}</SearchableSelect> : <input required={field.required} type={['number','integer','money','decimal'].includes(field.type??'')?'number':field.type ?? 'text'} step={field.type==='decimal'||field.type==='number'?'any':undefined} value={String(values[field.key])} onChange={(event) => setValues({ ...values, [field.key]: event.target.value })} />}</label>)}
          {action.requiresReason && <label className="field full"><span>Alasan *</span><textarea required value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
          {action.requiresEvidence && <label className="field full"><span>Bukti penyelesaian *</span><input type="file" required accept="image/*,.pdf" onChange={(event) => setEvidence(event.target.files?.[0])} /></label>}
        </div>
        {error && <div className="inline-alert" role="alert">{error}</div>}
        <div className="dialog-actions"><button type="button" className="button" disabled={busy} onClick={onCancel}>Batal</button><button className={`button ${action.tone ?? 'primary'}`} disabled={busy}>{busy ? 'Menyimpan...' : action.label}</button></div>
      </form>
    </section>
  </div>;
}
