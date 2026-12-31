import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { resourceApi, errorMessage } from '../../lib/api';
import type { DomainRecord } from '../../lib/contract';
import { ComboBox } from '../../shared/ui/ComboBox';
import { enumLabel } from '../../shared/format';

function recipientLabel(item: DomainRecord) {
  return [item.kelompok, item.lokasi, item.waktuMakan && enumLabel(String(item.waktuMakan))].filter(Boolean).join(' · ');
}

export function RecipientPicker({ endpoint, date, selected, onSelect, error }: {
  endpoint: string; date: string; selected?: DomainRecord; onSelect: (item?: DomainRecord) => void; error?: string;
}) {
  const [search, setSearch] = useState('');
  const query = useQuery({
    queryKey: ['recipient-options', endpoint, date, search], enabled: Boolean(date),
    queryFn: ({ signal }) => resourceApi.list(`${endpoint}/pilihan-penerima`, new URLSearchParams({ tanggal: date, q: search, limit: '50' }), signal),
  });
  const items = query.data?.items ?? [];
  const options = items.map((item) => ({ id: item.id, label: recipientLabel(item), isDisabled: endpoint.endsWith('/pengiriman') && item.terdaftar == null }));
  const portions = Array.isArray(selected?.alokasiPorsi) ? selected.alokasiPorsi as { ukuranPorsi: string; jumlahTerdaftar: number }[] : [];
  return <div className="field full lookup-field">
    <ComboBox label="Kelompok penerima *" inputId="field-kelompok" isRequired isDisabled={!date} isLoading={query.isFetching}
      placeholder={date ? 'Cari kelompok atau lokasi…' : 'Pilih tanggal terlebih dahulu'}
      isInvalid={Boolean(error)} errorId="field-kelompok-error" errorMessage={query.error ? errorMessage(query.error) : undefined}
      emptyMessage={search ? 'Tidak ada kelompok yang cocok.' : 'Tidak ada penerima yang berlaku pada tanggal ini.'}
      value={selected?.id ?? ''} inputValue={selected ? recipientLabel(selected) : search} options={options}
      onInputChange={(text) => { if (selected && text === recipientLabel(selected)) return; onSelect(); setSearch(text); }}
      onChange={(id) => { onSelect(items.find((item) => item.id === id)); setSearch(''); }} />
    {error && <small id="field-kelompok-error" className="field-error">{error}</small>}
    {query.error && <button className="text-button" type="button" onClick={() => void query.refetch()}>Muat ulang pilihan</button>}
    {date && !selected && query.data?.total === 0 && !search && <small className="field-help">Tidak ada penerima yang berlaku pada tanggal ini.</small>}
    {endpoint.endsWith('/pengiriman') && options.some((item) => item.isDisabled) && <small className="field-help">Kelompok tanpa alokasi porsi belum bisa dipilih.</small>}
    {selected && endpoint.endsWith('/pengiriman') && <aside className="context-note" role="status">
      <strong>{String(selected.terdaftar)} penerima terdaftar</strong>
      <span>{portions.map((row) => `${enumLabel(row.ukuranPorsi)}: ${row.jumlahTerdaftar}`).join(' · ')}</span>
    </aside>}
  </div>;
}
