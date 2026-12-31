import { useState } from 'react';
import type { DomainRecord } from '../../lib/contract';
import { formatDate } from '../../shared/format';

export function needAmount(item: DomainRecord, field: string) {
  return item[field] == null ? 'Belum tersedia' : `${item[field]} ${item.satuanRingkasan ?? ''}`;
}

export function poDraftRows(selection: DomainRecord[]) {
  return selection.map((item) => ({
    bahanId: item.bahanId, bahanNama: item.bahanNama, satuan: item.satuanDisetujui ?? item.satuan,
    ...(item.satuanDisetujui ? { kebutuhanPublikasiId: item.id } : { kebutuhanId: item.id }),
    quantity: '', unitPriceRupiah: '',
  }));
}

export function PoNeedSelection({ items, published, onDraft, grid }: { items: DomainRecord[]; published: boolean; grid?: boolean; onDraft?: (items: DomainRecord[]) => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const rows = items.filter((item) => selected.includes(item.id));
  const duplicate = new Set(rows.map((item) => item.bahanId)).size !== rows.length;
  const fields = [['Kebutuhan', published ? 'kebutuhanTotalGram' : 'kebutuhanPo'], ['Dipesan', 'jumlahDipesan'], ['Draf', 'jumlahDraf'], ['Sisa', 'sisaKebutuhan']];
  const amount = (item: DomainRecord, field: string) => field !== 'sisaKebutuhan' ? needAmount(item, field) : <><strong>{needAmount(item, field)}</strong>{Number(item.kelebihanPesanan) > 0 && <small>Lebih: {needAmount(item, 'kelebihanPesanan')}</small>}</>;
  const date = (item: DomainRecord) => formatDate(item.tanggalLayanan ?? item.tanggal ?? item.operationalDate);
  const choice = (item: DomainRecord) => <input type="checkbox" aria-label={`Pilih ${item.bahanNama} ${date(item)}`} checked={selected.includes(item.id)} onChange={(event) => setSelected(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))} />;
  return <>
    {onDraft && <div className="po-selection-actions"><span role="status">{rows.length} kebutuhan dipilih</span>
      <button className="button primary" disabled={!rows.length || duplicate} onClick={() => onDraft(rows)}>Buat draf PO</button>
      {duplicate && <p role="alert">Pilih satu kebutuhan per bahan. Buat PO terpisah untuk kebutuhan lain dari bahan yang sama.</p>}
    </div>}
    {grid ? <div className="record-grid">{items.map(item => <article key={item.id} className="record-card need-card" data-record={item.id}>
      <header><strong>{String(item.bahanNama ?? 'Nama belum tersedia')}</strong>{onDraft && <label>{choice(item)}</label>}</header>
      <div className="record-card-meta">Tanggal layanan <time>{date(item)}</time></div>
      <dl>{fields.map(([label, field]) => <div key={field}><dt>{label}</dt><dd>{amount(item, field)}</dd></div>)}</dl>
    </article>)}</div> : <div className="table-wrap"><table className="data-table po-need-table" aria-label="Kebutuhan bahan dan pesanan"><thead><tr>
      {onDraft && <th>Pilih</th>}<th>Tanggal layanan</th><th>Bahan</th>{fields.map(([label]) => <th key={label} data-format="decimal">{label}</th>)}
    </tr></thead><tbody>{items.map(item => <tr key={item.id} data-record={item.id}>
      {onDraft && <td data-label="Pilih">{choice(item)}</td>}
      <td data-label="Tanggal layanan">{date(item)}</td><td data-label="Bahan"><strong>{String(item.bahanNama ?? 'Nama belum tersedia')}</strong></td>
      {fields.map(([label, field]) => <td key={field} data-label={label} data-format="decimal">{amount(item, field)}</td>)}
    </tr>)}</tbody></table></div>}
  </>;
}
