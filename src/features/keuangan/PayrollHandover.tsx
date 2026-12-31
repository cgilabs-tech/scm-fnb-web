import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type PointerEvent } from 'react';
import { apiRequest, errorMessage, makeIdempotencyKey } from '../../lib/api';
import { queryKeys } from '../../lib/query-client';
import { Dialog } from '../../shared/ui/Dialog';
import { PreviewButton } from './ReceiptPreview';

type Row = { employeeId: string; name: string; position: string; period: string; amount: number; documentHash: string;
  slipId?: string; handoverId?: string; consentText: string; status: 'PERLU_SLIP'|'SIAP_DISERAHKAN'|'MENUNGGU_KONFIRMASI'|'DIBAYAR'|'TANPA_PEMBAYARAN' };
const labels = { PERLU_SLIP: 'Terbitkan slip dahulu', SIAP_DISERAHKAN: 'Siap diserahkan', MENUNGGU_KONFIRMASI: 'Menunggu konfirmasi pembayaran', DIBAYAR: 'Dibayar', TANPA_PEMBAYARAN: 'Tanpa pembayaran' };
const money = (value: number) => `Rp${value.toLocaleString('id-ID')}`;
type Action = 'KERTAS'|'LAYAR'|'KONFIRMASI';

function HandoverDialog({ item, action, batchId, close }: { item: Row; action: Action; batchId: string; close: () => void }) {
  const client = useQueryClient();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const [consent, setConsent] = useState(false);
  const [key] = useState(makeIdempotencyKey);
  const path = `/keuangan/payroll/${batchId}/penyerahan`;
  const submit = useMutation({ mutationFn: () => apiRequest(action === 'KONFIRMASI' ? `${path}/konfirmasi` : path, {
    method: 'POST', idempotencyKey: key, body: action === 'KONFIRMASI' ? { handoverId: item.handoverId, documentHash: item.documentHash } : {
      employeeId: item.employeeId, documentHash: item.documentHash, method: action, consent,
      signature: action === 'LAYAR' ? canvas.current?.toDataURL('image/png').split(',')[1] : undefined,
    },
  }), onSuccess: async () => {
    await Promise.all([['handover',batchId], queryKeys.payrollSlips(batchId), queryKeys.payrollSlipReadiness(batchId)].map(queryKey => client.invalidateQueries({ queryKey })));
    close();
  } });
  function draw(event: PointerEvent<HTMLCanvasElement>) {
    const el = event.currentTarget, context = el.getContext('2d');
    if (!context || submit.isPending) return;
    const bounds = el.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * el.width / bounds.width;
    const y = (event.clientY - bounds.top) * el.height / bounds.height;
    if (event.type === 'pointerdown') {
      el.setPointerCapture(event.pointerId); context.beginPath(); context.moveTo(x, y);
    } else if (el.hasPointerCapture(event.pointerId) && event.buttons === 1) {
      context.lineWidth = 4; context.lineCap = 'round'; context.strokeStyle = '#15382e'; context.lineTo(x,y); context.stroke(); setDrawn(true);
    }
  }
  const title = action === 'KONFIRMASI' ? 'Konfirmasi sudah dibayar' : action === 'LAYAR' ? 'Tanda tangan penerima' : 'Catat tanda terima kertas';
  return <Dialog title={title} onClose={close} isDismissDisabled={submit.isPending}>
    <p><strong>{item.name}</strong> · {item.position}</p><p>{item.period} · <strong>{money(item.amount)}</strong></p>
    {action === 'KONFIRMASI' ? <p>Konfirmasikan hanya jika uang sudah diserahkan. Penerima tidak perlu menandatangani ulang.</p> : <>
      {action === 'LAYAR' && <><p>Serahkan layar kepada penerima. Tanda tangan hanya digunakan untuk dokumen ini.</p>
        <canvas ref={canvas} width={640} height={260} aria-label="Area tanda tangan penerima" style={{ width: '100%', touchAction: 'none', background: 'white', border: '1px solid #6b867b' }} onPointerDown={draw} onPointerMove={draw} />
        <button type="button" className="button" disabled={submit.isPending} onClick={() => { canvas.current?.getContext('2d')?.clearRect(0,0,640,260); setDrawn(false); setConsent(false); }}>Hapus tanda tangan</button></>}
      <label><input type="checkbox" checked={consent} disabled={submit.isPending} onChange={event => setConsent(event.target.checked)} /> {action === 'LAYAR' ? item.consentText : 'Penerima sudah menandatangani formulir kertas dan menerima uang serta slip.'}</label>
    </>}
    {submit.error && <p role="alert">{errorMessage(submit.error)}</p>}
    <button type="button" className="button primary" disabled={submit.isPending || (action !== 'KONFIRMASI' && !consent) || (action === 'LAYAR' && !drawn)} onClick={() => submit.mutate()}>{submit.isPending ? 'Menyimpan…' : action === 'KONFIRMASI' ? title : 'Simpan tanda terima'}</button>
  </Dialog>;
}

export function PayrollHandover({ batchId }: { batchId: string }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<{ item: Row; action: Action }>();
  const path = `/keuangan/payroll/${batchId}/penyerahan`;
  const data = useQuery({ queryKey: ['handover',batchId], enabled: open, retry: false,
    queryFn: ({ signal }) => apiRequest<{ items: Row[]; permissions: { record: boolean; confirm: boolean } }>(path, { signal, cache: 'no-store' }) });
  return <details className="correction-panel" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Penyerahan uang &amp; slip</summary>
    {data.error && <p role="alert">{errorMessage(data.error)} <button type="button" className="button" onClick={() => void data.refetch()}>Coba lagi</button></p>}
    {data.isFetching && <p>Memeriksa penyerahan…</p>}
    {data.data?.items.length === 0 && !data.error && <p>Belum ada penerima.</p>}
    {data.data && !data.error && data.data.items.map(item => <section key={item.employeeId} className="context-note">
      <strong>{item.name} · {money(item.amount)}</strong><span role="status">{labels[item.status]}</span>
      {item.status === 'SIAP_DISERAHKAN' && data.data.permissions.record && <div className="table-actions">
        <PreviewButton label="Unduh slip" path={`/keuangan/payroll/${batchId}/slip/${item.slipId}/konten`} />
        <PreviewButton label="Cetak formulir" path={`${path}/formulir/${item.employeeId}/${item.documentHash}`} />
        <button type="button" className="button" onClick={() => setSelected({ item, action:'KERTAS' })}>Sudah ditandatangani di kertas</button>
        <button type="button" className="button" onClick={() => setSelected({ item, action:'LAYAR' })}>Tanda tangan di layar</button>
      </div>}
      {item.status === 'MENUNGGU_KONFIRMASI' && data.data.permissions.confirm && <button type="button" className="button primary" onClick={() => setSelected({ item, action:'KONFIRMASI' })}>Konfirmasi sudah dibayar</button>}
    </section>)}
    {selected && <HandoverDialog key={selected.item.documentHash} batchId={batchId} {...selected} close={() => setSelected(undefined)} />}
  </details>;
}
