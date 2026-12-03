import { useMutation, useQuery } from '@tanstack/react-query';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { errorMessage, rbacApi } from '../../lib/api';
import type { PermissionCode, PermissionSet, RbacMatrix, RbacResource, Role, RolePermissions } from '../../lib/contract';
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
  audit: 'Audit log', pegawai: 'Data pegawai', kategoriPengeluaran: 'Kategori pengeluaran', kategoriPengeluaranKeputusan: 'Keputusan kategori pengeluaran',
  aturanPembulatan: 'Aturan pembulatan Finance', aturanPembulatanKeputusan: 'Keputusan aturan pembulatan', aturanKalkulasiFinance: 'Aturan kalkulasi Pajak/BPJS',
  identitasTerlindungi: 'Identitas terlindungi', identitasReveal: 'Reveal identitas', dokumenIdentitas: 'Dokumen beridentitas', identitasRetensi: 'Retensi identitas', identitasKunci: 'Rotasi kunci identitas',
  periodeFinance: 'Periode Finance', komponenDanaFinance: 'Peruntukan dana Finance', sumberKasFinance: 'Tempat penyimpanan dana Finance', saldoAwalFinance: 'Saldo awal Finance',
  transaksiFinance: 'Transaksi Finance', paymentFinance: 'Payment Finance', topUpFinance: 'Top-up Finance', transferFinance: 'Transfer Finance',
  jenisBuktiFinance: 'Jenis dokumen bukti Finance', lampiranFinance: 'Lampiran Finance', rekonsiliasiFinance: 'Rekonsiliasi Finance', hariOperasional: 'Hari operasional',
  administrasiWorkflowFinance: 'Administrasi workflow Finance',
  payroll: 'Payroll',
  profilKeuanganPayroll: 'Profil rekening payroll', profilKeuanganReveal: 'Reveal rekening payroll',
  profilKeuanganRetensi: 'Retensi rekening payroll', profilKeuanganKunci: 'Rotasi kunci rekening payroll',
  mappingHet: 'Mapping Bahan–HET', foodCost: 'Usulan food cost Ahli Gizi', foodCostReview: 'Review food cost Finance', absensi: 'Absensi harian',
};

interface ResourceGroup {
  label: string;
  description: string;
  resources: RbacResource[];
}

const resourceGroups: ResourceGroup[] = [
  { label: 'Dashboard', description: 'Ringkasan dan pemantauan utama', resources: ['dashboard'] },
  { label: 'Master data', description: 'Referensi dasar, pegawai, dan identitas terlindungi', resources: ['master', 'pegawai', 'identitasTerlindungi', 'identitasReveal', 'dokumenIdentitas', 'identitasRetensi', 'identitasKunci'] },
  { label: 'Akses (RBAC)', description: 'Pengguna, role, dan matriks hak akses', resources: ['pengguna'] },
  { label: 'Perencanaan', description: 'Resep, menu, dan usulan biaya menu', resources: ['resep', 'menu', 'foodCost'] },
  { label: 'Pengadaan', description: 'Purchase order dan pengadaan langsung', resources: ['pembelian', 'langsung'] },
  { label: 'Gudang', description: 'Penerimaan, persediaan, dan pemeriksaan gudang', resources: ['penerimaan', 'gudang', 'stokOpname', 'persiapanQc'] },
  { label: 'Produksi', description: 'Proses produksi, suhu, dan sampel makanan', resources: ['produksi', 'sampel'] },
  { label: 'Distribusi', description: 'Pengiriman, ompreng, dan sisa pangan', resources: ['distribusi', 'sisaPangan'] },
  { label: 'Keuangan', description: 'Finance, RAB, food cost, absensi, dan payroll', resources: ['keuangan', 'rab', 'kategoriPengeluaran', 'kategoriPengeluaranKeputusan', 'aturanPembulatan', 'aturanPembulatanKeputusan', 'aturanKalkulasiFinance', 'periodeFinance', 'komponenDanaFinance', 'sumberKasFinance', 'saldoAwalFinance', 'transaksiFinance', 'paymentFinance', 'topUpFinance', 'transferFinance', 'jenisBuktiFinance', 'lampiranFinance', 'rekonsiliasiFinance', 'hariOperasional', 'administrasiWorkflowFinance', 'payroll', 'profilKeuanganPayroll', 'profilKeuanganReveal', 'profilKeuanganRetensi', 'profilKeuanganKunci', 'mappingHet', 'foodCostReview', 'absensi'] },
  { label: 'Monitoring', description: 'Temuan dan tindak lanjut pembinaan', resources: ['pembinaan'] },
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
  const matrixQuery = useQuery({ queryKey: queryKeys.rbac, queryFn: ({ signal }) => rbacApi.matrix(signal) });
  const rolesQuery = useQuery({ queryKey: ['fondasi', 'peran'], queryFn: ({ signal }) => rbacApi.roles(signal) });
  const canManage = can('users', 'configure', user.permissions);
  const canCreateRole = user.role === 'PY' && canManage;
  const roles = useMemo(() => Array.from(new Set([...(rolesQuery.data?.map((role) => role.code) ?? []), ...builtInRoles])), [rolesQuery.data]);
  const roleNames = useMemo(() => new Map(rolesQuery.data?.map((role) => [role.code, role.nama])), [rolesQuery.data]);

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
      setFeedback('Matriks hak akses berhasil diperbarui dan langsung berlaku di server.');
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

  return <div className="page-stack">
     <div className="page-heading"><div><span className="eyebrow">Fondasi akses</span><h1>Matriks hak akses</h1><p>Hak akses dikelompokkan mengikuti menu sidebar. Role dengan hak U pada Pengguna & akses dapat mengatur role lain, tetapi tidak dapat mengubah hak role-nya sendiri.</p></div><StatusChip value={canManage ? 'Dapat dikelola' : 'Hanya lihat'} tone={canManage ? 'ok' : 'info'} /></div>
     <section className="panel">
      <div className="legend"><span><b>V</b> Lihat</span><span><b>I</b> Input</span><span><b>K</b> Verifikasi</span><span><b>A</b> Setujui</span><span><b>U</b> Ubah</span><span>Tanpa centang = tanpa akses</span></div>
      <MatrixTable matrix={draft} roles={roles} roleNames={roleNames} canManage={canManage} ownRole={user.role} onUpdate={update} />
       {canManage && <form className="rbac-save" onSubmit={(event) => { event.preventDefault(); if (changed && reason.trim()) mutation.mutate(); }}><label className="field"><span>Alasan perubahan</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Jelaskan kebutuhan perubahan akses" /></label><div><button type="button" className="button" disabled={!changed || mutation.isPending} onClick={() => { setDraft(copyMatrix(matrixQuery.data!)); setReason(''); setFeedback(''); }}>Batalkan perubahan</button><button className="button primary" disabled={!changed || !reason.trim() || mutation.isPending}>{mutation.isPending ? 'Menyimpan...' : 'Simpan hak akses'}</button></div></form>}
     </section>
     {canCreateRole && <section className="panel role-create-card"><div className="panel-title"><div><span className="eyebrow">Administrasi akses</span><h2>Buat role baru</h2></div></div><form className="role-create-form" onSubmit={(event) => { event.preventDefault(); roleMutation.mutate(); }}><label className="field"><span>Kode role</span><input aria-label="Kode role" required minLength={2} maxLength={8} pattern="[A-Za-z0-9]{2,8}" value={roleCode} onChange={(event) => setRoleCode(event.target.value.toUpperCase())} placeholder="Contoh: OP" /><small className="field-help">2–8 karakter huruf atau angka.</small></label><label className="field"><span>Nama role</span><input aria-label="Nama role" required maxLength={120} value={roleName} onChange={(event) => setRoleName(event.target.value)} placeholder="Contoh: Operator Dapur" /></label><div className="role-create-actions"><button className="button primary" disabled={roleMutation.isPending}>{roleMutation.isPending ? 'Membuat...' : 'Buat role'}</button></div></form></section>}
    {feedback && <div className={`toast ${mutation.error ? 'bad' : ''}`} role="status"><span>{feedback}</span><button aria-label="Tutup pesan" onClick={() => setFeedback('')}>×</button></div>}
  </div>;
}
