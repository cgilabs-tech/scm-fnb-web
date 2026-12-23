import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { DomainRecord, MenuNutrition, MenuNutritionValue } from '../../lib/contract';
import { errorMessage, resourceApi } from '../../lib/api';
import { screens, type ScreenConfig } from './registry';
import { StatusChip } from '../../shared/StatusChip';
import { enumLabel, formatDate, formatMoney, formatTimestamp, humanize } from '../../shared/format';
import { displayKey, displayValue, isDomainRecord, isTechnicalIdField, visibleEntries } from './reference-display';
import { Drawer } from '../../shared/ui/Drawer';
import { MenuNutritionSheet } from '../../shared/MenuNutritionSheet';

function label(key: string) {
  const known: Record<string, string> = {
    po: 'Pesanan pembelian (PO)', receipt: 'Penerimaan sumber', items: 'Rincian', replacements: 'Penerimaan pengganti', payments: 'Riwayat pembayaran',
    replacementQc: 'Pemeriksaan mutu pengganti', creditNotes: 'Nota kredit', adjustments: 'Penyesuaian nilai tagihan', audit: 'Jejak audit',
    sourceCreditNote: 'Nota kredit sumber', nominalRupiah: 'Nominal', totalRupiahSebelum: 'Nilai PO sebelum',
    totalRupiahSesudah: 'Nilai PO setelah', totalKreditRupiah: 'Total nota kredit', totalDibayarRupiah: 'Total dibayar', kewajibanBersihRupiah: 'Kewajiban bersih',
    sisaKewajibanRupiah: 'Sisa kewajiban', agingHari: 'Umur tagihan (hari)', nomorReferensi: 'Nomor referensi',
    dibuatOlehNama: 'Dibuat oleh', disetujuiOlehNama: 'Disetujui oleh', diajukanOlehNama: 'Diajukan oleh',
    approvedByNama: 'Penyetuju', rejectedByNama: 'Penolak', closedByNama: 'Ditutup oleh', verifiedByNama: 'Diverifikasi oleh',
    diubahOlehNama: 'Diubah oleh', bahanNama: 'Bahan', hidangan: 'Resep dalam menu', ingredients: 'Bahan dan gramasi', bahan: 'Bahan dan gramasi',
    jenis: 'Kelompok bahan', gramBersihKecil: 'Porsi kecil (g)', gramBersihBesar: 'Porsi besar (g)', resepVersi: 'Versi resep',
    pemasokNama: 'Pemasok', penanggungJawabNama: 'Penanggung jawab', resepNama: 'Resep', penggunaNama: 'Pengguna',
    approvedBy: 'Penyetuju', rejectedBy: 'Penolak', closedBy: 'Ditutup oleh', verifiedBy: 'Diverifikasi oleh',
    dibuatOleh: 'Dibuat oleh', disetujuiOleh: 'Disetujui oleh',
    user_name: 'Pengguna', ingredient_name: 'Bahan', supplier_name: 'Pemasok',
    arah: 'Arah perubahan stok', saldoSebelum: 'Saldo sebelum', saldoSesudah: 'Saldo sesudah',
    referensiJenis: 'Jenis sumber', referensiKeterangan: 'Keterangan sumber', sumberTransaksi: 'Sumber transaksi',
    nomorPo: 'Nomor PO', poNomor: 'Nomor PO', batchCode: 'Kode batch', kodeBatch: 'Kode batch',
    statusPoSetelahPenerimaan: 'Status penerimaan PO', statusQc: 'Status pemeriksaan mutu',
    qcPassedQuantity: 'Total lolos pemeriksaan', qcRejectedQuantity: 'Total ditolak pemeriksaan',
    logSuhuReferensi: 'Catatan suhu sumber', receiptReferensi: 'Penerimaan sumber', invoiceReferensi: 'Tagihan sumber',
    claimReferensi: 'Klaim sumber', qcReferensi: 'Pemeriksaan mutu sumber', kebutuhanReferensi: 'Kebutuhan bahan sumber',
  };
  if (known[key]) return known[key];
  if (isTechnicalIdField(key)) return 'Referensi';
  return key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (value) => value.toUpperCase());
}

function Primitive({ field, value }: { field?: string; value: unknown }) {
  if (field && /Rupiah$/.test(field)) return <span>{formatMoney(value)}</span>;
  if (field && /^(tanggal|tenggat)|(?:Date|Tanggal)$/.test(field)) return <span>{formatDate(value)}</span>;
  if (field && /(Pada|waktu)$/.test(field)) return <span>{formatTimestamp(value)}</span>;
  if (field && /status/i.test(field)) return <StatusChip value={String(value)} />;
  if (field && /(?:Keterangan|alasan|deskripsi|catatan)$/i.test(field)) return <span>{String(value)}</span>;
  if (field && /(id|nomor|kode|batch)/i.test(field)) return <span>{String(value)}</span>;
  if (field && /(?:Nama|nama|_name)$/.test(field)) return <span>{String(value)}</span>;
  return <span>{humanize(value)}</span>;
}

function RecipeList({ value, onOpenRecipe }: { value: unknown; onOpenRecipe?: (recipe: DomainRecord) => void }) {
  if (!Array.isArray(value) || !value.length) return <span className="empty-value">Belum ada resep</span>;
  return <div className="table-wrap detail-table-wrap"><table className="data-table compact-detail-table menu-recipe-table"><thead><tr><th>Resep</th><th>Versi</th>{onOpenRecipe && <th className="detail-table-action-heading">Aksi</th>}</tr></thead><tbody>{value.map((recipe, index) => {
    const item = recipe && typeof recipe === 'object' ? recipe as Record<string, unknown> : {};
    const name = item.resepNama || item.nama || 'Nama resep belum tersedia';
    const recipeId = item.resepId || item.id;
    return <tr key={String(recipeId ?? `${String(name)}-${String(item.resepVersi ?? index)}`)}>
      <td data-label="Resep"><strong>{String(name)}</strong></td>
      <td data-label="Versi">{item.resepVersi != null ? String(item.resepVersi) : '—'}</td>
      {onOpenRecipe && <td className="detail-table-action" data-label="Aksi">{recipeId
        ? <button type="button" className="menu-recipe-detail-button" aria-label={`Buka detail resep ${String(name)}`} onClick={() => onOpenRecipe({ id: String(recipeId), nama: String(name), version: Number(item.resepVersi ?? 1) })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.75"/></svg><span className="menu-recipe-tooltip" role="tooltip">Buka detail resep</span></button>
        : <span className="empty-value">Tidak tersedia</span>}</td>}
    </tr>;
  })}</tbody></table></div>;
}

function recordValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function longDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(year, month - 1, day));
}

function ScheduleMenuList({ value }: { value: unknown }) {
  if (!Array.isArray(value) || !value.length) return <span className="empty-value">Belum ada menu terjadwal</span>;
  return <ol className="compact-detail-list schedule-menu-list">{value.map((entry, index) => {
    const item = recordValue(entry);
    const menuName = item.menuNama ?? item.namaMenu ?? 'Nama menu belum tersedia';
    return <li key={String(item.menuId ?? `${String(item.tanggalLayanan ?? '')}-${index}`)}>
      <time dateTime={typeof item.tanggalLayanan === 'string' ? item.tanggalLayanan : undefined}>{longDate(item.tanggalLayanan)}</time>
      <div><strong>{String(menuName)}</strong><small>Menu layanan</small></div>
      {item.menuVersi != null && <span className="detail-version">Versi {String(item.menuVersi)}</span>}
    </li>;
  })}</ol>;
}

function quantity(value: unknown, unit: unknown): string {
  if (value === null || value === undefined || value === '') return 'Jumlah belum tersedia';
  return `${String(value)}${unit ? ` ${String(unit)}` : ''}`;
}

function IngredientTable({ value }: { value: unknown }) {
  if (!Array.isArray(value) || !value.length) return <span className="empty-value">Belum ada bahan</span>;
  const hasPortionProfiles = value.some((entry) => Array.isArray(recordValue(entry).gramasiPorsi));
  return <div className="table-wrap detail-table-wrap"><table className="data-table compact-detail-table ingredient-detail-table"><thead><tr><th>Bahan</th><th>Kelompok</th>{hasPortionProfiles ? <th>Gramasi per porsi</th> : <><th>Porsi kecil</th><th>Porsi besar</th></>}</tr></thead><tbody>{value.map((entry, index) => {
    const item = recordValue(entry);
    const name = item.bahanNama ?? item.ingredientName ?? item.nama ?? 'Nama bahan belum tersedia';
    return <tr key={String(item.bahanId ?? item.id ?? `${String(name)}-${index}`)}>
      <td data-label="Bahan"><strong>{String(name)}</strong></td>
      <td data-label="Kelompok">{item.jenis == null || item.jenis === '' ? '—' : enumLabel(item.jenis)}</td>
      {hasPortionProfiles ? <td data-label="Gramasi per porsi"><PortionGrams value={item.gramasiPorsi} fallback={item} /></td> : <><td data-label="Porsi kecil">{quantity(item.gramBersihKecil, 'g')}</td><td data-label="Porsi besar">{quantity(item.gramBersihBesar, 'g')}</td></>}
    </tr>;
  })}</tbody></table></div>;
}

function PortionGrams({ value, fallback }: { value: unknown; fallback: Record<string, unknown> }) {
  if (!Array.isArray(value) || !value.length) return <span>{quantity(fallback.gramBersihKecil ?? fallback.gramBersihBesar, 'g')}</span>;
  return <ul className="portion-gram-list">{value.map((entry, index) => {
    const portion = recordValue(entry);
    const portionName = portion.namaProfilPorsi ?? portion.kodeProfilPorsi ?? `Porsi ${index + 1}`;
    return <li key={String(portion.profilPorsiId ?? portion.kodeProfilPorsi ?? index)}><span>{enumLabel(portionName)}</span><strong>{quantity(portion.gramBersih, 'g')}</strong></li>;
  })}</ul>;
}

function ReceiptItemList({ value }: { value: unknown }) {
  if (!Array.isArray(value) || !value.length) return <span className="empty-value">Belum ada item penerimaan</span>;
  return <ul className="compact-detail-list receipt-item-list">{value.map((entry, index) => {
    const item = recordValue(entry);
    const name = item.bahanNama ?? item.namaItem ?? item.itemNama ?? 'Nama bahan belum tersedia';
    const passed = item.qcPassedQuantity;
    const rejected = item.qcRejectedQuantity;
    return <li key={String(item.itemId ?? item.bahanId ?? index)}>
      <div className="receipt-item-main">
        <strong>{String(name)}</strong>
        <small>{item.batchCode ? `Batch ${String(item.batchCode)}` : 'Batch belum tersedia'}{item.expiryDate ? ` · Kedaluwarsa ${formatDate(item.expiryDate)}` : ''}</small>
      </div>
      <div className="receipt-item-quantity"><strong>{quantity(item.quantity, item.unit)}</strong><StatusChip value={String(item.condition ?? 'BELUM_DINILAI')} /></div>
      <div className="receipt-item-qc"><span>Lolos pemeriksaan <strong>{passed == null || passed === '' ? '—' : String(passed)}</strong></span><span>Ditolak <strong>{rejected == null || rejected === '' ? '—' : String(rejected)}</strong></span></div>
    </li>;
  })}</ul>;
}

function flatRecordEntries(value: unknown): Array<[string, unknown]> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entries = visibleEntries(value as Record<string, unknown>);
  return entries.every(([, child]) => child == null || typeof child !== 'object') ? entries : undefined;
}

function FlatRecordTable({ value, screenKey }: { value: unknown[]; screenKey?: string }) {
  const rows = value.map((item) => flatRecordEntries(item));
  if (rows.some((row) => row === undefined)) return null;
  const columns = [...new Set(rows.flatMap((row) => (row ?? []).map(([key]) => key)))];
  if (!columns.length) return null;
  return <div className="table-wrap detail-table-wrap"><table className="data-table compact-detail-table flat-detail-table"><thead><tr>{columns.map((column) => <th key={column}>{label(column)}</th>)}</tr></thead><tbody>{rows.map((row, index) => {
    const values = new Map(row);
    return <tr key={index}>{columns.map((column) => <td data-label={label(column)} key={column}><Value field={column} value={values.get(column)} screenKey={screenKey} /></td>)}</tr>;
  })}</tbody></table></div>;
}

function Value({ value, field, screenKey, onOpenRecipe }: { value: unknown; field?: string; screenKey?: string; onOpenRecipe?: (recipe: DomainRecord) => void }) {
  if (value == null || value === '') return <span className="empty-value">Belum ada data</span>;
  if (field === 'hidangan') return <RecipeList value={value} onOpenRecipe={onOpenRecipe} />;
  if (['menu', 'resep'].includes(screenKey ?? '') && (field === 'ingredients' || field === 'bahan')) return <IngredientTable value={value} />;
  if (screenKey === 'jadwal-menu' && field === 'items') return <ScheduleMenuList value={value} />;
  if (screenKey === 'penerimaan' && field === 'items') return <ReceiptItemList value={value} />;
  if (Array.isArray(value)) {
    if (!value.length) return <span className="empty-value">Belum ada data</span>;
    const table = <FlatRecordTable value={value} screenKey={screenKey} />;
    if (value.every((item) => flatRecordEntries(item) !== undefined)) return table;
    return <div className="detail-array">{value.map((item, index) => <div className="detail-array-item" key={String(isDomainRecord(item) ? item.id : index)}>{typeof item === 'object' && item ? visibleEntries(item as Record<string, unknown>).map(([key, child]) => <div key={key}><small>{label(key)}</small><Value field={key} value={child} screenKey={screenKey} /></div>) : <Value value={item} screenKey={screenKey} />}</div>)}</div>;
  }
  if (typeof value === 'object') return <div className="detail-array-item">{visibleEntries(value as Record<string, unknown>).map(([key, child]) => <div key={key}><small>{label(key)}</small><Value field={key} value={child} screenKey={screenKey} /></div>)}</div>;
  return <Primitive field={field} value={value} />;
}

function detailLabel(screenKey: string, field: string): string {
  if (screenKey === 'jadwal-menu' && field === 'items') return 'Menu per tanggal layanan';
  if (screenKey === 'penerimaan' && field === 'items') return 'Item yang diterima';
  return label(field);
}

function Fields({ item, fields, screenKey, onOpenRecipe }: { item: DomainRecord; fields: string[]; screenKey: string; onOpenRecipe?: (recipe: DomainRecord) => void }) {
  return <div className="detail-grid">{fields.map((field) => {
    const replacement = displayKey(field);
    const value = displayValue(item, field);
    if (value === undefined && (isTechnicalIdField(field) || ['referensi', 'reference', 'referensiId'].includes(field))) return null;
    const shownField = replacement && value !== item[field] ? replacement : field;
    const list = Array.isArray(value);
    return <section className={list ? 'detail-list-section' : undefined} key={field}><small>{detailLabel(screenKey, shownField)}</small><Value field={shownField} value={value} screenKey={screenKey} onOpenRecipe={onOpenRecipe} /></section>;
  })}</div>;
}

function summaryEntries(item: DomainRecord, screenKey: string): Array<[string, unknown]> {
  const entries = visibleEntries(item).filter(([key]) => key !== 'status' && key !== 'version');
  if (screenKey !== 'penerimaan') return entries;
  const order = ['tanggal', 'nomorPo', 'pemasokNama', 'statusPoSetelahPenerimaan', 'statusQc', 'qcPassedQuantity', 'qcRejectedQuantity', 'items'];
  const byKey = new Map(entries);
  return order.flatMap((key): Array<[string, unknown]> => byKey.has(key) ? [[key, byKey.get(key)]] : []);
}

const additionalNutrients = [
  ['airG', 'Air'],
  ['abuG', 'Abu'],
  ['kalsiumMg', 'Kalsium'],
  ['fosforMg', 'Fosfor'],
  ['besiMg', 'Besi'],
  ['natriumMg', 'Natrium'],
  ['kaliumMg', 'Kalium'],
  ['tembagaMg', 'Tembaga'],
  ['sengMg', 'Seng'],
  ['retinolMcg', 'Retinol'],
  ['betaKarotenMcg', 'Beta karoten'],
  ['karotenTotalMcg', 'Karoten total'],
  ['thiaminMg', 'Tiamin'],
  ['riboflavinMg', 'Riboflavin'],
  ['niasinMg', 'Niasin'],
  ['vitaminCMg', 'Vitamin C'],
] as const;

function nutritionValue(value: MenuNutritionValue | undefined): string {
  if (!value?.complete || value.value == null) return '-';
  const [whole, fraction = ''] = value.value.split('.');
  const sign = whole.startsWith('-') ? '-' : '';
  const digits = sign ? whole.slice(1) : whole;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const usefulFraction = fraction.replace(/0+$/, '');
  return `${sign}${grouped}${usefulFraction ? `,${usefulFraction}` : ''} ${value.unit.toLowerCase()}`;
}

function AdditionalNutritionTable({ nutrition }: { nutrition: MenuNutrition }) {
  return <div className="table-wrap detail-table-wrap"><table className="data-table compact-detail-table menu-nutrition-table" aria-label="Nilai gizi lengkap per porsi"><thead><tr><th>Komponen gizi</th>{nutrition.profilPorsi.map((profile) => <th key={profile.profilPorsiId ?? profile.kode}>{profile.nama}</th>)}</tr></thead><tbody>{additionalNutrients.map(([key, nutrientLabel]) => <tr key={key}><th scope="row">{nutrientLabel}</th>{nutrition.profilPorsi.map((profile) => { const value = profile.kandunganGizi[key]; return <td className={!value?.complete ? 'incomplete' : undefined} data-label={profile.nama} key={profile.profilPorsiId ?? profile.kode}>{nutritionValue(value)}</td>; })}</tr>)}</tbody></table></div>;
}

function MenuNutritionSection({ nutrition, loading, error, menuName }: { nutrition?: MenuNutrition; loading: boolean; error: unknown; menuName: string }) {
  const [showAll, setShowAll] = useState(false);
  const adjustments = nutrition?.penyesuaianGizi ?? nutrition?.profilPorsi.flatMap((profile) => profile.penyesuaianGizi ?? []) ?? [];
  return <section className="menu-nutrition-section" aria-labelledby="menu-nutrition-title">
    <div className="menu-nutrition-heading"><div><h3 id="menu-nutrition-title">Nilai gizi per bahan dan porsi</h3><p>Snapshot kandungan gizi melekat pada versi Menu dan tidak dihitung ulang ketika Menu dipakai pada tanggal lain.</p></div></div>
    {loading ? <p className="refreshing"><span className="spinner small" /> Menghitung nilai gizi</p>
      : error ? <div className="inline-alert">Nilai gizi belum dapat ditampilkan. {errorMessage(error)}</div>
        : !nutrition?.profilPorsi.length || !nutrition.rincianBahan?.length ? <p className="empty-value">Rincian bahan, profil porsi, atau gramasi resep belum tersedia.</p>
          : <><aside className="nutrition-snapshot-lineage"><strong>Snapshot versi Menu {nutrition.menuVersi}</strong><span>{adjustments.length ? `${adjustments.length} nilai bahan memakai Penyesuaian menu; total dihitung ulang otomatis.` : 'Total berasal dari nilai dasar resep dan master bahan saat Menu disetujui.'}</span></aside><MenuNutritionSheet title={menuName} profiles={nutrition.profilPorsi} ingredients={nutrition.rincianBahan} label="Nilai gizi Menu per bahan dan porsi" />{adjustments.length > 0 && <div className="menu-nutrition-adjustments"><h4>Lineage penyesuaian menu</h4><ul>{adjustments.map((adjustment, index) => <li key={`${adjustment.urutan}-${adjustment.bahanId}-${adjustment.profilPorsiId}-${adjustment.komponen}-${index}`}><strong>{nutrition.rincianBahan?.find((ingredient) => ingredient.urutan === adjustment.urutan && ingredient.bahanId === adjustment.bahanId)?.bahanNama ?? 'Bahan'} · {adjustment.namaProfilPorsi ?? adjustment.kodeProfilPorsi ?? 'Profil porsi'} · {humanize(adjustment.komponen)}</strong><span>{adjustment.nilai} {adjustment.unit.toLowerCase()} · {adjustment.sumber}</span><small>{adjustment.alasan}</small></li>)}</ul></div>}<button type="button" className="menu-nutrition-toggle" aria-expanded={showAll} onClick={() => setShowAll((shown) => !shown)}>{showAll ? 'Sembunyikan nilai gizi lengkap' : 'Lihat nilai gizi selengkapnya'}</button>{showAll && <div className="menu-additional-nutrition"><h4>Nilai gizi lainnya</h4><AdditionalNutritionTable nutrition={nutrition} /></div>}</>}
    <p className="menu-nutrition-note">Angka menunjukkan kandungan dalam satu porsi. Tanda “-” berarti data belum diisi. Food cost tidak berubah karena penyesuaian gizi.</p>
  </section>;
}

export function RecordDetail({ screen, record, onClose }: { screen: ScreenConfig; record: DomainRecord; onClose: () => void }) {
  const detail = useQuery({ queryKey: ['detail', screen.key, record.id], queryFn: ({ signal }) => resourceApi.detail(screen.endpoint, record.id, signal), enabled: screen.fetchDetail === true, placeholderData: record });
  const supportsHistory = ['bahan', 'gizi', 'penerima', 'het', 'sp-kelompok', 'menu', 'jadwal-menu', 'resep', 'po'].includes(screen.key);
  const history = useQuery({ queryKey: ['history', screen.key, record.id], queryFn: ({ signal }) => resourceApi.history(screen.endpoint, record.id, signal), enabled: supportsHistory });
  const menuNutrition = useQuery({ queryKey: ['menu-nutrition', record.id, record.version], queryFn: ({ signal }) => resourceApi.menuNutrition(record.id, signal), enabled: screen.key === 'menu' });
  const poProgress = useQuery({ queryKey: ['po-progress', record.id], queryFn: ({ signal }) => resourceApi.poReceiptProgress(record.id, signal), enabled: screen.key === 'po' });
  const supportsTimeline = ['po', 'penerimaan'].includes(screen.key);
  const timeline = useQuery({ queryKey: ['timeline', screen.key, record.id], queryFn: ({ signal }) => resourceApi.timeline(screen.endpoint, record.id, signal), enabled: supportsTimeline });
  const [tab, setTab] = useState('ringkasan');
  const [relatedRecipe, setRelatedRecipe] = useState<DomainRecord | null>(null);
  const item = detail.data ?? record;
  const configuredTabs = screen.detail?.tabs;
  const configuredFields = screen.detail?.fields;
  const shownConfiguredFields = configuredFields && screen.key === 'menu' && Array.isArray(item.ingredients) && !configuredFields.includes('ingredients')
    ? [...configuredFields, 'ingredients']
    : configuredFields;
  const tabs = configuredTabs ?? (supportsTimeline ? [{ key: 'ringkasan', label: 'Ringkasan', fields: [] }, ...Object.keys(timeline.data ?? {}).map((key) => ({ key, label: label(key), fields: [] }))] : []);
  const activeTab = configuredTabs?.find((candidate) => candidate.key === tab);
  const titleKey = screen.detail?.titleKey;
  const title = titleKey ? item[titleKey] : item.nama ?? item.nomor ?? item.judul;
  const recipeScreen = screens.find((candidate) => candidate.key === 'resep');

  return <Drawer title={String(title ?? screen.title)} eyebrow={screen.group} meta={<div className="detail-meta"><StatusChip value={String(item.status ?? item.recordStatus ?? 'TERCATAT')} />{item.version != null && <span>Versi {item.version}</span>}</div>} onClose={onClose}>
      {tabs.length > 1 && <nav className="detail-tabs" role="tablist" aria-label={`Detail ${screen.title}`}>{tabs.map((candidate) => <button role="tab" aria-selected={tab === candidate.key} className={tab === candidate.key ? 'active' : ''} key={candidate.key} onClick={() => setTab(candidate.key)}>{candidate.label}</button>)}</nav>}
      {detail.isFetching && <p className="refreshing"><span className="spinner small" /> Memperbarui detail</p>}
      {detail.error ? <div className="inline-alert">{errorMessage(detail.error)}</div> : configuredTabs ? <section className="detail-tab-content" role="tabpanel"><Fields item={item} fields={activeTab?.fields ?? configuredTabs[0].fields} screenKey={screen.key} /></section> : shownConfiguredFields ? <Fields item={item} fields={shownConfiguredFields} screenKey={screen.key} onOpenRecipe={setRelatedRecipe} /> : tab === 'ringkasan' ? <div className="detail-grid">{summaryEntries(item, screen.key).map(([key, value]) => <section className={Array.isArray(value) ? 'detail-list-section' : undefined} key={key}><small>{detailLabel(screen.key, key)}</small><Value field={key} value={value} screenKey={screen.key} /></section>)}</div> : <section className="detail-tab-content" role="tabpanel"><h3>{label(tab)}</h3>{timeline.isLoading ? <p>Memuat timeline...</p> : timeline.error ? <p className="field-error">{errorMessage(timeline.error)}</p> : <Value value={timeline.data?.[tab] ?? []} screenKey={screen.key} />}</section>}
      {screen.key === 'menu' && <MenuNutritionSection nutrition={menuNutrition.data} loading={menuNutrition.isLoading} error={menuNutrition.error} menuName={String(title ?? 'Menu')} />}
      {screen.key === 'po' && tab === 'ringkasan' && <section className="po-progress"><h3>Progres penerimaan per item</h3>{poProgress.isLoading ? <p>Memuat progres...</p> : poProgress.error ? <p className="field-error">{errorMessage(poProgress.error)}</p> : <div className="progress-list">{(poProgress.data?.items ?? []).map((progress) => <article key={String(progress.bahanId)}><header><strong>{String(progress.bahanNama ?? 'Nama bahan belum tersedia')}</strong><StatusChip value={String(progress.overReceived ? 'MELEBIHI' : progress.complete ? 'LENGKAP' : 'SEBAGIAN')} /></header><p>{String(progress.receivedQuantity)} / {String(progress.orderedQuantity)} · sisa {String(progress.remainingQuantity)} · {String(progress.persentase)}%</p><div className="bar"><i style={{ width: `${Math.min(Number(progress.persentase), 100)}%` }} /></div><details><summary>{Array.isArray(progress.penerimaan) ? progress.penerimaan.length : 0} penerimaan, {Array.isArray(progress.koreksi) ? progress.koreksi.length : 0} koreksi</summary><Value value={{ penerimaan: progress.penerimaan, koreksi: progress.koreksi }} /></details></article>)}</div>}</section>}
      {supportsHistory && <section className="history-section"><h3>Riwayat versi</h3>{history.isLoading ? <p>Memuat riwayat...</p> : history.error ? <p className="field-error">{errorMessage(history.error)}</p> : <ol>{history.data?.map((version) => <li key={version.id}><span>Versi {version.version}</span><StatusChip value={String(version.status ?? version.recordStatus)} /><time>{version.diperbaruiPada ? formatTimestamp(version.diperbaruiPada) : '-'}</time></li>)}</ol>}</section>}
      {relatedRecipe && recipeScreen && <RecordDetail screen={recipeScreen} record={relatedRecipe} onClose={() => setRelatedRecipe(null)} />}
  </Drawer>;
}
