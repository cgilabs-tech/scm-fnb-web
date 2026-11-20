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
    <section className="login-hero" aria-labelledby="login-hero-title">
      <div className="login-hero-content">
        <div className="login-brand-lockup" aria-label="SCM, Satu dapur, satu alur data">
          <span className="login-brand-mark" aria-hidden="true">SCM</span>
          <span className="login-brand-separator" aria-hidden="true" />
          <span className="login-brand-tagline">Satu dapur, satu alur data</span>
        </div>
        <h1 id="login-hero-title">Operasi dimulai dari catatan yang tepat.</h1>
        <p>Penerimaan, produksi, distribusi, dan anggaran tersambung dalam satu sistem SCM.</p>
        <div className="login-metrics" aria-label="Ringkasan sistem">
          <span><b>7</b> peran tetap</span>
          <span><b>6</b> indikator harian</span>
          <span><b>1</b> dapur pilot</span>
        </div>
      </div>
    </section>
    <section className="login-form-side" aria-label="Akses akun">
      <article className="login-card">
        <header className="login-card-heading">
          <span className="login-section-label">Akses akun</span>
          <span className="login-label-rule" aria-hidden="true" />
          <h2>Masuk ke SCM</h2>
          <p>Gunakan nama pengguna dan kata sandi Anda.</p>
        </header>
        <form onSubmit={submit} aria-label="Form masuk" aria-busy={pending}>
          <div className="field">
            <label htmlFor="login-username">Nama pengguna <span className="required-marker" aria-hidden="true">*</span></label>
            <span className="login-input-shell">
              <UserIcon />
              <input id="login-username" aria-label="Nama pengguna" autoFocus autoComplete="username" disabled={pending} required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Masukkan nama pengguna" />
            </span>
          </div>
          <div className="field">
            <label htmlFor="login-password">Kata sandi <span className="required-marker" aria-hidden="true">*</span></label>
            <span className="login-input-shell">
              <LockIcon />
              <input id="login-password" aria-label="Kata sandi" minLength={10} autoComplete="current-password" disabled={pending} type={showPassword ? 'text' : 'password'} required value={secret} onChange={(event) => setSecret(event.target.value)} placeholder="Masukkan kata sandi" />
              <button type="button" className="login-password-toggle" disabled={pending} aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOffIcon /> : <EyeIcon />}</button>
            </span>
          </div>
          <label className="remember-me"><input aria-label="Ingat saya" type="checkbox" disabled={pending} checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} /><span><strong>Ingat saya</strong><small>Pertahankan sesi pada perangkat ini.</small></span></label>
          {notice && !error && <div className="inline-alert success" role="status">{notice}</div>}
          {error && <div className="inline-alert" role="alert">{error}</div>}
          <button type="submit" className="login-submit" disabled={pending}>{pending ? <><span className="spinner small" aria-hidden="true" /> Memeriksa...</> : <>Masuk dengan akun <ArrowRightIcon /></>}</button>
        </form>
        <div className="login-help-divider"><span /><strong>Butuh bantuan?</strong><span /></div>
        <aside className="login-help-note"><InfoIcon /><p>Hubungi administrator sistem jika mengalami kendala akses.</p></aside>
      </article>
    </section>
  </main>;
}

function UserIcon() {
  return <svg className="login-leading-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7.5" r="4" /><path d="M4 21v-1.8A4.2 4.2 0 0 1 8.2 15h7.6a4.2 4.2 0 0 1 4.2 4.2V21" /></svg>;
}

function LockIcon() {
  return <svg className="login-leading-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></svg>;
}

function ArrowRightIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7" /></svg>;
}

function InfoIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5h.01" /></svg>;
}

function EyeIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.75" /></svg>;
}

function EyeOffIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-2.1 2.8M14.1 14.1A3 3 0 0 1 9.9 9.9M6.2 7.3A15.7 15.7 0 0 0 2.5 12s3.5 6 9.5 6a10.5 10.5 0 0 0 3.2-.5" /></svg>;
}
