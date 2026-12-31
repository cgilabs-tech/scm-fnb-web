import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiBlobRequest, apiRequest, errorMessage } from '../../lib/api';
import type { DomainRecord, Page } from '../../lib/contract';
import { SearchableSelect } from '../../shared/ui/SearchableSelect';

export async function loadVolunteers(signal: AbortSignal) {
  const items: DomainRecord[] = [];
  let page: Page<DomainRecord>;
  do {
    page = await apiRequest<Page<DomainRecord>>(`/master/pegawai?jenisTenaga=RELAWAN&limit=50&offset=${items.length}`, { signal, cache: 'no-store' });
    items.push(...page.items);
  } while (page.items.length && items.length < page.total);
  return { ...page, items };
}

export function PreviewButton({ path, label, payload }: { path: string; label: string; payload?: Record<string, unknown> }) {
  const download = useMutation({ mutationFn: async () => {
    const blob = await apiBlobRequest(path, false, payload);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = path.includes('/slip/') ? 'slip-upah.pdf' : path.includes('/formulir/') ? 'formulir-penyerahan.pdf' : 'pratinjau-tidak-berlaku.pdf';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } });
  return <><button type="button" className="button" disabled={download.isPending} onClick={() => download.mutate()}>{download.isPending ? 'Menyiapkan PDF…' : label}</button>
    {download.error && <p role="alert" className="field-error">{errorMessage(download.error)}</p>}</>;
}

export function PayrollReceipt({ batchId }: { batchId: string }) {
  const [employeeId, select] = useState('');
  const [open, setOpen] = useState(false);
  const roster = useQuery({ queryKey: ['receipt-roster', batchId], enabled: open, staleTime: 0,
    queryFn: ({ signal }) => apiRequest<{ fingerprint: string; items: { employeeId: string; employeeName: string; employeePosition: string }[] }>(`/keuangan/payroll/${batchId}/tanda-terima/penerima`, { signal, cache: 'no-store' }) });
  const path = `/keuangan/payroll/${batchId}/tanda-terima/pratinjau`;
  return <details className="correction-panel" onToggle={event => { setOpen(event.currentTarget.open); select(''); }}><summary>Tanda terima relawan</summary>
    <p>Pratinjau dari daftar final terbaru, termasuk koreksi. Belum menjadi bukti pembayaran.</p>
    {roster.error && <p role="alert">{errorMessage(roster.error)}</p>}
    {roster.isFetching && <p>Memeriksa daftar penerima…</p>}
    {roster.data && !roster.isFetching && !roster.error && <>
    <label className="field"><span>Penerima</span><SearchableSelect value={employeeId} onChange={event => select(event.target.value)}>
      <option value="">Semua relawan</option>
      {roster.data.items.map(item => <option key={item.employeeId} value={item.employeeId}>{item.employeeName} · {item.employeePosition}</option>)}
    </SearchableSelect></label>
    <PreviewButton path={`${path}?fingerprint=${roster.data.fingerprint}${employeeId ? `&employeeId=${employeeId}` : ''}`} label="Unduh PDF untuk dicetak" />
    </>}
  </details>;
}
