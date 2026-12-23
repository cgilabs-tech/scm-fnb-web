import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { bddOperationalApi, errorMessage, makeIdempotencyKey } from '../../lib/api';
import type { BddOperationalRecord } from '../../lib/contract';
import { queryClient } from '../../lib/query-client';
import { ErrorState, LoadingState } from '../../shared/AsyncState';
import { formatDate } from '../../shared/format';
import { Dialog } from '../../shared/ui/Dialog';

export interface BddIngredientContext {
  bahanId: string;
  bahanNama: string;
  bddEfektifPersen?: string;
  bddReferensiPersen?: string;
  bddSumber?: string;
}

function sourceLabel(source?: string): string {
  if (source === 'BDD_OPERASIONAL') return 'BDD operasional';
  if (source === 'BDD_REFERENSI_TKPI') return 'BDD referensi TKPI';
  return source ?? 'BDD referensi bahan';
}

export function BddOperationalDialog({ ingredient, effectiveDate, onClose, onSaved }: {
  ingredient: BddIngredientContext;
  effectiveDate: string;
  onClose: () => void;
  onSaved: (record: BddOperationalRecord) => void;
}) {
  const active = useQuery({
    queryKey: ['bdd-operasional', 'active', ingredient.bahanId],
    queryFn: ({ signal }) => bddOperationalApi.activeForIngredient(ingredient.bahanId, signal),
  });
  return <Dialog title={`Ubah BDD ${ingredient.bahanNama}`} eyebrow="Master bahan" onClose={onClose} isDismissDisabled={active.isFetching}>
    <aside className="context-note"><strong>Berlaku global dan berversi</strong><span>Perubahan berlaku untuk kalkulasi baru bahan ini sesuai tanggal berlaku. Snapshot Menu dan hasil kalkulasi yang sudah tersimpan tidak berubah.</span></aside>
    {active.isLoading ? <LoadingState label="Memuat BDD operasional" />
      : active.error ? <ErrorState error={active.error} onRetry={() => void active.refetch()} />
        : <BddOperationalForm key={active.data?.id ?? 'new'} ingredient={ingredient} effectiveDate={effectiveDate} existing={active.data ?? null} onClose={onClose} onSaved={onSaved} />}
  </Dialog>;
}

function BddOperationalForm({ ingredient, effectiveDate, existing, onClose, onSaved }: {
  ingredient: BddIngredientContext;
  effectiveDate: string;
  existing: BddOperationalRecord | null;
  onClose: () => void;
  onSaved: (record: BddOperationalRecord) => void;
}) {
  const contextualEffectiveValue = Boolean(ingredient.bddSumber);
  const [percent, setPercent] = useState(contextualEffectiveValue ? ingredient.bddEfektifPersen ?? '' : existing?.bddOperasionalPersen ?? ingredient.bddReferensiPersen ?? '');
  const [effectiveFrom, setEffectiveFrom] = useState(effectiveDate);
  const [source, setSource] = useState('');
  const [reason, setReason] = useState('');
  const [idempotencyKey] = useState(makeIdempotencyKey);
  const validPercent = /^\d+(?:\.\d{1,2})?$/.test(percent) && Number(percent) > 0 && Number(percent) <= 100;
  const mutation = useMutation({
    mutationFn: () => bddOperationalApi.save({ bahanId: ingredient.bahanId, bddOperasionalPersen: percent, berlakuDari: effectiveFrom, sumber: source, alasan: reason }, existing?.id, idempotencyKey),
    onSuccess: (record) => {
      void queryClient.invalidateQueries({ queryKey: ['bdd-operasional'] });
      onSaved(record);
    },
  });
  const currentPercent = contextualEffectiveValue ? ingredient.bddEfektifPersen : existing?.bddOperasionalPersen ?? ingredient.bddReferensiPersen;
  const currentSource = contextualEffectiveValue ? ingredient.bddSumber : existing ? 'BDD_OPERASIONAL' : 'BDD_REFERENSI_TKPI';
  return <form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
    <div className="form-grid">
      <label className="field"><span>BDD efektif saat ini</span><input value={currentPercent ? `${currentPercent}% · ${sourceLabel(currentSource)}` : 'Belum tersedia'} readOnly /></label>
      <label className="field"><span>BDD operasional baru (%) <b className="required-marker">*</b></span><input required aria-label="BDD operasional baru (%)" inputMode="decimal" pattern="\d+(\.\d{1,2})?" aria-invalid={percent.length > 0 && !validPercent} value={percent} onChange={(event) => setPercent(event.target.value)} /><small>Lebih dari 0 sampai maksimal 100.</small></label>
      <label className="field"><span>Berlaku dari <b className="required-marker">*</b></span><input required aria-label="Berlaku dari" type="date" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} /></label>
      <label className="field"><span>Sumber pengukuran <b className="required-marker">*</b></span><input required pattern=".*\S.*" maxLength={500} value={source} onChange={(event) => setSource(event.target.value)} placeholder="Contoh: uji timbang dapur" /></label>
      <label className="field full"><span>Alasan penyesuaian <b className="required-marker">*</b></span><textarea required minLength={1} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Jelaskan hasil susut atau trimming aktual" /></label>
    </div>
    {existing && <p className="form-help">Versi lineage terbaru: {existing.bddOperasionalPersen}% berlaku mulai {formatDate(existing.berlakuDari)}. Penyimpanan membuat versi {Number(existing.version) + 1} tanpa menimpa riwayat.</p>}
    {mutation.error && <div className="inline-alert" role="alert">{errorMessage(mutation.error)}</div>}
    <p className="required-fields-note">- Kolom bertanda <b className="required-marker">*</b> wajib diisi.</p>
    <div className="dialog-actions"><button type="button" className="button" disabled={mutation.isPending} onClick={onClose}>Batal</button><button className="button primary" disabled={mutation.isPending || !validPercent || !effectiveFrom || !source.trim() || !reason.trim()}>{mutation.isPending ? 'Menyimpan...' : existing ? 'Simpan versi BDD' : 'Simpan BDD operasional'}</button></div>
  </form>;
}
