import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { authApi, errorMessage } from '../../lib/api';
import { queryClient } from '../../lib/query-client';
import { useSession } from '../../lib/session';

export function LoginPage() {
  const current = useSession((state) => state.user);
  const setSession = useSession((state) => state.setSession);
  const navigate = useNavigate();
  const location = useLocation();
  const notice = typeof location.state === 'object' && location.state && 'message' in location.state ? String(location.state.message) : '';
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  if (current) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      queryClient.clear();
      const response = await authApi.login(username, secret);
      setSession(response.accessToken, response.user);
      const target = typeof location.state === 'object' && location.state && 'from' in location.state ? String(location.state.from) : '/';
      navigate(target, { replace: true });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }

  return <main className="login-page">
    <section className="login-brand"><div className="brand-seal">SP</div><span className="eyebrow light">Satu dapur, satu alur data</span><h1>Operasi bergizi dimulai dari catatan yang tepat.</h1><p>Penerimaan, produksi, distribusi, dan anggaran tersambung dalam satu sistem SCM.</p><div className="login-metrics"><span><b>7</b> peran tetap</span><span><b>6</b> indikator harian</span><span><b>1</b> dapur pilot</span></div></section>
    <section className="login-panel">
      <div className="login-card">
        <div><span className="eyebrow">Akses aman</span><h2>Masuk ke SCM</h2><p>Gunakan nama pengguna dan kata sandi Anda.</p></div>
        <form onSubmit={submit}>
          <label className="field"><span>Nama pengguna</span><input autoFocus autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="contoh: budi.gd" /></label>
          <label className="field"><span>Kata sandi</span><input minLength={10} autoComplete="current-password" type="password" required value={secret} onChange={(event) => setSecret(event.target.value)} placeholder="Minimal 10 karakter" /></label>
          {notice && !error && <div className="inline-alert success" role="status">{notice}</div>}
          {error && <div className="inline-alert" role="alert">{error}</div>}
          <button className="button primary large" disabled={pending}>{pending ? 'Memeriksa...' : 'Masuk dengan aman'}</button>
        </form>
      </div>
    </section>
  </main>;
}
