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
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  if (current) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      queryClient.clear();
      const response = await authApi.login(username, secret, rememberMe);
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
    <section className="login-brand"><div className="brand-seal">SP</div><span className="eyebrow light">Satu dapur, satu alur data</span><h1>Operasi dimulai dari catatan yang tepat.</h1><p>Penerimaan, produksi, distribusi, dan anggaran tersambung dalam satu sistem SCM.</p><div className="login-metrics"><span><b>7</b> peran tetap</span><span><b>6</b> indikator harian</span><span><b>1</b> dapur pilot</span></div></section>
    <section className="login-panel">
      <div className="login-card">
        <div><span className="eyebrow">Akses aman</span><h2>Masuk ke SCM</h2><p>Gunakan nama pengguna dan kata sandi Anda.</p></div>
        <form onSubmit={submit}>
          <label className="field"><span>Nama pengguna <span className="required-marker" aria-hidden="true">*</span></span><input aria-label="Nama pengguna" autoFocus autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Masukkan nama pengguna" /></label>
          <label className="field"><span>Kata sandi <span className="required-marker" aria-hidden="true">*</span></span><span className="password-input"><input aria-label="Kata sandi" minLength={10} autoComplete="current-password" type={showPassword ? 'text' : 'password'} required value={secret} onChange={(event) => setSecret(event.target.value)} placeholder="Masukkan kata sandi" /><button type="button" className="password-toggle" aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOffIcon /> : <EyeIcon />}</button></span></label>
          <p className="required-fields-note">- Inputan bertanda <span className="required-marker">*</span> wajib diisi.</p>
          <label className="remember-me"><input aria-label="Ingat saya" type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} /><span><strong>Ingat saya</strong><small>Pertahankan sesi setelah browser ditutup.</small></span></label>
          {notice && !error && <div className="inline-alert success" role="status">{notice}</div>}
          {error && <div className="inline-alert" role="alert">{error}</div>}
          <button className="button primary large" disabled={pending}>{pending ? 'Memeriksa...' : 'Masuk dengan aman'}</button>
        </form>
      </div>
    </section>
  </main>;
}

function EyeIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.75" /></svg>;
}

function EyeOffIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-2.1 2.8M14.1 14.1A3 3 0 0 1 9.9 9.9M6.2 7.3A15.7 15.7 0 0 0 2.5 12s3.5 6 9.5 6a10.5 10.5 0 0 0 3.2-.5" /></svg>;
}
