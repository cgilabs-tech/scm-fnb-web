import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { errorMessage, rbacApi } from '../../lib/api';
import type { PermissionCode, RbacMatrix, RbacResource, Role, RolePermissions } from '../../lib/contract';
import { roleLabels } from '../../lib/permissions';
import { queryClient, queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { ErrorState, LoadingState } from '../../shared/AsyncState';
import { StatusChip } from '../../shared/StatusChip';

const roles: Role[] = ['KS', 'PG', 'PK', 'GD', 'TM', 'AL', 'PY'];
const permissionCodes: PermissionCode[] = ['X', 'V', 'I', 'K', 'A', 'U', 'IK'];
const resourceLabels: Record<RbacResource, string> = {
  master: 'Master data', resep: 'Resep', menu: 'Menu & gizi', pembelian: 'Pembelian & PO', langsung: 'Pengadaan langsung',
  penerimaan: 'Penerimaan barang', gudang: 'Stok & gudang', produksi: 'Produksi & suhu', persiapanQc: 'QC persiapan', sampel: 'Sampel makanan',
  distribusi: 'Distribusi & ompreng', sisaPangan: 'Sisa pangan', keuangan: 'Keuangan & Banper', rab: 'RAB & realisasi',
  dashboard: 'Dashboard', pembinaan: 'Temuan pembinaan', setting: 'Ambang internal', pengguna: 'Pengguna & akses',
  audit: 'Audit log', pegawai: 'Data pegawai',
};

function copyMatrix(matrix: RbacMatrix): RbacMatrix {
  return Object.fromEntries(Object.entries(matrix).map(([resource, grants]) => [resource, { ...grants }])) as RbacMatrix;
}

export function RbacPage() {
  const user = useSession((state) => state.user)!;
  const setPermissions = useSession((state) => state.setPermissions);
  const [draft, setDraft] = useState<RbacMatrix | null>(null);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const matrixQuery = useQuery({ queryKey: queryKeys.rbac, queryFn: ({ signal }) => rbacApi.matrix(signal) });
  const rolesQuery = useQuery({ queryKey: ['fondasi', 'peran'], queryFn: ({ signal }) => rbacApi.roles(signal) });
  const canManage = user.role === 'PY' && user.permissions?.pengguna === 'U';

  useEffect(() => { if (matrixQuery.data) setDraft(copyMatrix(matrixQuery.data)); }, [matrixQuery.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!draft || !matrixQuery.data) throw new Error('Matriks belum siap');
      const changes = (Object.keys(draft) as RbacResource[]).flatMap((resource) => roles
        .filter((role) => draft[resource][role] !== matrixQuery.data![resource][role])
        .map((role) => ({ role, resource, permission: draft[resource][role] })));
      return rbacApi.update(changes, reason.trim());
    },
    onSuccess: (matrix) => {
      queryClient.setQueryData(queryKeys.rbac, matrix);
      setDraft(copyMatrix(matrix));
      setPermissions(Object.fromEntries((Object.keys(matrix) as RbacResource[]).map((resource) => [resource, matrix[resource][user.role]])) as RolePermissions);
      setReason('');
      setFeedback('Matriks hak akses berhasil diperbarui dan langsung berlaku di server.');
    },
    onError: (error) => setFeedback(errorMessage(error)),
  });

  if (matrixQuery.error || rolesQuery.error) return <section className="panel"><ErrorState error={matrixQuery.error ?? rolesQuery.error} onRetry={() => { void matrixQuery.refetch(); void rolesQuery.refetch(); }} /></section>;
  if (matrixQuery.isLoading || rolesQuery.isLoading || !draft) return <section className="panel"><LoadingState label="Memuat hak akses" /></section>;

  const changed = Boolean(matrixQuery.data && (Object.keys(draft) as RbacResource[]).some((resource) => roles.some((role) => draft[resource][role] !== matrixQuery.data![resource][role])));
  const names = new Map(rolesQuery.data?.map((role) => [role.code, role.nama]));

  function update(resource: RbacResource, role: Role, permission: PermissionCode) {
    setDraft((current) => current ? { ...current, [resource]: { ...current[resource], [role]: permission } } : current);
    setFeedback('');
  }

  return <div className="page-stack">
    <div className="page-heading"><div><span className="eyebrow">Fondasi akses</span><h1>Matriks hak akses</h1><p>Tujuh peran tetap disimpan di database. Perubahan akses berlaku pada permintaan berikutnya dan tercatat dalam audit.</p></div><StatusChip value={canManage ? 'Dapat dikelola' : 'Hanya lihat'} tone={canManage ? 'ok' : 'info'} /></div>
    <section className="panel">
      <div className="legend"><span><b>V</b> Lihat</span><span><b>I</b> Input</span><span><b>K</b> Verifikasi</span><span><b>A</b> Setujui</span><span><b>U</b> Ubah setting</span><span><b>IK</b> Input + verifikasi</span><span><b>X</b> Tanpa akses</span></div>
      <div className="table-wrap"><table className="data-table matrix-table"><thead><tr><th>Modul</th>{roles.map((role) => <th key={role} title={names.get(role) ?? roleLabels[role]}>{role}<small>{names.get(role) ?? roleLabels[role]}</small></th>)}</tr></thead><tbody>{(Object.keys(resourceLabels) as RbacResource[]).map((resource) => <tr key={resource}><td>{resourceLabels[resource]}</td>{roles.map((role) => <td key={role}>{canManage ? <select aria-label={`${resourceLabels[resource]} untuk ${names.get(role) ?? roleLabels[role]}`} className={`permission-select code-${draft[resource][role].toLowerCase()}`} value={draft[resource][role]} onChange={(event) => update(resource, role, event.target.value as PermissionCode)}>{permissionCodes.map((code) => <option key={code}>{code}</option>)}</select> : <span className={`permission-code code-${draft[resource][role].toLowerCase()}`}>{draft[resource][role]}</span>}</td>)}</tr>)}</tbody></table></div>
      {canManage && <form className="rbac-save" onSubmit={(event) => { event.preventDefault(); if (changed && reason.trim()) mutation.mutate(); }}><label className="field"><span>Alasan perubahan</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Jelaskan kebutuhan perubahan akses" /></label><div><button type="button" className="button" disabled={!changed || mutation.isPending} onClick={() => { setDraft(copyMatrix(matrixQuery.data!)); setReason(''); setFeedback(''); }}>Batalkan perubahan</button><button className="button primary" disabled={!changed || !reason.trim() || mutation.isPending}>{mutation.isPending ? 'Menyimpan...' : 'Simpan hak akses'}</button></div></form>}
    </section>
    {feedback && <div className={`toast ${mutation.error ? 'bad' : ''}`} role="status"><span>{feedback}</span><button aria-label="Tutup pesan" onClick={() => setFeedback('')}>×</button></div>}
  </div>;
}
