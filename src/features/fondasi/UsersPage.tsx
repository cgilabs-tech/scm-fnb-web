import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useState, type FormEvent } from 'react';
import { errorMessage, rbacApi, resourceApi, userApi } from '../../lib/api';
import { can } from '../../lib/permissions';
import { queryClient } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { Pagination } from '../../shared/Pagination';
import { StatusChip } from '../../shared/StatusChip';
import { SearchIcon } from '../../shared/SearchIcon';

interface UserForm {
  nama: string;
  username: string;
  role: string;
  password: string;
  pin: string;
  employeeId: string;
}

const emptyForm: UserForm = { nama: '', username: '', role: '', password: '', pin: '', employeeId: '' };

export function UsersPage() {
  const permissions = useSession((state) => state.user?.permissions);
  const canManage = can('users', 'configure', permissions);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [limit, setLimit] = useState(10);
  const [offset, setOffset] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [feedback, setFeedback] = useState('');
  const [formError, setFormError] = useState('');
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (deferredQuery) params.set('q', deferredQuery);
  const users = useQuery({ queryKey: ['fondasi', 'pengguna', { limit, offset, q: deferredQuery }], queryFn: ({ signal }) => userApi.list(params, signal), placeholderData: keepPreviousData });
  const roles = useQuery({ queryKey: ['fondasi', 'peran'], queryFn: ({ signal }) => rbacApi.roles(signal) });
  const employees = useQuery({ queryKey: ['fondasi', 'pegawai', 'user-options'], queryFn: ({ signal }) => resourceApi.list('/master/pegawai', new URLSearchParams({ limit: '50', offset: '0' }), signal), enabled: canManage });
  const roleNames = new Map(roles.data?.map((role) => [role.code, role.nama]));

  const create = useMutation({
    mutationFn: () => userApi.create({ nama: form.nama.trim(), username: form.username.trim(), role: form.role, password: form.password, ...(form.pin ? { pin: form.pin } : {}), ...(form.employeeId ? { employeeId: form.employeeId } : {}) }),
    onSuccess: () => {
      setShowForm(false); setForm(emptyForm); setFeedback('Pengguna berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['fondasi', 'pengguna'] });
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  const deactivate = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => userApi.deactivate(id, reason),
    onSuccess: () => {
      setFeedback('Pengguna berhasil dinonaktifkan dan seluruh sesinya dicabut.');
      void queryClient.invalidateQueries({ queryKey: ['fondasi', 'pengguna'] });
    },
    onError: (error) => setFeedback(errorMessage(error)),
  });

  function submit(event: FormEvent) {
    event.preventDefault(); setFormError(''); create.mutate();
  }

  function deactivateUser(id: string, name: string) {
    const reason = window.prompt(`Alasan menonaktifkan ${name}:`);
    if (reason?.trim()) deactivate.mutate({ id, reason: reason.trim() });
  }

  return <div className="page-stack">
    <div className="page-heading"><div><span className="eyebrow">Pengaturan</span><h1>Daftar pengguna</h1><p>Lihat akun, tambahkan pengguna, pilih role aktif, dan nonaktifkan akses tanpa menghapus riwayat.</p></div><div className="heading-actions">{canManage && <button className="button primary" onClick={() => { setFormError(''); setShowForm(true); }}>+ Tambah pengguna</button>}</div></div>
    <section className="panel">
      <div className="list-toolbar"><label className="search-box"><SearchIcon /><input aria-label="Cari pengguna" placeholder="Cari nama atau username..." value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0); }} /></label><button className="button compact" onClick={() => void users.refetch()}>Muat ulang</button></div>
      {users.isLoading || roles.isLoading ? <LoadingState label="Memuat pengguna" /> : users.error || roles.error ? <ErrorState error={users.error ?? roles.error} onRetry={() => { void users.refetch(); void roles.refetch(); }} /> : !users.data?.items.length ? <EmptyState title="Belum ada pengguna" detail="Tambahkan pengguna pertama sesuai kewenangan Anda." /> : <>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Nama</th><th>Nama pengguna</th><th>Role</th><th>Status</th>{canManage && <th>Aksi</th>}</tr></thead><tbody>{users.data.items.map((user) => <tr key={user.id}><td data-label="Nama">{user.nama}</td><td data-label="Nama pengguna">@{user.username}</td><td data-label="Role"><strong>{user.role}</strong><small className="table-secondary">{roleNames.get(user.role) ?? user.role}</small></td><td data-label="Status"><StatusChip value={user.status} tone={user.aktif ? 'ok' : 'neutral'} /></td>{canManage && <td data-label="Aksi"><button className="button compact danger" disabled={!user.aktif || deactivate.isPending} onClick={() => deactivateUser(user.id, user.nama)}>Nonaktifkan</button></td>}</tr>)}</tbody></table></div>
        <Pagination total={users.data.total} limit={limit} offset={offset} onChange={setOffset} onLimit={(next) => { setLimit(next); setOffset(0); }} />
      </>}
    </section>
    {feedback && <div className={`toast ${create.error || deactivate.error ? 'bad' : ''}`} role="status"><span>{feedback}</span><button aria-label="Tutup pesan" onClick={() => setFeedback('')}>×</button></div>}
    {showForm && <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowForm(false); }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="user-form-title"><div className="dialog-header"><div><span className="eyebrow">Akun baru</span><h2 id="user-form-title">Tambah pengguna</h2></div><button className="icon-button" aria-label="Tutup formulir" onClick={() => setShowForm(false)}>×</button></div><form onSubmit={submit}><div className="form-grid"><label className="field"><span>Nama lengkap</span><input aria-label="Nama lengkap" required maxLength={120} value={form.nama} onChange={(event) => setForm({ ...form, nama: event.target.value })} /></label><label className="field"><span>Nama pengguna</span><input aria-label="Nama pengguna" required maxLength={64} autoComplete="off" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} /></label><label className="field"><span>Role</span><SearchableSelect aria-label="Role" required value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}><option value="">Pilih role...</option>{roles.data?.filter((role) => role.aktif && role.code !== 'DEMO').map((role) => <option key={role.code} value={role.code}>{role.code} — {role.nama}</option>)}</SearchableSelect></label><label className="field"><span>Pegawai (opsional)</span><SearchableSelect aria-label="Pegawai (opsional)" value={form.employeeId} onChange={(event) => setForm({ ...form, employeeId: event.target.value })}><option value="">Bukan akun pegawai</option>{employees.data?.items?.filter((employee) => !users.data?.items.some((user) => user.employeeId === employee.id)).map((employee) => <option key={employee.id} value={employee.id}>{String(employee.nama)} — {String(employee.posisi ?? employee.tugas ?? '')}</option>)}</SearchableSelect></label><label className="field"><span>Kata sandi awal</span><input aria-label="Kata sandi awal" required minLength={10} maxLength={128} type="password" autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label><label className="field"><span>PIN 6 digit (opsional)</span><input aria-label="PIN 6 digit (opsional)" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} type="password" autoComplete="off" value={form.pin} onChange={(event) => setForm({ ...form, pin: event.target.value.replace(/\D/g, '') })} /></label></div>{formError && <div className="inline-alert" role="alert">{formError}</div>}<div className="dialog-actions"><button type="button" className="button" onClick={() => setShowForm(false)}>Batal</button><button className="button primary" disabled={create.isPending}>{create.isPending ? 'Menyimpan...' : 'Simpan pengguna'}</button></div></form></section></div>}
  </div>;
}
