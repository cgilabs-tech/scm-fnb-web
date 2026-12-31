import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { Dialog } from '../../shared/ui/Dialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { errorMessage, rbacApi } from '../../lib/api';
import type { ManagedNavigationItem, PermissionCode, PermissionSet, RbacResource, Role, RoleNavigationConfiguration, RolePermissions } from '../../lib/contract';
import { can, roleLabel } from '../../lib/permissions';
import { queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { ErrorState, LoadingState } from '../../shared/AsyncState';
import { StatusChip } from '../../shared/StatusChip';

const builtInRoles: Role[] = ['KS', 'PG', 'PK', 'GD', 'TM', 'AL', 'PY'];
const superadmin = 'SUPERADM';
const permissionCodes: PermissionCode[] = ['V', 'I', 'K', 'A', 'U'];
const permissionLabels: Record<PermissionCode, string> = { V: 'Lihat', I: 'Input', K: 'Verifikasi', A: 'Setujui', U: 'Ubah' };
const resourceLabels: Record<RbacResource, string> = {
  master: 'Master data', resep: 'Resep', menu: 'Menu & gizi', pembelian: 'Pembelian & PO', langsung: 'Pengadaan langsung',
  penerimaan: 'Penerimaan barang', gudang: 'Stok & gudang', stokOpname: 'Stok opname', produksi: 'Produksi & suhu', persiapanQc: 'QC persiapan', sampel: 'Sampel makanan',
  distribusi: 'Distribusi & ompreng', sisaPangan: 'Sisa pangan', keuangan: 'Keuangan & Banper', rab: 'RAB & realisasi',
  dashboard: 'Dashboard', pembinaan: 'Temuan pembinaan', setting: 'Pengaturan dapur', pengguna: 'Pengguna & akses',
  audit: 'Riwayat audit', pegawai: 'Data pegawai', kategoriPengeluaran: 'Kategori pengeluaran', kategoriPengeluaranKeputusan: 'Keputusan kategori pengeluaran',
  aturanPembulatan: 'Aturan pembulatan keuangan', aturanPembulatanKeputusan: 'Keputusan aturan pembulatan', aturanKalkulasiFinance: 'Aturan perhitungan Pajak/BPJS',
  identitasTerlindungi: 'Identitas terlindungi', identitasReveal: 'Buka identitas sementara', dokumenIdentitas: 'Dokumen beridentitas', identitasRetensi: 'Masa simpan identitas', identitasKunci: 'Pengamanan identitas',
  periodeFinance: 'Periode keuangan', komponenDanaFinance: 'Komponen dana (peruntukan dana)', sumberKasFinance: 'Sumber kas (tempat penyimpanan dana)', saldoAwalFinance: 'Saldo awal',
  transaksiFinance: 'Transaksi keuangan', paymentFinance: 'Pembayaran kewajiban', topUpFinance: 'Penerimaan dana', transferFinance: 'Pemindahan dana',
  jenisBuktiFinance: 'Jenis dokumen bukti', lampiranFinance: 'Lampiran keuangan', rekonsiliasiFinance: 'Pencocokan saldo', hariOperasional: 'Hari operasional',
  administrasiWorkflowFinance: 'Administrasi alur keuangan',
  payroll: 'Penggajian',
  profilKeuanganPayroll: 'Profil rekening penggajian', profilKeuanganReveal: 'Buka rekening sementara',
  profilKeuanganRetensi: 'Masa simpan rekening', profilKeuanganKunci: 'Pengamanan rekening',
  mappingHet: 'Pemetaan Bahan–HET', foodCost: 'Usulan biaya menu Ahli Gizi', foodCostReview: 'Pemeriksaan biaya menu', absensi: 'Absensi harian',
};

interface ResourceGroup {
  label: string;
  description: string;
  resources: RbacResource[];
}

const resourceGroups: ResourceGroup[] = [
  { label: 'Dashboard', description: 'Ringkasan dan pemantauan utama', resources: ['dashboard'] },
  { label: 'Master data', description: 'Referensi dasar, pegawai, dan identitas terlindungi', resources: ['master', 'pegawai', 'identitasTerlindungi', 'identitasReveal', 'dokumenIdentitas', 'identitasRetensi', 'identitasKunci'] },
  { label: 'Akses', description: 'Pengguna, peran, dan matriks hak akses', resources: ['pengguna'] },
  { label: 'Perencanaan', description: 'Resep, menu, dan usulan biaya menu', resources: ['resep', 'menu', 'foodCost'] },
  { label: 'Pengadaan', description: 'Pesanan pembelian dan pengadaan langsung', resources: ['pembelian', 'langsung'] },
  { label: 'Gudang', description: 'Penerimaan, persediaan, dan pemeriksaan gudang', resources: ['penerimaan', 'gudang', 'stokOpname', 'persiapanQc'] },
  { label: 'Produksi', description: 'Proses produksi, suhu, dan sampel makanan', resources: ['produksi', 'sampel'] },
  { label: 'Distribusi', description: 'Pengiriman, ompreng, dan sisa pangan', resources: ['distribusi', 'sisaPangan'] },
  { label: 'Keuangan', description: 'Transaksi, RAB, biaya menu, absensi, dan penggajian', resources: ['keuangan', 'rab', 'kategoriPengeluaran', 'kategoriPengeluaranKeputusan', 'aturanPembulatan', 'aturanPembulatanKeputusan', 'aturanKalkulasiFinance', 'periodeFinance', 'komponenDanaFinance', 'sumberKasFinance', 'saldoAwalFinance', 'transaksiFinance', 'paymentFinance', 'topUpFinance', 'transferFinance', 'jenisBuktiFinance', 'lampiranFinance', 'rekonsiliasiFinance', 'hariOperasional', 'administrasiWorkflowFinance', 'payroll', 'profilKeuanganPayroll', 'profilKeuanganReveal', 'profilKeuanganRetensi', 'profilKeuanganKunci', 'mappingHet', 'foodCostReview', 'absensi'] },
  { label: 'Pemantauan', description: 'Temuan dan tindak lanjut pembinaan', resources: ['pembinaan'] },
  { label: 'Pengaturan', description: 'Kebijakan dapur dan riwayat audit', resources: ['setting', 'audit'] },
];

function samePermissions(left: PermissionSet = [], right: PermissionSet = []): boolean {
  return permissionCodes.every((permission) => left.includes(permission) === right.includes(permission));
}

function assignedNavigationKeys(items: ManagedNavigationItem[]): string[] {
  return items.flatMap((item) => [...(item.routeKey && item.assigned ? [item.key] : []), ...assignedNavigationKeys(item.children)]);
}

function navigationLeaves(items: ManagedNavigationItem[]): ManagedNavigationItem[] {
  return items.flatMap((item) => [...(item.routeKey ? [item] : []), ...navigationLeaves(item.children)]);
}

function sameKeys(left: string[], right: string[]): boolean {
  const keys = new Set(right);
  return left.length === right.length && left.every((key) => keys.has(key));
}

type AccessDraft = { keys: string[]; permissions: RolePermissions };

function NavigationGroups({ items, draft, setDraft, editable, personal, originalPermissions }: {
  personal: boolean;
  originalPermissions: RolePermissions;
  items: ManagedNavigationItem[];
  draft: AccessDraft;
  setDraft: (draft: AccessDraft) => void;
  editable: boolean;
}) {
  const [choice, setChoice] = useState<ManagedNavigationItem | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const openedGroup = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const button = openedGroup.current;
    openedGroup.current = null;
    if (!button || !selected) return;
    const panel = button.nextElementSibling as HTMLElement;
    const inline = getComputedStyle(panel).position !== 'sticky';
    const anchor = inline ? button : panel;
    const top = parseFloat(getComputedStyle(anchor).scrollMarginTop) || 0;
    const bounds = panel.getBoundingClientRect();
    if (bounds.top < top || bounds.bottom > window.innerHeight) {
      anchor.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [selected]);
  const term = search.trim().toLocaleLowerCase('id');
  const menuGroups = items.map((item) => ({ key: item.key, label: item.label, leaves: navigationLeaves([item]), areas: [] as RbacResource[] }));
  const all = menuGroups.flatMap((group) => group.leaves);
  const mapped = new Set(all.filter((item) => item.active !== false).flatMap((item) => item.requiredResources ?? []));
  for (const group of resourceGroups) {
    const areas = group.resources.filter((resource) => !mapped.has(resource));
    if (!areas.length) continue;
    const matched = menuGroups.find((menu) => menu.label === group.label);
    if (matched) matched.areas = areas;
    else menuGroups.push({ key: `areas-${group.label}`, label: group.label, leaves: [], areas });
  }
  const groups = menuGroups.filter((group) => group.leaves.length || group.areas.length);
  const active = selected ?? groups[0]?.key;
  const keys = new Set(draft.keys);
  const count = (leaves: ManagedNavigationItem[]) => leaves.filter((item) => keys.has(item.key)).length;
  const matches = (label: string) => label.toLocaleLowerCase('id').includes(term);
  const results = groups.map((group) => ({ ...group,
    leaves: group.leaves.filter((item) => matches(group.label) || matches(item.label) || item.requiredResources?.some((resource) => matches(resourceLabels[resource]))),
    areas: group.areas.filter((resource) => matches(group.label) || matches(resourceLabels[resource])),
  })).filter((group) => group.leaves.length || group.areas.length);

  function enable(leaves: ManagedNavigationItem[], selectedArea?: RbacResource) {
    const permissions = { ...draft.permissions };
    const next = new Set(keys);
    for (const item of leaves) {
      const areas = item.requiredResources ?? [];
      if (areas.length && !areas.some((area) => permissions[area]?.includes('V'))) {
        const area = areas.length === 1 ? areas[0] : selectedArea;
        if (!area) { setChoice(item); return; }
        permissions[area] = ['V', ...(permissions[area] ?? [])];
      }
      next.add(item.key);
    }
    setChoice(null);
    setDraft({ keys: [...next], permissions });
  }

  function permissionRow(resource: RbacResource, menu?: ManagedNavigationItem) {
    const actions = draft.permissions[resource] ?? [];
    const related = all.filter((item) => item.requiredResources?.includes(resource));
    const areaToggle = menu && (menu.requiredResources?.length ?? 0) > 1;
    const areaEnabled = Boolean(menu && keys.has(menu.key) && actions.includes('V'));
    const needsView = related.some((item) => item !== (areaToggle ? menu : undefined) && keys.has(item.key) && !item.requiredResources?.some((other) => other !== resource && draft.permissions[other]?.includes('V')));
    function toggleArea(checked: boolean) {
      if (!menu) return;
      const permissions = { ...draft.permissions, [resource]: permissionCodes.filter((code) => code === 'V' ? checked : actions.includes(code)) };
      const hasView = menu.requiredResources?.some((area) => permissions[area]?.includes('V'));
      const next = new Set(keys);
      if (checked) next.add(menu.key);
      else if (!hasView) next.delete(menu.key);
      setDraft({ keys: [...next], permissions });
    }
    return <div className="access-area" key={resource}>
      <div>{areaToggle ? <label className="access-area-toggle">
        <input type="checkbox" aria-label={`Aktifkan area ${resourceLabels[resource]}`} checked={areaEnabled}
          disabled={!editable || (areaEnabled && needsView)} onChange={(event) => toggleArea(event.target.checked)} />
        <strong>{resourceLabels[resource]}</strong>
      </label> : <strong>{resourceLabels[resource]}</strong>}
        {related.length > 1 && <small>Izin bersama untuk {related.length} menu</small>}
        {needsView && <small>Lihat diperlukan oleh menu terpilih.</small>}
      </div>
      <div className="permission-checks">{permissionCodes.map((code) => <label key={code} title={permissionLabels[code]}>
        <input type="checkbox" aria-label={`${permissionLabels[code]} ${resourceLabels[resource]}${menu ? ` untuk ${menu.label}` : ''}`}
          checked={actions.includes(code)} disabled={!editable || (personal && ((code === 'A' && !originalPermissions[resource]?.includes('A')) || (resource === 'pengguna' && (code === 'V' || code === 'U')))) || (code === 'V' && (needsView || (areaToggle && areaEnabled)))} onChange={(event) => {
            const checked = event.target.checked;
            const permissions = permissionCodes.filter((action) => action === code ? checked : actions.includes(action));
            setDraft({ ...draft, permissions: { ...draft.permissions, [resource]: permissions } });
          }} />
        <span>{permissionLabels[code]}</span>
      </label>)}</div>
    </div>;
  }

  function rows(group: typeof groups[number]) {
    const shown = new Set<RbacResource>();
    return <>{group.leaves.map((item) => {
      const assigned = keys.has(item.key);
      const resources = item.requiredResources ?? [];
      return <div className="navigation-menu-row" key={item.key}>
        <label className="access-menu-toggle">
          <input type="checkbox" aria-label={item.label} checked={assigned} disabled={!editable || (personal && item.key === 'access.matrix') || (item.active === false && !assigned)}
            onChange={(event) => event.target.checked ? enable([item]) : setDraft({ ...draft, keys: draft.keys.filter((key) => key !== item.key) })} />
          <span>{item.label}</span>{item.active === false && <small>Menu nonaktif di katalog</small>}
        </label>
        {item.active !== false && resources.length > 1 && <small>Centang area untuk mengaktifkan menu dan izin Lihat. Menghapus centang area mencabut Lihat saja. Jika tidak ada area tersisa, menu ikut nonaktif.</small>}
        {item.active !== false && resources.map((resource) => {
          if (shown.has(resource)) return <small key={resource}>Mengikuti izin {resourceLabels[resource]} di atas.</small>;
          shown.add(resource);
          return permissionRow(resource, item);
        })}
        {!resources.length && <small>Menu ini tidak memerlukan izin area.</small>}
      </div>;
    })}{group.areas.length > 0 && <details className="access-extra" open={Boolean(term) || !group.leaves.length}>
      <summary>Izin tambahan ({group.areas.length})</summary>
      {group.areas.map((resource) => permissionRow(resource))}
    </details>}</>;
  }

  return <>
    {choice && <Dialog title={`Pilih izin Lihat untuk ${choice.label}`} onClose={() => setChoice(null)}>
      <p>Pilih satu area untuk mengaktifkan menu. Izin lainnya tetap sama.</p>
      {choice.requiredResources?.map((resource) => <button type="button" className="button" key={resource} onClick={() => enable([choice], resource)}>{resourceLabels[resource]}</button>)}
    </Dialog>}
    <div className="navigation-tools">
      <label className="field"><span>Cari menu atau izin</span><input type="search" placeholder="Nama menu, kelompok, atau area" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <strong aria-live="polite">{count(all)} dari {all.length} menu dipilih</strong>
    </div>
    {term ? <div className="navigation-results">
      {!results.length && <p role="status">Menu atau izin tidak ditemukan. Coba kata lain.</p>}
      {results.map((group) => <section key={group.key} className="navigation-detail"><h3>{group.label}</h3>{rows(group)}</section>)}
    </div> : <div className="navigation-groups" style={{ gridTemplateRows: `repeat(${Math.max(groups.length, 1)}, minmax(42px, auto))` }}>
      {groups.map((group) => {
        const open = group.key === active;
        const eligible = group.leaves.filter((item) => item.active !== false && ((item.requiredResources?.length ?? 0) <= 1 || item.requiredResources?.some((area) => draft.permissions[area]?.includes('V'))));
        const selectedCount = count(group.leaves);
        const removable = group.leaves.filter((item) => !personal || item.key !== 'access.matrix');
        const complete = count(eligible) === eligible.length;
        return <div key={group.key} className="navigation-group">
          <button type="button" className="navigation-group-button" aria-expanded={open} aria-controls={`menus-${group.key}`}
            onClick={(event) => { openedGroup.current = event.currentTarget; setSelected(open ? '' : group.key); }}>
            <span>{group.label}</span><small>{group.leaves.length ? `${selectedCount}/${group.leaves.length}` : `${group.areas.length} area`}</small>
          </button>
          <section className="navigation-detail" id={`menus-${group.key}`} hidden={!open} aria-label={group.label}>
            <div className="navigation-detail-heading"><h3>{group.label}</h3>
              {editable && removable.length > 0 && <button type="button" className="text-button" disabled={!eligible.length && !selectedCount} onClick={() => {
                const groupKeys = new Set(removable.map((item) => item.key));
                if (complete) setDraft({ ...draft, keys: draft.keys.filter((key) => !groupKeys.has(key)) });
                else enable(eligible);
              }}>{complete || !eligible.length ? 'Kosongkan pilihan' : 'Pilih semua menu yang tersedia'}</button>}
            </div>
            {open && rows(group)}
          </section>
        </div>;
      })}
      {!groups.length && <p>Belum ada menu untuk diatur.</p>}
    </div>}
  </>;
}

function NavigationRoleEditor({ roles, roleNames, ownRole, canManage, onFeedback }: {
  roles: Role[]; roleNames: Map<Role, string>; ownRole: Role; canManage: boolean; onFeedback: (message: string) => void;
}) {
  const client = useQueryClient();
  const assignableRoles = roles.filter((role) => role !== ownRole && role !== superadmin);
  const [selectedRole, setSelectedRole] = useState<Role>(assignableRoles[0] ?? (canManage ? ownRole : ''));
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const [edit, setEdit] = useState<{ base: RoleNavigationConfiguration; draft: AccessDraft } | null>(null);
  const [reason, setReason] = useState('');
  const query = useQuery({
    queryKey: queryKeys.roleNavigation(selectedRole),
    queryFn: ({ signal }) => rbacApi.roleNavigation(selectedRole, signal),
    enabled: Boolean(selectedRole),
  });
  const base = edit?.base ?? query.data;
  const originalKeys = base ? assignedNavigationKeys(base.items) : [];
  const draft = edit?.draft ?? { keys: originalKeys, permissions: base?.permissions ?? {} as RolePermissions };
  const changes = (Object.keys(resourceLabels) as RbacResource[])
    .filter((resource) => !samePermissions(draft.permissions[resource], base?.permissions?.[resource]))
    .map((resource) => ({ resource, permissions: draft.permissions[resource] ?? [] }));
  const changed = !sameKeys(draft.keys, originalKeys) || changes.length > 0;
  const missing = base && navigationLeaves(base.items).find((item) => draft.keys.includes(item.key) &&
    (item.active === false || (item.requiredResources?.length && !item.requiredResources.some((resource) => draft.permissions[resource]?.includes('V')))));
  const conflict = edit && query.data && edit.base.revision !== query.data.revision;
  const mutation = useMutation({
    mutationFn: () => rbacApi.updateRoleNavigation(selectedRole, draft.keys, base!.revision, reason.trim(), changes),
    onSuccess: (result: RoleNavigationConfiguration) => {
      client.setQueryData(queryKeys.roleNavigation(selectedRole), result);
      if (selectedRole === ownRole) useSession.getState().setPermissions(result.permissions);
      setEdit(null);
      setReason('');
      onFeedback(selectedRole === ownRole ? 'Akses saya berhasil diperbarui.' : `Menu dan izin ${roleNames.get(selectedRole) ?? selectedRole} berhasil diperbarui.`);
      void client.invalidateQueries({ queryKey: queryKeys.navigation });
      void client.invalidateQueries({ queryKey: queryKeys.rbac });
    },
    onError: (error) => { onFeedback(errorMessage(error)); void query.refetch(); },
  });
  function switchRole(role: Role) {
    setPendingRole(null);
    setEdit(null);
    setSelectedRole(role);
    setReason('');
    onFeedback('');
  }

  return <section className="panel navigation-role-card">
    <div className="panel-title"><div><span className="eyebrow">Konfigurasi per role</span><h2>Menu dan izin</h2><p>Centang menu untuk memberikan izin Lihat. Menonaktifkan menu hanya menyembunyikannya dari sidebar. Untuk mencabut izin, hapus centang pada aksi terkait.</p></div></div>
    {canManage && assignableRoles.length > 0 && <button type="button" className="button" disabled={mutation.isPending} onClick={() => {
      const next = selectedRole === ownRole ? assignableRoles[0] : ownRole;
      if (changed) setPendingRole(next); else switchRole(next);
    }}>{selectedRole === ownRole ? 'Kembali ke role lain' : 'Akses saya'}</button>}
    {selectedRole === ownRole ? <p>{ownRole === superadmin ? 'Pengaturan pribadi' : `Perubahan berlaku untuk semua pengguna dengan peran ${roleNames.get(ownRole) ?? ownRole}`} dan dicatat di audit. Menu Akses serta izin Lihat dan Ubah pada Pengguna &amp; akses tetap aktif. Anda tidak dapat menambahkan izin Setujui untuk diri sendiri.</p> : <div className="navigation-role-toolbar"><label className="field"><span>Role yang diatur</span><SearchableSelect aria-label="Role yang diatur" value={selectedRole} disabled={mutation.isPending} onChange={(event) => {
      const next = event.target.value;
      if (next === selectedRole) return;
      if (changed) setPendingRole(next); else switchRole(next);
    }}>{assignableRoles.map((role) => <option key={role} value={role}>{roleNames.get(role) ?? roleLabel(role)}</option>)}</SearchableSelect></label></div>}
    {pendingRole && <Dialog title="Pindah role tanpa menyimpan?" role="alertdialog" onClose={() => setPendingRole(null)}>
      <p>Perubahan menu dan izin untuk {roleNames.get(selectedRole) ?? selectedRole} akan dibuang jika Anda beralih ke {roleNames.get(pendingRole) ?? pendingRole}.</p>
      <div className="dialog-actions"><button type="button" className="button" onClick={() => setPendingRole(null)}>Tetap di sini</button><button type="button" className="button danger" onClick={() => switchRole(pendingRole)}>Buang perubahan dan pindah</button></div>
    </Dialog>}
    {query.error && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
    {query.isLoading && <LoadingState label="Memuat konfigurasi menu" />}
    {base && <>
      <NavigationGroups key={selectedRole} items={base.items} draft={draft} setDraft={(next) => setEdit({ base, draft: next })}
        personal={selectedRole === ownRole} originalPermissions={base.permissions} editable={canManage && !mutation.isPending && !query.isFetching} />
      {canManage && <form className="rbac-save" onSubmit={(event) => {
        event.preventDefault();
        if (changed && reason.trim() && !missing && !conflict && !mutation.isPending) mutation.mutate();
      }}>
        <label className="field"><span>Alasan perubahan</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Jelaskan kebutuhan menu dan izin" /></label>
        <div><button type="button" className="button" disabled={!edit || mutation.isPending} onClick={() => { setEdit(null); setReason(''); }}>Batalkan perubahan</button>
          <button className="button primary" disabled={!changed || !reason.trim() || Boolean(missing || conflict) || mutation.isPending}>{mutation.isPending ? 'Menyimpan...' : 'Simpan menu dan izin'}</button></div>
        {conflict && <p role="alert">Konfigurasi sudah berubah. Batalkan perubahan untuk memuat versi terbaru.</p>}
        {missing && <p role="alert">Periksa {missing.label}: aktifkan izin Lihat atau hapus pilihan menu.</p>}
      </form>}
    </>}
  </section>;
}

export function RbacPage() {
  const user = useSession((state) => state.user)!;
  const client = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const [roleCode, setRoleCode] = useState('');
  const [roleName, setRoleName] = useState('');
  const rolesQuery = useQuery({ queryKey: ['fondasi', 'peran'], queryFn: ({ signal }) => rbacApi.roles(signal) });
  const canManage = can('users', 'view', user.permissions) && can('users', 'configure', user.permissions);
  const canCreateRole = (user.role === 'PY' || user.role === 'DEMO') && canManage;
  const roles = (rolesQuery.data ?? []).filter((role) => role.aktif && role.code !== 'DEMO' && role.code !== superadmin);
  const roleNames = new Map(roles.map((role) => [role.code, builtInRoles.includes(role.code) ? roleLabel(role.code) : role.nama]));
  const roleMutation = useMutation({
    mutationFn: () => rbacApi.createRole(roleCode, roleName),
    onSuccess: (created) => {
      setRoleCode(''); setRoleName('');
      setFeedback(`Peran ${created.nama} berhasil dibuat dengan akses awal tanpa hak.`);
      void client.invalidateQueries({ queryKey: ['fondasi', 'peran'] });
      void client.invalidateQueries({ queryKey: queryKeys.rbac });
    },
    onError: (error) => setFeedback(errorMessage(error)),
  });
  if (rolesQuery.error) return <section className="panel"><ErrorState error={rolesQuery.error} onRetry={() => void rolesQuery.refetch()} /></section>;
  if (rolesQuery.isLoading) return <section className="panel"><LoadingState label="Memuat peran" /></section>;
  return <div className="page-stack">
    <div className="page-heading"><div><span className="eyebrow">Pengaturan akses</span><h1>Hak akses per role</h1><p>{canManage ? 'Gunakan Akses saya untuk mengatur menu dan izin peran Anda.' : 'Anda dapat melihat konfigurasi peran lain.'}</p></div><StatusChip value={canManage ? 'Dapat dikelola' : 'Hanya lihat'} tone={canManage ? 'ok' : 'info'} /></div>
    {canManage || roles.some((role) => role.code !== user.role) ? <NavigationRoleEditor roles={roles.map((role) => role.code)} roleNames={roleNames} ownRole={user.role} canManage={canManage} onFeedback={setFeedback} /> : <p>Belum ada peran lain untuk diatur.</p>}
    {canCreateRole && <section className="panel role-create-card"><div className="panel-title"><div><span className="eyebrow">Administrasi akses</span><h2>Buat peran baru</h2></div></div><form className="role-create-form" onSubmit={(event) => { event.preventDefault(); roleMutation.mutate(); }}><label className="field"><span>Kode peran</span><input aria-label="Kode peran" required minLength={2} maxLength={8} pattern="[A-Za-z0-9]{2,8}" value={roleCode} onChange={(event) => setRoleCode(event.target.value.toUpperCase())} placeholder="Contoh: OP" /><small className="field-help">2–8 karakter huruf atau angka.</small></label><label className="field"><span>Nama peran</span><input aria-label="Nama peran" required maxLength={120} value={roleName} onChange={(event) => setRoleName(event.target.value)} placeholder="Contoh: Operator Dapur" /></label><div className="role-create-actions"><button className="button primary" disabled={roleMutation.isPending}>{roleMutation.isPending ? 'Membuat...' : 'Buat peran'}</button></div></form></section>}
    {feedback && <div className="toast" role="status"><span>{feedback}</span><button aria-label="Tutup pesan" onClick={() => setFeedback('')}>?</button></div>}
  </div>;
}
