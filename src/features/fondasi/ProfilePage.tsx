import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi, errorMessage } from '../../lib/api';
import { roleLabel } from '../../lib/permissions';
import { queryClient } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { ErrorState, LoadingState } from '../../shared/AsyncState';
import { formatTimestamp } from '../../shared/format';
import { StatusChip } from '../../shared/StatusChip';

export function ProfilePage() {
  const clear = useSession((state) => state.clear);
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [formError, setFormError] = useState('');
  const profile = useQuery({ queryKey: ['auth', 'profile'], queryFn: ({ signal }) => authApi.profile(signal) });
  const password = useMutation({
    mutationFn: () => authApi.changePassword(currentPassword, newPassword),
    onSuccess: () => {
      queryClient.clear();
      clear();
      navigate('/login', { replace: true, state: { message: 'Kata sandi berhasil diubah. Silakan masuk kembali dengan kata sandi baru.' } });
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setFormError('');
    if (newPassword !== confirmation) {
      setFormError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    if (currentPassword === newPassword) {
      setFormError('Kata sandi baru harus berbeda dari kata sandi saat ini.');
      return;
    }
    password.mutate();
  }

  if (profile.isLoading) return <section className="panel"><LoadingState label="Memuat profil" /></section>;
  if (profile.error || !profile.data) return <section className="panel"><ErrorState error={profile.error} onRetry={() => void profile.refetch()} /></section>;
  const user = profile.data;

  return <div className="page-stack">
    <div className="page-heading"><div><span className="eyebrow">Akun pengguna</span><h1>Profil saya</h1><p>Lihat identitas akun aktif dan kelola kata sandi Anda.</p></div><StatusChip value={user.status} tone="ok" /></div>
    <div className="profile-grid">
      <section className="panel profile-card" aria-labelledby="identity-title">
        <div className="profile-identity"><span aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span><div><h2 id="identity-title">{user.name}</h2><p>@{user.username}</p></div></div>
        <dl className="profile-details"><div><dt>Peran</dt><dd>{roleLabel(user.role)}</dd></div><div><dt>Kode peran</dt><dd>{user.role}</dd></div><div><dt>Status akun</dt><dd>{user.status === 'AKTIF' ? 'Aktif' : 'Nonaktif'}</dd></div><div><dt>Terdaftar sejak</dt><dd>{formatTimestamp(user.dibuatPada)}</dd></div></dl>
      </section>
      <section className="panel password-card" aria-labelledby="password-title">
        <div className="panel-title"><div><span className="eyebrow">Keamanan akun</span><h2 id="password-title">Ganti kata sandi</h2></div></div>
        <form onSubmit={submit}>
          <label className="field"><span>Kata sandi saat ini</span><input aria-label="Kata sandi saat ini" required minLength={10} maxLength={128} autoComplete="current-password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
          <label className="field"><span>Kata sandi baru</span><input aria-label="Kata sandi baru" required minLength={10} maxLength={128} autoComplete="new-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><small className="field-help">Minimal 10 karakter dan harus berbeda dari kata sandi saat ini.</small></label>
          <label className="field"><span>Konfirmasi kata sandi baru</span><input aria-label="Konfirmasi kata sandi baru" required minLength={10} maxLength={128} autoComplete="new-password" type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
          {formError && <div className="inline-alert" role="alert">{formError}</div>}
          <div className="password-note"><strong>Setelah disimpan</strong><span>Semua sesi akun ini akan diakhiri. Anda perlu masuk kembali dengan kata sandi baru.</span></div>
          <button className="button primary" disabled={password.isPending}>{password.isPending ? 'Mengubah...' : 'Ubah kata sandi'}</button>
        </form>
      </section>
    </div>
  </div>;
}
