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

type Draft = { harga: string; satuan: string; gram: string; sumber: string; referensi: string; catatan: string };
const money = (value?: string | null) => value == null ? 'Belum tersedia' : `Rp ${value.split('.')[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
const label = (value?: string) => enumLabel(value ?? 'BELUM_LENGKAP');

export function FoodCostProposalPanel({ calculation }: { calculation: MenuCalculation }) {
  const permissions = useSession((state) => state.user?.permissions);
  const canInput = can('foodCost', 'input', permissions);
  const [selectedId, setSelectedId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const list = useQuery({ queryKey: ['food-cost', 'proposals'], queryFn: ({ signal }) => foodCostApi.list(signal) });
  const existing = list.data?.items.find((item) => item.snapshotKalkulasiId === calculation.id);
  const detailId = selectedId || existing?.id || '';
  const detail = useQuery({ queryKey: ['food-cost', 'proposal', detailId], queryFn: ({ signal }) => foodCostApi.detail(detailId, signal), enabled: Boolean(detailId) });
  const proposal = detail.data ?? existing;
  const needsRevision = proposal?.statusReview === 'PERLU_REVISI_AG';
  const showEditor = canInput && (!proposal || editing || needsRevision);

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
    onSuccess: (data) => { setSelectedId(data.id); setEditing(false); setDrafts({}); setFeedback(proposal ? 'Versi baru draf usulan tersimpan. Versi sebelumnya tetap tersedia pada riwayat.' : 'Draf usulan biaya menu tersimpan. Total dihitung otomatis tanpa pembulatan tersembunyi.'); void queryClient.invalidateQueries({ queryKey: ['food-cost'] }); },
    onError: (error) => setFeedback(errorMessage(error)),
  });
  const submit = useMutation({ mutationFn: (id: string) => foodCostApi.submit(id), onSuccess: (data) => { setSelectedId(data.id); setFeedback('Usulan dikirim ke Pengawas Keuangan. Pemeriksaan tidak akan mengubah isi usulan asli.'); void queryClient.invalidateQueries({ queryKey: ['food-cost'] }); }, onError: (error) => setFeedback(errorMessage(error)) });

  function update(id: string, field: keyof Draft, value: string) { setDrafts((current) => ({ ...current, [id]: { ...current[id], [field]: value } })); }
  if (list.isLoading) return <LoadingState label="Memuat usulan biaya menu" />;
  if (list.error) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  return <section className="food-cost-proposal">
    <div className="section-heading"><div><h2>Usulan harga Ahli Gizi</h2><p>Harga, satuan, konversi, dan sumber diajukan per bahan. Total biaya dihitung otomatis dari kebutuhan kotor beserta cadangannya.</p></div>{proposal && <StatusChip value={proposal.statusReview} displayLabel={label(proposal.statusReview)} />}</div>
    {feedback && <div className="inline-alert" role="status">{feedback}</div>}
    {needsRevision && <div className="inline-alert" role="alert">Pengawas Keuangan meminta revisi. Periksa keputusan dan alasan per bahan, lalu simpan sebagai versi usulan baru.</div>}
    {detail.isLoading ? <LoadingState label="Memuat detail usulan" /> : proposal && !showEditor ? <><ProposalComparison proposal={proposal} />{proposal.statusProposal === 'DRAFT_AG' && canInput && <div className="panel-actions"><button className="button secondary" onClick={() => { setDrafts({}); setEditing(true); }}>Ubah sebagai versi baru</button></div>}</> : !proposal && !canInput ? <EmptyState title="Belum ada usulan" detail="Ahli Gizi belum mengajukan harga untuk hasil kalkulasi ini." /> : <>
      <div className="table-wrap"><table className="data-table food-cost-entry-table"><thead><tr><th>Bahan / kebutuhan</th><th>Harga usulan</th><th>Satuan</th><th>Gram/satuan</th><th>Sumber harga</th><th>Referensi / catatan</th></tr></thead><tbody>{calculation.items.map((item) => { const draft = drafts[item.bahanId]; return <tr key={item.bahanId}>
        <td data-label="Bahan"><strong>{item.bahanNama}</strong><small>{item.kebutuhanDenganBufferGram} g termasuk cadangan</small></td>
        <td data-label="Harga usulan"><input aria-label={`Harga usulan ${item.bahanNama}`} required inputMode="numeric" pattern="\d+" value={draft?.harga ?? ''} onChange={(event) => update(item.bahanId, 'harga', event.target.value)} /></td>
        <td data-label="Satuan"><input aria-label={`Satuan harga ${item.bahanNama}`} required placeholder="Contoh: kg" value={draft?.satuan ?? ''} onChange={(event) => update(item.bahanId, 'satuan', event.target.value)} /></td>
        <td data-label="Gram/satuan"><input aria-label={`Konversi ${item.bahanNama}`} required inputMode="decimal" placeholder="Contoh: 1000" value={draft?.gram ?? ''} onChange={(event) => update(item.bahanId, 'gram', event.target.value)} /></td>
        <td data-label="Sumber"><input aria-label={`Sumber harga ${item.bahanNama}`} required placeholder="Nama pemasok / dokumen" value={draft?.sumber ?? ''} onChange={(event) => update(item.bahanId, 'sumber', event.target.value)} /></td>
        <td data-label="Referensi"><input aria-label={`Referensi ${item.bahanNama}`} placeholder="Nomor/tautan referensi (opsional)" value={draft?.referensi ?? ''} onChange={(event) => update(item.bahanId, 'referensi', event.target.value)} /><input aria-label={`Catatan ${item.bahanNama}`} placeholder="Catatan (opsional)" value={draft?.catatan ?? ''} onChange={(event) => update(item.bahanId, 'catatan', event.target.value)} /></td>
      </tr>; })}</tbody></table></div><p className="required-fields-note">Harga, satuan, konversi, dan sumber wajib untuk setiap bahan.</p><div className="panel-actions">{editing && <button className="button secondary" disabled={create.isPending} onClick={() => { setEditing(false); setDrafts({}); }}>Batal</button>}<button className="button primary" disabled={create.isPending} onClick={() => create.mutate()}>{create.isPending ? 'Menghitung & menyimpan...' : proposal ? 'Simpan versi revisi' : 'Simpan draft usulan'}</button></div>
    </>}
    {proposal?.statusProposal === 'DRAFT_AG' && canInput && !showEditor && <div className="panel-actions"><button className="button primary" disabled={submit.isPending} onClick={() => submit.mutate(proposal.id)}>{submit.isPending ? 'Mengirim...' : 'Ajukan ke Pengawas Keuangan'}</button></div>}
  </section>;
}

function ProposalComparison({ proposal }: { proposal: FoodCostProposal }) {
  const reviewById = new Map((proposal.reviewTerbaru?.items ?? []).map((item) => [item.bahanId, item]));
  return <><div className="cost-summary"><article><span>Total usulan Ahli Gizi</span><strong>{money(proposal.totalUsulanExactRupiah)}</strong></article><article><span>Total disetujui Pengawas Keuangan</span><strong>{money(proposal.reviewTerbaru?.totalDisetujuiExactRupiah)}</strong></article><article><span>Selisih total</span><strong>{money(proposal.reviewTerbaru?.selisihTotalExactRupiah)}</strong></article><article><span>Terhadap pagu</span><strong>{label(proposal.reviewTerbaru?.statusPagu)}</strong><small>{money(proposal.reviewTerbaru?.paguTotalRupiah)}</small></article></div>
    <div className="table-wrap"><table className="data-table comparison-table"><thead><tr><th>Bahan</th><th>Usulan Ahli Gizi</th><th>Harga yang disetujui</th><th>Selisih</th><th>Dasar & alasan</th></tr></thead><tbody>{proposal.items.map((item) => { const review = reviewById.get(item.bahanId); return <tr key={item.bahanId}><td data-label="Bahan"><strong>{item.bahanNama}</strong><small>{item.kebutuhanDenganBufferGram} g</small></td><td data-label="Usulan"><strong>{money(item.hargaUsulanRupiah)} / {item.satuanHarga}</strong><small>{item.gramPerSatuan} g/satuan · {item.sumberHarga}</small><small>Dampak {money(item.biayaUsulanExactRupiah)}</small></td><td data-label="Harga disetujui">{review?.hargaDisetujuiRupiah ? <><strong>{money(review.hargaDisetujuiRupiah)} / {review.satuanDisetujui}</strong><small>Dampak {money(review.biayaDisetujuiExactRupiah)}</small></> : 'Belum diputuskan'}</td><td data-label="Selisih">{review ? <><strong>{money(review.selisihHargaRupiah)}</strong><small>{review.selisihHargaPersen ?? '—'}%</small><small>Dampak {money(review.selisihBiayaExactRupiah)}</small></> : '—'}</td><td data-label="Dasar"><strong>{label(review?.dasarBiaya ?? review?.keputusan)}</strong><small>{review?.alasan ?? '—'}</small>{review?.het && <small>HET v{String(review.het.versi)} · {String(review.het.sumber)}</small>}<small>{proposal.reviewTerbaru?.direviewOlehNama ? `Pemeriksa: ${proposal.reviewTerbaru.direviewOlehNama}` : ''}</small></td></tr>; })}</tbody></table></div>
  </>;
}
