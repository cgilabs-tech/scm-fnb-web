import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { errorMessage, foodCostApi } from '../../lib/api';
import type { FoodCostProposal, MenuCalculation } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { StatusChip } from '../../shared/StatusChip';
import { enumLabel } from '../../shared/format';
import { UI_TERMS } from '../../shared/terms';

type Draft = { harga: string; satuan: string; gram: string; sumber: string; referensi: string; catatan: string };
const money = (value?: string | null) => {
  if (value == null) return 'Belum tersedia';
  const [whole, fraction] = value.split('.');
  const usefulFraction = fraction?.replace(/0+$/, '');
  return `Rp ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${usefulFraction ? `,${usefulFraction}` : ''}`;
};
const label = (value?: string) => enumLabel(value ?? 'BELUM_LENGKAP');
const revisionDecisionCodes = new Set(['DITOLAK_PERLU_REVISI', 'PERLU_MAPPING_HET', 'PERLU_KONVERSI']);
function revisionItems(proposal?: FoodCostProposal) { return proposal?.reviewTerbaru?.items.filter((item) => revisionDecisionCodes.has(item.keputusan)) ?? []; }

export function FoodCostProposalPanel({ calculation, focusIngredient }: { calculation: MenuCalculation; focusIngredient?: { id: string; proposalId?: string } }) {
  const permissions = useSession((state) => state.user?.permissions);
  const canInput = can('foodCost', 'input', permissions);
  const [selectedId, setSelectedId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'error'>('success');
  const list = useQuery({ queryKey: ['food-cost', 'proposals'], queryFn: ({ signal }) => foodCostApi.list(signal) });
  const existing = list.data?.items.find((item) => item.snapshotKalkulasiId === calculation.id);
  const detailId = selectedId || focusIngredient?.proposalId || existing?.id || '';
  const detail = useQuery({ queryKey: ['food-cost', 'proposal', detailId], queryFn: ({ signal }) => foodCostApi.detail(detailId, signal), enabled: Boolean(detailId) });
  const proposal = detail.data ?? existing;
  const needsRevision = proposal?.statusReview === 'PERLU_REVISI_AG';
  const showEditor = canInput && (!proposal || editing || needsRevision);
  useEffect(() => {
    if (!focusIngredient || !proposal || detail.isFetching) return;
    const frame = requestAnimationFrame(() => {
      const rows = document.querySelectorAll<HTMLTableRowElement>('[data-cost-ingredient]');
      const row = Array.from(rows).find((entry) => entry.dataset.costIngredient === focusIngredient.id);
      if (!row) return;
      row.focus({ preventScroll: true });
      row.scrollIntoView?.({ block: 'center', inline: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusIngredient, proposal?.id, detail.isFetching, showEditor]);
  const requiredFields = calculation.items.length * 4;
  const completedRequiredFields = calculation.items.reduce((total, item) => {
    const draft = drafts[item.bahanId];
    return total + [draft?.harga, draft?.satuan, draft?.gram, draft?.sumber].filter((value) => Boolean(value?.trim())).length;
  }, 0);
  const requiredInputsComplete = requiredFields > 0 && completedRequiredFields === requiredFields;
  const requiredInputsValid = requiredInputsComplete && calculation.items.every((item) => {
    const draft = drafts[item.bahanId];
    return /^\d+$/.test(draft?.harga.trim() ?? '') && /^\d+(?:\.\d+)?$/.test(draft?.gram.trim() ?? '') && Boolean(draft?.satuan.trim()) && Boolean(draft?.sumber.trim());
  });

  useEffect(() => {
    if (list.isLoading || (detailId && detail.isLoading) || !showEditor || Object.keys(drafts).length) return;
    setDrafts(Object.fromEntries(calculation.items.map((item) => [item.bahanId, {
      harga: proposal?.items.find((entry) => entry.bahanId === item.bahanId)?.hargaUsulanRupiah ?? item.estimasiBiaya?.hargaRupiahPerSatuan ?? '',
      satuan: proposal?.items.find((entry) => entry.bahanId === item.bahanId)?.satuanHarga ?? item.estimasiBiaya?.satuanHarga ?? '',
      gram: proposal?.items.find((entry) => entry.bahanId === item.bahanId)?.gramPerSatuan ?? item.estimasiBiaya?.gramPerSatuan ?? '',
      sumber: proposal?.items.find((entry) => entry.bahanId === item.bahanId)?.sumberHarga ?? item.estimasiBiaya?.hetSumber ?? '',
      referensi: proposal?.items.find((entry) => entry.bahanId === item.bahanId)?.referensiSumber ?? '',
      catatan: proposal?.items.find((entry) => entry.bahanId === item.bahanId)?.catatan ?? '',
    }])));
  }, [calculation.id, proposal, showEditor, list.isLoading, detailId, detail.isLoading, Object.keys(drafts).length]);

  const create = useMutation({
    mutationFn: () => foodCostApi.create({ snapshotKalkulasiId: calculation.id, items: calculation.items.map((item) => ({
      bahanId: item.bahanId, hargaUsulanRupiah: drafts[item.bahanId]?.harga ?? '', satuanHarga: drafts[item.bahanId]?.satuan ?? '',
      gramPerSatuan: drafts[item.bahanId]?.gram ?? '', sumberHarga: drafts[item.bahanId]?.sumber ?? '',
      ...(drafts[item.bahanId]?.referensi ? { referensiSumber: drafts[item.bahanId].referensi } : {}), ...(drafts[item.bahanId]?.catatan ? { catatan: drafts[item.bahanId].catatan } : {}),
    })) }),
    onSuccess: (data) => { setSelectedId(data.id); setEditing(false); setDrafts({}); setFeedbackTone('success'); setFeedback(proposal ? 'Versi baru draf usulan tersimpan. Versi sebelumnya tetap tersedia pada riwayat.' : 'Draf usulan biaya menu tersimpan. Total dihitung otomatis tanpa pembulatan tersembunyi.'); void queryClient.invalidateQueries({ queryKey: ['food-cost'] }); },
    onError: (error) => { setFeedbackTone('error'); setFeedback(errorMessage(error)); },
  });

  function update(id: string, field: keyof Draft, value: string) { setDrafts((current) => ({ ...current, [id]: { ...current[id], [field]: value } })); }
  if (list.isLoading) return <LoadingState label="Memuat usulan biaya menu" />;
  if (list.error) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  return <section className="food-cost-proposal">
    <div className="section-heading"><div><h2>Usulan harga Ahli Gizi</h2><p>Harga, satuan, konversi, dan sumber diajukan per bahan. Total biaya dihitung otomatis dari kebutuhan kotor beserta cadangannya.</p></div>{proposal && <StatusChip value={proposal.statusReview} displayLabel={label(proposal.statusReview)} />}</div>
    <ProposalGuidance proposal={proposal} editing={showEditor} />
    <ProposalTotalBanner proposal={proposal} editing={showEditor} />
    {feedback && <div className={`inline-alert ${feedbackTone === 'success' ? 'success' : ''}`} role={feedbackTone === 'error' ? 'alert' : 'status'}>{feedback}</div>}
    {needsRevision && <RevisionRequest proposal={proposal} />}
    {proposal && showEditor && <ProposalCostSummary proposal={proposal} />}
    {detail.isLoading ? <LoadingState label="Memuat detail usulan" /> : proposal && !showEditor ? <><ProposalComparison proposal={proposal} />{proposal.statusProposal === 'DRAFT_AG' && canInput && <div className="panel-actions"><button className="button secondary" onClick={() => { setDrafts({}); setEditing(true); }}>Ubah sebagai versi baru</button></div>}</> : !proposal && !canInput ? <EmptyState title="Belum ada usulan" detail="Ahli Gizi belum mengajukan harga untuk hasil kalkulasi ini." /> : <>
      <div className="table-wrap"><table className="data-table food-cost-entry-table"><thead><tr><th>Bahan / kebutuhan</th><th>Harga usulan</th><th>Satuan</th><th>Gram/satuan</th><th>Sumber harga</th><th>Referensi / catatan</th></tr></thead><tbody>{calculation.items.map((item) => { const draft = drafts[item.bahanId]; return <tr key={item.bahanId} data-cost-ingredient={item.bahanId} tabIndex={-1}>
        <td data-label="Bahan"><strong>{item.bahanNama}</strong><small>{item.kebutuhanDenganBufferGram} g termasuk cadangan</small></td>
        <td data-label="Harga usulan"><input aria-label={`Harga usulan ${item.bahanNama}`} required inputMode="numeric" pattern="\d+" value={draft?.harga ?? ''} onChange={(event) => update(item.bahanId, 'harga', event.target.value)} /></td>
        <td data-label="Satuan"><input aria-label={`Satuan harga ${item.bahanNama}`} required placeholder="Contoh: kg" value={draft?.satuan ?? ''} onChange={(event) => update(item.bahanId, 'satuan', event.target.value)} /></td>
        <td data-label="Gram/satuan"><input aria-label={`Konversi ${item.bahanNama}`} required inputMode="decimal" placeholder="Contoh: 1000" value={draft?.gram ?? ''} onChange={(event) => update(item.bahanId, 'gram', event.target.value)} /></td>
        <td data-label="Sumber"><input aria-label={`Sumber harga ${item.bahanNama}`} required placeholder="Nama pemasok / dokumen" value={draft?.sumber ?? ''} onChange={(event) => update(item.bahanId, 'sumber', event.target.value)} /></td>
        <td data-label="Referensi"><input aria-label={`Referensi ${item.bahanNama}`} placeholder="Nomor/tautan referensi (opsional)" value={draft?.referensi ?? ''} onChange={(event) => update(item.bahanId, 'referensi', event.target.value)} /><input aria-label={`Catatan ${item.bahanNama}`} placeholder="Catatan (opsional)" value={draft?.catatan ?? ''} onChange={(event) => update(item.bahanId, 'catatan', event.target.value)} /></td>
      </tr>; })}</tbody></table></div><div className={`proposal-completeness ${requiredInputsValid ? 'complete' : ''}`} role="status"><div><strong>{requiredInputsValid ? 'Form wajib siap disimpan' : requiredInputsComplete ? 'Periksa format isian' : 'Lengkapi data wajib'}</strong><span>{completedRequiredFields} dari {requiredFields} kolom wajib terisi. Backend tetap memvalidasi isi saat disimpan.</span></div><span>{requiredInputsValid ? 'Siap disimpan' : requiredInputsComplete ? 'Format belum sesuai' : `${requiredFields - completedRequiredFields} belum diisi`}</span></div><p className="required-fields-note">Harga, satuan, konversi, dan sumber wajib untuk setiap bahan.</p><div className="panel-actions">{editing && <button className="button secondary" disabled={create.isPending} onClick={() => { setEditing(false); setDrafts({}); }}>Batal</button>}<button className="button primary" disabled={create.isPending || !requiredInputsValid} onClick={() => create.mutate()}>{create.isPending ? 'Menghitung & menyimpan...' : proposal ? 'Simpan versi revisi' : 'Simpan draft usulan'}</button></div>
    </>}
    {proposal?.statusProposal === 'DRAFT_AG' && canInput && !showEditor && <div className="proposal-next-step"><div><strong>Draf tanggal ini siap</strong><span>Pengajuan dilakukan satu kali untuk seluruh periode dari ringkasan di atas. Lengkapi tanggal lain yang masih ditandai.</span></div></div>}
  </section>;
}

function ProposalComparison({ proposal }: { proposal: FoodCostProposal }) {
  const reviewById = new Map((proposal.reviewTerbaru?.items ?? []).map((item) => [item.bahanId, item]));
  return <><ProposalCostSummary proposal={proposal} />
    <div className="table-wrap"><table className="data-table comparison-table"><thead><tr><th>Bahan</th><th>Usulan Ahli Gizi</th><th>Harga yang disetujui</th><th>Selisih</th><th>Dasar & alasan</th></tr></thead><tbody>{proposal.items.map((item) => { const review = reviewById.get(item.bahanId); return <tr key={item.bahanId} data-cost-ingredient={item.bahanId} tabIndex={-1}><td data-label="Bahan"><strong>{item.bahanNama}</strong><small>{item.kebutuhanDenganBufferGram} g</small></td><td data-label="Usulan"><strong>{money(item.hargaUsulanRupiah)} / {item.satuanHarga}</strong><small>{item.gramPerSatuan} g/satuan · {item.sumberHarga}</small><small>Dampak {money(item.biayaUsulanExactRupiah)}</small></td><td data-label="Harga disetujui">{review?.hargaDisetujuiRupiah ? <><strong>{money(review.hargaDisetujuiRupiah)} / {review.satuanDisetujui}</strong><small>Dampak {money(review.biayaDisetujuiExactRupiah)}</small></> : 'Belum diputuskan'}</td><td data-label="Selisih">{review ? <><strong>{money(review.selisihHargaRupiah)}</strong><small>{review.selisihHargaPersen ?? '—'}%</small><small>Dampak {money(review.selisihBiayaExactRupiah)}</small></> : '—'}</td><td data-label="Dasar"><strong>{label(review?.dasarBiaya ?? review?.keputusan)}</strong><small>{review?.alasan ?? '—'}</small>{review?.het && <small>HET v{String(review.het.versi)} · {String(review.het.sumber)}</small>}<small>{proposal.reviewTerbaru?.direviewOlehNama ? `Pemeriksa: ${proposal.reviewTerbaru.direviewOlehNama}` : ''}</small></td></tr>; })}</tbody></table></div>
  </>;
}

function ProposalGuidance({ proposal, editing }: { proposal?: FoodCostProposal; editing: boolean }) {
  const needsRevision = proposal?.statusReview === 'PERLU_REVISI_AG';
  const waiting = proposal?.statusReview === 'MENUNGGU_REVIEW';
  const approved = proposal?.statusReview === 'DISETUJUI_FINANCE';
  const draft = proposal?.statusProposal === 'DRAFT_AG';
  const status = needsRevision ? 'Perlu revisi Ahli Gizi' : approved ? 'Disetujui Pengawas Keuangan' : waiting ? 'Menunggu pemeriksaan' : draft ? 'Draf belum diajukan' : 'Belum ada usulan';
  const issue = needsRevision ? `${revisionItems(proposal).length} bahan memiliki keputusan pemeriksaan yang perlu ditindaklanjuti.` : approved ? 'Tidak ada revisi yang diminta oleh Pengawas Keuangan.' : waiting ? 'Usulan sudah terkirim dan tidak dapat diubah selama menunggu pemeriksaan.' : draft && !editing ? 'Draf belum dikirim kepada Pengawas Keuangan.' : 'Harga, satuan, konversi, dan sumber wajib diisi untuk setiap bahan.';
  const next = needsRevision ? 'Periksa alasan Pengawas Keuangan, perbaiki data, lalu simpan sebagai versi revisi.' : approved ? 'Hasil pemeriksaan tersedia; penerbitan kebutuhan pengadaan tetap dilakukan Pengawas Keuangan.' : waiting ? 'Tunggu keputusan Pengawas Keuangan; tidak ada tindakan Ahli Gizi saat ini.' : draft && !editing ? 'Pastikan seluruh tanggal lengkap, lalu ajukan satu periode dari ringkasan.' : 'Lengkapi form dan simpan draf usulan.';
  const owner = waiting || approved ? 'Pengawas Keuangan' : 'Ahli Gizi';
  return <dl className={`proposal-guidance${needsRevision ? ' revision' : approved ? ' approved' : ''}`} aria-label="Ringkasan alur usulan biaya">
    <div><dt>Status saat ini</dt><dd>{status}</dd></div>
    <div><dt>Yang perlu diperhatikan</dt><dd>{issue}</dd></div>
    <div><dt>Tindakan berikutnya</dt><dd>{next}</dd></div>
    <div><dt>Pemilik tahap berikutnya</dt><dd>{owner}</dd></div>
  </dl>;
}

function RevisionRequest({ proposal }: { proposal: FoodCostProposal }) {
  const reviewedItems = revisionItems(proposal);
  return <aside className="proposal-revision-request" role="alert" aria-labelledby="proposal-revision-title">
    <div><span className="eyebrow">Tindakan Ahli Gizi</span><h3 id="proposal-revision-title">Perbaiki permintaan dari Pengawas Keuangan</h3><p>Usulan asli dan hasil pemeriksaan tetap tersimpan. Perubahan berikut akan dibuat sebagai versi baru.</p></div>
    {proposal.reviewTerbaru?.catatan && <p className="proposal-review-note"><strong>Catatan umum</strong>{proposal.reviewTerbaru.catatan}</p>}
    <ul>{reviewedItems.map((item) => <li key={item.bahanId}><span aria-hidden="true">!</span><div><strong>{item.bahanNama}</strong><small>{label(item.keputusan)} · {item.alasan ?? 'Alasan rinci tidak tersedia'}</small></div></li>)}</ul>
  </aside>;
}

function ProposalTotalBanner({ proposal, editing }: { proposal?: FoodCostProposal; editing: boolean }) {
  return <aside className={`food-cost-total-banner${proposal ? ' available' : ''}`} aria-label={`Total ${UI_TERMS.menuCost.toLowerCase()}`}>
    <div><span>Total harga paket menu</span><strong>{money(proposal?.totalUsulanExactRupiah)}</strong><small>{proposal?.jumlahPorsiTotal ? `${proposal.jumlahPorsiTotal} porsi` : ''}</small></div>
    <div><span>{UI_TERMS.menuCost} usulan per porsi</span><strong>{money(proposal?.foodCostUsulanPerPorsiExactRupiah)}</strong></div>
    <p>{proposal ? (editing ? 'Ini total versi tersimpan saat ini. Simpan perubahan agar backend menghitung total versi baru.' : 'Total authoritative hasil perhitungan backend, termasuk biaya bumbu.') : 'Lengkapi harga setiap bahan lalu simpan draft. Backend akan menghitung dan menampilkan total di sini.'}</p>
  </aside>;
}

function ProposalCostSummary({ proposal }: { proposal: FoodCostProposal }) {
  const budget = proposal.reviewTerbaru?.proyeksiFinal?.status === 'DISETUJUI_FINANCE'
    ? proposal.reviewTerbaru.proyeksiFinal.perbandinganPaguFinal
    : proposal.perbandinganPaguUsulan;
  const missing = proposal.perbandinganPaguUsulan?.kekurangan ?? [];
  return <div className="cost-summary"><article><span>Bahan utama usulan</span><strong>{money(proposal.totalBahanUtamaUsulanExactRupiah ?? proposal.totalUsulanExactRupiah)}</strong></article><article><span>Biaya bumbu ({proposal.bumbuPersen ?? '0'}%)</span><strong>{money(proposal.biayaBumbuUsulanExactRupiah ?? '0')}</strong></article><article><span>Total paket usulan</span><strong>{money(proposal.totalUsulanExactRupiah)}</strong></article><article><span>{UI_TERMS.menuCost} usulan per porsi</span><strong>{money(proposal.foodCostUsulanPerPorsiExactRupiah)}</strong><small>{proposal.jumlahPorsiTotal ? `${proposal.jumlahPorsiTotal} porsi` : `${UI_TERMS.storedCalculation} tidak memiliki jumlah porsi`}</small></article><article><span>Total paket disetujui</span><strong>{money(proposal.reviewTerbaru?.totalDisetujuiExactRupiah)}</strong><small>{proposal.reviewTerbaru?.totalDisetujuiExactRupiah ? 'Hasil pemeriksaan Keuangan' : 'Menunggu pemeriksaan Keuangan'}</small></article><article><span>{UI_TERMS.menuCost} disetujui per porsi</span><strong>{money(proposal.reviewTerbaru?.foodCostDisetujuiPerPorsiExactRupiah)}</strong><small>{proposal.reviewTerbaru?.foodCostDisetujuiPerPorsiExactRupiah ? 'Hasil pemeriksaan Keuangan' : 'Tersedia setelah pemeriksaan Keuangan'}</small></article><article><span>Selisih pemeriksaan vs usulan</span><strong>{money(proposal.reviewTerbaru?.selisihTotalExactRupiah)}</strong><small>{proposal.reviewTerbaru?.selisihTotalExactRupiah ? 'Disetujui − usulan' : 'Tersedia setelah pemeriksaan Keuangan'}</small></article><article><span>Selisih terhadap {UI_TERMS.budgetLimit.toLowerCase()}</span><strong>{money(budget?.selisihExactRupiah)}</strong><small>{budget?.selisihExactRupiah ? `${UI_TERMS.budgetLimit} − total paket` : missing.join(', ') || `${UI_TERMS.budgetLimit} efektif belum tersedia`}</small></article><article><span>Status {UI_TERMS.budgetLimit.toLowerCase()}</span><strong>{label(budget?.status)}</strong><small>{budget?.paguTotalRupiah ? `Total ${UI_TERMS.budgetLimit.toLowerCase()} ${money(budget.paguTotalRupiah)}` : missing.join(', ') || `${UI_TERMS.budgetLimit} efektif belum tersedia`}</small></article></div>;
}
