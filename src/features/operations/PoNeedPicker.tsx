import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { resourceApi, errorMessage } from '../../lib/api';
import type { DomainRecord } from '../../lib/contract';
import { formatDate } from '../../shared/format';
import { ComboBox } from '../../shared/ui/ComboBox';
import { needAmount } from './PoNeedSelection';

type Row = Record<string, string | boolean>;
export function PoNeedPicker({ row, index, change, initial }: { row: Row; index: number; change: (row: Row) => void; initial?: DomainRecord }) {
  const published = Boolean(row.kebutuhanPublikasiId || row.source === 'published');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<DomainRecord | undefined>(initial);
  const endpoint = published ? '/pengadaan/kebutuhan-terpublikasi' : '/pengadaan/kebutuhan';
  const query = useQuery({ queryKey: ['po-needs', endpoint, search], queryFn: ({ signal }) => resourceApi.list(endpoint, new URLSearchParams({ limit: '50', q: search, sort: 'operationalDate:desc' }), signal) });
  const id = String(row.kebutuhanPublikasiId || row.kebutuhanId || '');
  const items = query.data?.items ?? [];
  const need = items.find((item) => item.id === id) ?? (selected?.id === id ? selected : undefined);
  function label(item: DomainRecord) {
    const date = item.tanggalLayanan ?? item.tanggal ?? item.operationalDate;
    const total = published ? `${item.kebutuhanTotalGram} g` : `${item.kebutuhanPo} ${item.satuan}`;
    return `${item.bahanNama} · ${formatDate(date)} · ${total}`;
  }
  function choose(item?: DomainRecord) {
    setSelected(item);
    change({ source: published ? 'published' : 'manual', kebutuhanId: !published ? item?.id ?? '' : '', kebutuhanPublikasiId: published ? item?.id ?? '' : '',
      bahanId: String(item?.bahanId ?? ''), bahanNama: String(item?.bahanNama ?? ''), satuan: String(item?.satuanDisetujui ?? item?.satuan ?? ''), quantity: '', unitPriceRupiah: '' });
  }
  const options = items.map((item) => ({ id: item.id, label: label(item) }));
  if (id && !options.some((item) => item.id === id)) options.unshift({ id, label: need ? label(need) : `${row.bahanNama} · Kebutuhan tersimpan` });
  const display = options.find((option) => option.id === id)?.label;
  const amount = (field: string) => need ? needAmount(need, field) : 'Belum tersedia';
  return <div className="field full lookup-field">
    <label className="field"><span>Sumber kebutuhan</span><select value={published ? 'published' : 'manual'} onChange={(event) => { setSearch(''); setSelected(undefined); change({ source: event.target.value }); }}>
      <option value="manual">Kebutuhan bahan</option><option value="published">Publikasi food cost</option>
    </select></label>
    <ComboBox label="Kebutuhan bahan *" inputId={`items-${index}-kebutuhanId`} isRequired value={id} options={options} inputValue={display ?? search}
      onInputChange={(value) => { if (display === value) return; if (id) choose(); setSearch(value); }}
      onChange={(value) => { if (value !== id) choose(items.find((item) => item.id === value)); setSearch(''); }}
      isLoading={query.isFetching} errorMessage={query.error ? errorMessage(query.error) : undefined} placeholder="Cari nama bahan…" />
    {query.error && <button type="button" onClick={() => void query.refetch()}>Muat ulang kebutuhan</button>}
    {need && <aside className="context-note"><strong>{label(need)}</strong>
      <span>Dipesan: {amount('jumlahDipesan')} · Draf: {amount('jumlahDraf')} · Sisa: {amount('sisaKebutuhan')}</span>
      {need.kelebihanPesanan != null && String(need.kelebihanPesanan) !== '0' && <span>Kelebihan pesanan: {amount('kelebihanPesanan')}</span>}
      {published && <span>1 {row.satuan} = {String(need.gramPerSatuan)} g. Masukkan jumlah dalam {row.satuan}.</span>}
    </aside>}
  </div>;
}
