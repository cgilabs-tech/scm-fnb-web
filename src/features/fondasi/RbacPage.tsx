import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { useMutation, useQuery } from '@tanstack/react-query';
import { memo, useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { errorMessage, rbacApi } from '../../lib/api';
import type { ManagedNavigationItem, PermissionCode, PermissionSet, RbacMatrix, RbacResource, Role, RoleNavigationConfiguration, RolePermissions } from '../../lib/contract';
import { can, roleLabel } from '../../lib/permissions';
import { queryClient, queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { ErrorState, LoadingState } from '../../shared/AsyncState';
import { StatusChip } from '../../shared/StatusChip';

const builtInRoles: Role[] = ['KS', 'PG', 'PK', 'GD', 'TM', 'AL', 'PY'];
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
  periodeFinance: 'Periode keuangan', komponenDanaFinance: 'Peruntukan dana', sumberKasFinance: 'Tempat penyimpanan dana', saldoAwalFinance: 'Saldo awal',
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

function copyMatrix(matrix: RbacMatrix): RbacMatrix {
  return Object.fromEntries(Object.entries(matrix).map(([resource, grants]) => [resource,
    Object.fromEntries(Object.entries(grants).map(([role, permissions]) => [role, [...permissions]])),
  ])) as RbacMatrix;
}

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
  return left.length === right.length && [...left].sort().every((key, index) => key === [...right].sort()[index]);
}

function NavigationRoleEditor({ roles, roleNames, ownRole, canManage, onFeedback }: { roles: Role[]; roleNames: Map<Role, string>; ownRole: Role; canManage: boolean; onFeedback: (message: string) => void }) {
  const assignableRoles = roles.filter((role) => role !== ownRole);
  const [selectedRole, setSelectedRole] = useState<Role>(assignableRoles[0] ?? '');
  const [draftKeys, setDraftKeys] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const query = useQuery({
    queryKey: queryKeys.roleNavigation(selectedRole),
    queryFn: ({ signal }) => rbacApi.roleNavigation(selectedRole, signal),
    enabled: Boolean(selectedRole),
  });
  useEffect(() => { if (query.data) setDraftKeys(assignedNavigationKeys(query.data.items)); }, [query.data]);
  const mutation = useMutation({
    mutationFn: () => rbacApi.updateRoleNavigation(selectedRole, draftKeys, query.data!.revision, reason.trim()),
    onSuccess: (result: RoleNavigationConfiguration) => {
      queryClient.setQueryData(queryKeys.roleNavigation(selectedRole), result);
      setDraftKeys(assignedNavigationKeys(result.items));
      setReason('');
      onFeedback(`Menu untuk ${roleNames.get(selectedRole) ?? selectedRole} berhasil diperbarui.`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.navigation });
    },
    onError: (error) => onFeedback(errorMessage(error)),
  });
  const originalKeys = query.data ? assignedNavigationKeys(query.data.items) : [];
  const changed = Boolean(query.data && !sameKeys(draftKeys, originalKeys));

  return <section className="panel navigation-role-card">
    <div className="panel-title"><div><span className="eyebrow">Konfigurasi sidebar</span><h2>Menu per role</h2><p>Hanya menu yang ditugaskan dan memiliki izin Lihat yang akan muncul pada sidebar.</p></div></div>
    <div className="navigation-role-toolbar"><label className="field"><span>Role yang diatur</span><SearchableSelect aria-label="Role yang diatur" value={selectedRole} onChange={(event) => { setSelectedRole(event.target.value); setReason(''); onFeedback(''); }}>{assignableRoles.map((role) => <option key={role} value={role}>{roleNames.get(role) ?? roleLabel(role)}</option>)}</SearchableSelect></label></div>
    {query.error && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
    {query.isLoading && <LoadingState label="Memuat konfigurasi menu" />}
    {query.data && <>
      <div className="navigation-tree">{query.data.items.filter((item) => item.placement === 'MAIN').map((group) => {
        const leaves = navigationLeaves(group.children.length ? group.children : [group]);
        if (!leaves.length) return null;
        return <fieldset key={group.key}><legend>{group.label}</legend>{leaves.map((item) => { const assigned = draftKeys.includes(item.key); return <label key={item.key} className={!item.eligible ? 'disabled' : undefined}><input aria-label={item.label} type="checkbox" checked={assigned} disabled={!canManage || (!item.eligible && !assigned)} onChange={(event) => setDraftKeys((current) => event.target.checked ? [...current, item.key] : current.filter((key) => key !== item.key))} /><span>{item.label}</span>{!item.eligible && <small>Belum memiliki izin Lihat</small>}</label>; })}</fieldset>;
      })}</div>
      {canManage && <form className="rbac-save" onSubmit={(event) => { event.preventDefault(); if (changed && reason.trim()) mutation.mutate(); }}><label className="field"><span>Alasan perubahan menu</span><textarea aria-label="Alasan perubahan menu" required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Jelaskan kebutuhan perubahan sidebar" /></label><div><button type="button" className="button" disabled={!changed || mutation.isPending} onClick={() => { setDraftKeys(originalKeys); setReason(''); }}>Batalkan perubahan</button><button className="button primary" disabled={!changed || !reason.trim() || mutation.isPending}>{mutation.isPending ? 'Menyimpan...' : 'Simpan menu role'}</button></div></form>}
    </>}
  </section>;
}

interface MatrixTableProps {
  matrix: RbacMatrix;
  roles: Role[];
  roleNames: Map<Role, string>;
  canManage: boolean;
  ownRole: Role;
  onUpdate: (resource: RbacResource, role: Role, permission: PermissionCode, checked: boolean) => void;
}

const MatrixTable = memo(function MatrixTable({ matrix, roles, roleNames, canManage, ownRole, onUpdate }: MatrixTableProps) {
  return <div className="table-wrap matrix-table-wrap"><table className="data-table matrix-table"><thead><tr><th>Menu / area akses</th>{roles.map((role) => <th key={role} title={roleNames.get(role) ?? roleLabel(role)}>{role}<small>{roleNames.get(role) ?? roleLabel(role)}</small></th>)}</tr></thead>{resourceGroups.map((group) => <tbody key={group.label} aria-label={group.label}><tr className="matrix-group-row"><th colSpan={roles.length + 1} scope="rowgroup"><span>{group.label}</span><small>{group.description} · {group.resources.length} area akses</small></th></tr>{group.resources.map((resource) => <tr key={resource}><th scope="row" data-label="Area akses">{resourceLabels[resource]}</th>{roles.map((role) => { const permissions = matrix[resource]?.[role] ?? []; const isOwnRole = role === ownRole; const roleName = roleNames.get(role) ?? roleLabel(role); return <td key={role}><div className="permission-checks" title={canManage && isOwnRole ? 'Hak akses role sendiri hanya dapat diubah oleh pengelola lain' : undefined}>{permissionCodes.map((permission) => <label key={permission} title={permissionLabels[permission]}><input type="checkbox" aria-label={`${permission} ${resourceLabels[resource]} untuk ${roleName}`} checked={permissions.includes(permission)} disabled={!canManage || isOwnRole} onChange={(event) => onUpdate(resource, role, permission, event.target.checked)} /><span>{permission}</span></label>)}</div></td>; })}</tr>)}</tbody>)}</table></div>;
});

export function RbacPage() {
  const user = useSession((state) => state.user)!;
  const setPermissions = useSession((state) => state.setPermissions);
  const [draft, setDraft] = useState<RbacMatrix | null>(null);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [roleCode, setRoleCode] = useState('');
  const [roleName, setRoleName] = useState('');
  const [activeTab, setActiveTab] = useState<'access' | 'navigation'>('access');
  const matrixQuery = useQuery({ queryKey: queryKeys.rbac, queryFn: ({ signal }) => rbacApi.matrix(signal) });
  const rolesQuery = useQuery({ queryKey: ['fondasi', 'peran'], queryFn: ({ signal }) => rbacApi.roles(signal) });
  const canManage = can('users', 'configure', user.permissions);
  const canCreateRole = user.role === 'PY' && canManage;
  const roles = useMemo(() => Array.from(new Set([...(rolesQuery.data?.map((role) => role.code) ?? []), ...builtInRoles])), [rolesQuery.data]);
  const roleNames = useMemo(() => new Map(rolesQuery.data?.map((role) => [role.code, builtInRoles.includes(role.code) ? roleLabel(role.code) : role.nama])), [rolesQuery.data]);

  useEffect(() => { if (matrixQuery.data) setDraft(copyMatrix(matrixQuery.data)); }, [matrixQuery.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!draft || !matrixQuery.data) throw new Error('Matriks belum siap');
      const changes = (Object.keys(draft) as RbacResource[]).flatMap((resource) => roles
        .filter((role) => role !== user.role && !samePermissions(draft[resource]?.[role], matrixQuery.data![resource]?.[role]))
        .map((role) => ({ role, resource, permissions: draft[resource]?.[role] ?? [] })));
      return rbacApi.update(changes, reason.trim());
    },
    onSuccess: (matrix) => {
      queryClient.setQueryData(queryKeys.rbac, matrix);
      setDraft(copyMatrix(matrix));
      setPermissions(Object.fromEntries((Object.keys(resourceLabels) as RbacResource[]).map((resource) => [resource, matrix[resource]?.[user.role] ?? []])) as RolePermissions);
      setReason('');
      setFeedback('Matriks hak akses berhasil diperbarui dan langsung berlaku.');
    },
    onError: (error) => setFeedback(errorMessage(error)),
  });

  const roleMutation = useMutation({
    mutationFn: () => rbacApi.createRole(roleCode, roleName),
    onSuccess: (created) => {
      setRoleCode(''); setRoleName('');
      setFeedback(`Peran ${created.nama} berhasil dibuat dengan akses awal tanpa hak.`);
      void queryClient.invalidateQueries({ queryKey: ['fondasi', 'peran'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.rbac });
      void queryClient.invalidateQueries({ queryKey: ['fondasi', 'navigation'] });
    },
    onError: (error) => setFeedback(errorMessage(error)),
  });

  const update = useCallback((resource: RbacResource, role: Role, permission: PermissionCode, checked: boolean) => {
    setDraft((current) => {
      if (!current) return current;
      const selected = new Set(current[resource]?.[role] ?? []);
      if (checked) selected.add(permission); else selected.delete(permission);
      return { ...current, [resource]: { ...(current[resource] ?? {}), [role]: permissionCodes.filter((item) => selected.has(item)) } };
    });
    setFeedback('');
  }, []);

  if (matrixQuery.error || rolesQuery.error) return <section className="panel"><ErrorState error={matrixQuery.error ?? rolesQuery.error} onRetry={() => { void matrixQuery.refetch(); void rolesQuery.refetch(); }} /></section>;
  if (matrixQuery.isLoading || rolesQuery.isLoading || !draft) return <section className="panel"><LoadingState label="Memuat hak akses" /></section>;

  const changed = Boolean(matrixQuery.data && (Object.keys(resourceLabels) as RbacResource[]).some((resource) => roles.some((role) => role !== user.role && !samePermissions(draft[resource]?.[role], matrixQuery.data![resource]?.[role]))));
  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    let target: 'access' | 'navigation' | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') target = activeTab === 'access' ? 'navigation' : 'access';
    if (event.key === 'Home') target = 'access';
    if (event.key === 'End') target = 'navigation';
    if (!target) return;
    event.preventDefault();
    document.getElementById(`rbac-tab-${target}`)?.focus();
    setActiveTab(target);
  }

  return <div className="page-stack">
     <div className="page-heading"><div><span className="eyebrow">Pengaturan akses</span><h1>Matriks hak akses</h1><p>Hak akses dikelompokkan mengikuti menu utama. Peran dengan hak Ubah pada Pengguna & akses dapat mengatur peran lain, tetapi tidak dapat mengubah hak perannya sendiri.</p></div><StatusChip value={canManage ? 'Dapat dikelola' : 'Hanya lihat'} tone={canManage ? 'ok' : 'info'} /></div>
     <div className="foundation-tabs rbac-tabs" role="tablist" aria-label="Pengaturan akses"><button type="button" id="rbac-tab-access" role="tab" aria-controls="rbac-panel-access" aria-selected={activeTab === 'access'} tabIndex={activeTab === 'access' ? 0 : -1} className={activeTab === 'access' ? 'active' : ''} onKeyDown={handleTabKeyDown} onClick={() => setActiveTab('access')}>Hak akses aksi</button><button type="button" id="rbac-tab-navigation" role="tab" aria-controls="rbac-panel-navigation" aria-selected={activeTab === 'navigation'} tabIndex={activeTab === 'navigation' ? 0 : -1} className={activeTab === 'navigation' ? 'active' : ''} onKeyDown={handleTabKeyDown} onClick={() => setActiveTab('navigation')}>Menu per role</button></div>
     {activeTab === 'access' && <div id="rbac-panel-access" role="tabpanel" aria-labelledby="rbac-tab-access"><section className="panel">
      <div className="legend"><span><b>V</b> Lihat</span><span><b>I</b> Input</span><span><b>K</b> Verifikasi</span><span><b>A</b> Setujui</span><span><b>U</b> Ubah</span><span>Tanpa centang = tanpa akses</span></div>
      <MatrixTable matrix={draft} roles={roles} roleNames={roleNames} canManage={canManage} ownRole={user.role} onUpdate={update} />
       {canManage && <form className="rbac-save" onSubmit={(event) => { event.preventDefault(); if (changed && reason.trim()) mutation.mutate(); }}><label className="field"><span>Alasan perubahan</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Jelaskan kebutuhan perubahan akses" /></label><div><button type="button" className="button" disabled={!changed || mutation.isPending} onClick={() => { setDraft(copyMatrix(matrixQuery.data!)); setReason(''); setFeedback(''); }}>Batalkan perubahan</button><button className="button primary" disabled={!changed || !reason.trim() || mutation.isPending}>{mutation.isPending ? 'Menyimpan...' : 'Simpan hak akses'}</button></div></form>}
       </section>
        {canCreateRole && <section className="panel role-create-card"><div className="panel-title"><div><span className="eyebrow">Administrasi akses</span><h2>Buat peran baru</h2></div></div><form className="role-create-form" onSubmit={(event) => { event.preventDefault(); roleMutation.mutate(); }}><label className="field"><span>Kode peran</span><input aria-label="Kode peran" required minLength={2} maxLength={8} pattern="[A-Za-z0-9]{2,8}" value={roleCode} onChange={(event) => setRoleCode(event.target.value.toUpperCase())} placeholder="Contoh: OP" /><small className="field-help">2–8 karakter huruf atau angka.</small></label><label className="field"><span>Nama peran</span><input aria-label="Nama peran" required maxLength={120} value={roleName} onChange={(event) => setRoleName(event.target.value)} placeholder="Contoh: Operator Dapur" /></label><div className="role-create-actions"><button className="button primary" disabled={roleMutation.isPending}>{roleMutation.isPending ? 'Membuat...' : 'Buat peran'}</button></div></form></section>}</div>}
      {activeTab === 'navigation' && <div id="rbac-panel-navigation" role="tabpanel" aria-labelledby="rbac-tab-navigation"><NavigationRoleEditor roles={roles} roleNames={roleNames} ownRole={user.role} canManage={canManage} onFeedback={setFeedback} /></div>}
    {feedback && <div className={`toast ${mutation.error ? 'bad' : ''}`} role="status"><span>{feedback}</span><button aria-label="Tutup pesan" onClick={() => setFeedback('')}>×</button></div>}
  </div>;
}
