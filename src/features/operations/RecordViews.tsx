import { useLocation, useSearchParams } from 'react-router-dom';
import { useSession } from '../../lib/session';
import type { DomainRecord } from '../../lib/contract';
import { formatDate } from '../../shared/format';
import { StatusChip } from '../../shared/StatusChip';
import { useEffect, type ReactNode } from 'react';
import type { ColumnSpec } from './registry';

type View = 'list' | 'grid';
const preferences = new Map<string, View>();
const gridDefaults = new Set(['bahan', 'pemasok', 'menu', 'resep']);
const supported = new Set([...gridDefaults, 'profil-dapur', 'profil-penerima', 'profil-porsi', 'penerima',
  'target-gizi', 'het', 'satuan', 'pegawai', 'jadwal-menu', 'kebutuhan', 'po', 'penerimaan', 'batch',
  'langsung', 'persetujuan', 'persiapan-qc', 'retur', 'buang', 'klaim', 'koreksi-qc', 'suhu', 'tindakan-korektif',
  'sampel', 'pengiriman', 'ompreng', 'sisa-pangan', 'invoice', 'nota-kredit', 'commercial-adjustment', 'pembinaan']);
useSession.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) preferences.clear();
});

export function useRecordView(key: string) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const enabled = supported.has(key);
  const requested = params.get('view');
  const view = requested === 'grid' || requested === 'list' ? requested : preferences.get(key) ?? (gridDefaults.has(key) ? 'grid' : 'list');
  useEffect(() => {
    if (enabled && (requested === 'grid' || requested === 'list')) preferences.set(key, requested);
  }, [enabled, key, requested]);
  function change(next: View) {
    if (next === view) return;
    const updated = new URLSearchParams(params);
    updated.set('view', next);
    setParams(updated, { replace: true, state });
  }
  return { enabled, grid: enabled && view === 'grid', view, change };
}

type CardProps = { actions: ReactNode; onDetail: () => void };

function CardFooter({ actions, onDetail }: CardProps) {
  return <footer><button className="button compact" type="button" onClick={onDetail}>Lihat detail</button>{actions}</footer>;
}

export function RecordCard({ record, columns, cell, label, actions, onDetail }: CardProps & {
  record: DomainRecord; columns: ColumnSpec[]; cell: (column: ColumnSpec) => ReactNode; label: string;
}) {
  const heading = columns.find(column => ['nama', 'bahanNama', 'profilPorsiNama', 'nomor', 'kelompok', 'judul', 'komoditas', 'ringkas', 'titik', 'pasarNama', 'batch'].includes(column.key)) ?? columns[0];
  const status = columns.find(column => column.key === 'status') ?? columns.find(column => column.format === 'status');
  const fields = columns.filter(column => column !== heading && column !== status && column.key !== 'npwp');
  return <article className="record-card" data-record={record.id} aria-label={label}>
    <header><strong>{cell(heading)}</strong>{status && cell(status)}</header>
    <dl>{fields.map(column => <div key={column.key}><dt>{column.label}</dt><dd>{cell(column)}</dd></div>)}</dl>
    <CardFooter actions={actions} onDetail={onDetail} />
  </article>;
}

export function ViewSwitch({ view, change }: { view: View; change: (value: View) => void }) {
  return <div className="view-switch" role="group" aria-label="Tampilan data">
    {(['list', 'grid'] as const).map(value => <button key={value} type="button" aria-label={value === 'list' ? 'Daftar' : 'Grid'} title={value === 'list' ? 'Daftar' : 'Grid'} aria-pressed={view === value} onClick={() => change(value)}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d={value === 'list' ? 'M1 3h2m2 0h10M1 8h2m2 0h10M1 13h2m2 0h10' : 'M1 1h5v5H1zM10 1h5v5h-5zM1 10h5v5H1zM10 10h5v5h-5z'} />
      </svg>
    </button>)}
  </div>;
}

export function OrderCard({ record, receipt, actions, onDetail }: { record: DomainRecord; receipt: boolean; actions: ReactNode; onDetail: () => void }) {
  const progress = Array.isArray(record.receiptProgress) ? record.receiptProgress : [];
  const number = String(record.nomor ?? record.nomorPo ?? 'Nomor belum tersedia');
  const quantity = (value: unknown, unit?: unknown) => value == null ? 'Belum tersedia' : `${value}${unit ? ` ${unit}` : ''}`;
  const materials = progress.slice(0, 3);
  return <article className="record-card" data-record={record.id} aria-label={number}>
    <header><strong>{number}</strong><StatusChip value={receipt ? record.statusQc : record.recordStatus ?? record.status} /></header>
    <div className="record-card-meta"><span>{String(record.pemasokNama ?? 'Pemasok belum tersedia')}</span><time>{formatDate(record.tanggal)}</time></div>
    {receipt ? <dl><div><dt>Jumlah item</dt><dd>{quantity(record.jumlahItem)}</dd></div>{mixedUnits(record) ? <div><dt>Hasil QC</dt><dd>Lihat per bahan</dd></div> : <><div><dt>Lolos QC</dt><dd>{quantity(record.qcPassedQuantity)}</dd></div><div><dt>Ditolak QC</dt><dd>{quantity(record.qcRejectedQuantity)}</dd></div></>}</dl>
      : materials.length ? <div className="card-materials">{materials.map((item, i) => <section key={String(item.bahanId ?? i)}>
        <strong>{String(item.bahanNama ?? 'Bahan')}</strong>
        <dl><div><dt>Dipesan</dt><dd>{quantity(item.orderedQuantity, item.satuan)}</dd></div><div><dt>Lolos QC</dt><dd>{quantity(item.qcPassedQuantity, item.satuan)}</dd></div>
          {Number(item.qcPendingQuantity) > 0 && <div><dt>Menunggu QC</dt><dd>{quantity(item.qcPendingQuantity, item.satuan)}</dd></div>}
          {item.perluDiganti != null && Number(item.perluDiganti) > 0 && <div className="card-warning"><dt>Perlu diganti</dt><dd>{quantity(item.perluDiganti, item.satuan)}</dd></div>}
          {Number(item.qcRejectedQuantity) > 0 && <div><dt>Pernah ditolak</dt><dd>{quantity(item.qcRejectedQuantity, item.satuan)}</dd></div>}
        </dl>
      </section>)}{progress.length > materials.length && <small>+ {progress.length - materials.length} bahan lainnya</small>}</div>
        : mixedUnits(record) ? <p>Progres tersedia per bahan di detail PO.</p> : <dl><div><dt>Fisik / dipesan</dt><dd>{quantity(record.progresPenerimaan)}</dd></div><div><dt>Lolos QC / dipesan</dt><dd>{quantity(record.progresQc)}</dd></div></dl>}
    <CardFooter actions={actions} onDetail={onDetail} />
  </article>;
}

export function mixedUnits(record: DomainRecord) {
  const items = Array.isArray(record.receiptProgress) && record.receiptProgress.length ? record.receiptProgress : record.items;
  if (!Array.isArray(items) || !items.length) return Number(record.jumlahItem) > 1;
  const units = items.map(item => item.satuan ?? item.unit);
  return items.length > 1 && (units.some(unit => !unit) || new Set(units).size > 1);
}
