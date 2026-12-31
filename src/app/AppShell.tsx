import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { NavLink, Outlet, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { apiRequest, authApi } from "../lib/api";
import { fieldModeEnabled } from "../lib/feature-flags";
import {
  canView,
  roleLabel,
} from "../lib/permissions";
import { queryClient, queryKeys } from "../lib/query-client";
import { useSession } from "../lib/session";
import { screens } from "../features/operations/registry";
import type { NavigationItem, SessionUser } from "../lib/contract";
import { useSystemStatus, type SystemStatus } from "../shared/useSystemStatus";
import { RouteContentFallback } from "../shared/RouteLoading";
import { navigationPath } from "./navigation-routes";
import { MenuSearch } from './MenuSearch';

type NavIconName =
  | "dashboard"
  | "database"
  | "access"
  | "planning"
  | "procurement"
  | "warehouse"
  | "production"
  | "distribution"
  | "finance"
  | "monitoring"
  | "settings"
  | "notification"
  | "field"
  | "logout";
const navIconNames = new Set<NavIconName>(['dashboard', 'database', 'access', 'planning', 'procurement', 'warehouse', 'production', 'distribution', 'finance', 'monitoring', 'settings', 'notification', 'field', 'logout']);

function navIcon(name?: string): NavIconName {
  return name && navIconNames.has(name as NavIconName) ? name as NavIconName : 'dashboard';
}

function flattenNavigation(items: NavigationItem[]): NavigationItem[] {
  return items.flatMap((item) => [item, ...flattenNavigation(item.children)]);
}

export function AppShell() {
  const user = useSession((state) => state.user);
  return user ? <AuthenticatedShell user={user} /> : null;
}

function AuthenticatedShell({ user }: { user: SessionUser }) {
  const clear = useSession((state) => state.clear);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(
    () => window.matchMedia?.("(max-width: 820px)").matches ?? false,
  );
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const wasMobileOpen = useRef(false);
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const accountPopover = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const previousPath = useRef(location.pathname);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(new Date());
  const canOpenDashboard = canView("dashboard", user.permissions);
  const systemStatus = useSystemStatus();
  const notifications = useQuery({
    queryKey: queryKeys.notifications(today, "BELUM_DIBACA"),
    queryFn: ({ signal }) =>
      apiRequest<{ belumDibaca: number }>(
        `/monitoring/notifikasi?tanggal=${today}&status=BELUM_DIBACA&limit=1&offset=0`,
        { signal },
      ),
    enabled: canOpenDashboard,
  });
  const navigation = useQuery({
    queryKey: queryKeys.navigation,
    queryFn: ({ signal }) => authApi.navigation(signal),
  });
  const navigationItems = navigation.data?.items ?? [];
  const flatNavigation = flattenNavigation(navigationItems);
  const activeNavigation = flatNavigation.find((item) => navigationPath(item.routeKey) === location.pathname);
  const activeGroup = navigationItems.find(item => item.children.some(child => navigationPath(child.routeKey) === location.pathname));
  const activeSection = openGroup ?? activeGroup?.key;
  const [detail, setDetail] = useState(false);
  const active =
    activeNavigation?.label ?? (location.pathname === "/"
      ? "Dashboard"
      : (screens.find((screen) => screen.path === location.pathname)?.title ??
        {
          "/akses": "Matriks hak akses",
          "/pengaturan/pengguna": "Daftar pengguna",
          "/pengaturan/audit": "Pusat audit",
          "/profil": "Profil saya",
          "/perencanaan/kalkulasi-menu": "Kalkulasi Menu",
          "/keuangan/fondasi": "Pengaturan Keuangan",
          "/keuangan/kategori-pengeluaran": "Kategori pengeluaran",
          "/keuangan/top-up": "Penerimaan dana",
          "/keuangan/payment": "Pembayaran kewajiban",
          "/keuangan/absensi": "Absensi harian",
          "/keuangan/mapping-het": "Pemetaan Bahan–HET",
          "/keuangan/review-food-cost": "Pemeriksaan biaya menu",
          "/gudang/stok-opname": "Stok opname",
          "/monitoring/kesiapan": "Kesiapan operasional",
          "/monitoring/notifikasi": "Notifikasi",
          "/monitoring/kualitas-data": "Pusat kualitas data",
          "/monitoring/stok": "Stok & FEFO",
          "/monitoring/tutup-hari": "Penutupan hari",
          "/monitoring/laporan": "Laporan operasional",
          "/monitoring/pemasok": "Evaluasi pemasok",
        }[location.pathname] ??
        "SCM"));

  useEffect(() => {
    if (previousPath.current === location.pathname) return;
    if (navigationType === 'PUSH') window.scrollTo(0, 0);
    previousPath.current = location.pathname;
    setOpenGroup(null);
    setSearchOpen(false);
    setMobileOpen(false);
  }, [location.pathname, navigationType]);

  useEffect(() => {
    if (!navigation.isSuccess || searchOpen || accountOpen) return;
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k' || event.defaultPrevented || event.isComposing) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      event.preventDefault();
      setSearchOpen(true);
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [navigation.isSuccess, searchOpen, accountOpen]);

  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 820px)");
    if (!media) return;
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      if (!searchOpen && !wasMobileOpen.current) sidebar.current?.querySelector<HTMLElement>("nav a, nav button")?.focus();
      const closeWithEscape = (event: KeyboardEvent) => {
        if (event.key === "Escape" && !searchOpen) setMobileOpen(false);
      };
      document.addEventListener("keydown", closeWithEscape);
      wasMobileOpen.current = true;
      return () => document.removeEventListener("keydown", closeWithEscape);
    }
    if (wasMobileOpen.current) mobileMenuButton.current?.focus();
    wasMobileOpen.current = false;
  }, [mobileOpen, searchOpen]);

  useEffect(() => {
    if (!sidebar.current) return;
    (sidebar.current as HTMLElement & { inert: boolean }).inert =
      isMobile && !mobileOpen;
  }, [isMobile, mobileOpen]);

  useEffect(() => {
    if (!accountOpen) return;
    accountPopover.current?.querySelector<HTMLElement>("a, button")?.focus();
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (
        event instanceof MouseEvent &&
        event.target instanceof Node &&
        (accountPopover.current?.contains(event.target) ||
          accountTrigger.current?.contains(event.target))
      )
        return;
      setAccountOpen(false);
      queueMicrotask(() => accountTrigger.current?.focus());
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [accountOpen]);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await authApi.logout();
    } catch {
      /* Always clear a shared device locally. */
    }
    queryClient.clear();
    navigate("/login", { replace: true });
    window.setTimeout(clear, 0);
  }

  return (
    <div
      className={`app-shell ${collapsed && !isMobile ? "sidebar-collapsed" : ""} ${mobileOpen ? "mobile-menu-open" : ""}`}
    >
      <button
        className="menu-scrim"
        tabIndex={-1}
        aria-label="Tutup menu"
        onClick={() => setMobileOpen(false)}
      />
      <aside
        ref={sidebar}
        id="app-sidebar"
        className="sidebar"
        aria-hidden={isMobile && !mobileOpen ? true : undefined}
      >
        <div className="sidebar-brand">
          <div className="brand-symbol" aria-hidden="true">
            <svg viewBox="0 0 32 32" focusable="false">
              <rect x="5" y="5" width="9" height="9" rx="2.5" />
              <rect x="18" y="5" width="9" height="9" rx="2.5" />
              <rect x="5" y="18" width="9" height="9" rx="2.5" />
              <path d="M18 22.5h9M22.5 18v9" />
            </svg>
          </div>
          <div className="brand-copy">
            <strong>SCM SPPG</strong>
            <small>Rantai pasok dapur</small>
          </div>
          <button
            className="collapse-button"
            aria-label={collapsed ? "Perluas menu" : "Ciutkan menu"}
            title={collapsed ? "Perluas menu" : "Ciutkan menu"}
            onClick={() => setCollapsed(!collapsed)}
          >
            <span aria-hidden="true">‹</span>
          </button>
        </div>
        <div className="sidebar-context">
          <span>{user.name.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{user.name}</strong>
            <small>{roleLabel(user.role)}</small>
          </div>
        </div>
        {navigation.isSuccess && <button type="button" className="sidebar-search" aria-label="Cari menu" aria-keyshortcuts="Control+k Meta+k" title="Cari menu (Ctrl+K / ⌘K)" onClick={() => setSearchOpen(true)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg>
          <span>Cari menu</span><kbd>Ctrl K</kbd>
        </button>}
        <nav className="sidebar-nav" aria-label="Navigasi utama" onFocus={event => {
          if (collapsed) event.target.style.setProperty('--tip-top', `${event.target.getBoundingClientRect().top}px`);
        }} onMouseOver={event => {
          if (collapsed && event.target instanceof Element) {
            const control = event.target.closest<HTMLElement>('[title]');
            control?.style.setProperty('--tip-top', `${control.getBoundingClientRect().top}px`);
          }
        }}>
          {navigation.isLoading && <p className="sidebar-nav-state">Memuat menu...</p>}
          {navigation.isError && <div className="sidebar-nav-state" role="alert"><span>Menu belum dapat dimuat.</span><button type="button" onClick={() => void navigation.refetch()}>Coba lagi</button></div>}
          {navigation.isSuccess && navigationItems.filter((item) => item.placement === 'MAIN').length === 0 && <p className="sidebar-nav-state">Belum ada menu yang ditugaskan untuk peran Anda.</p>}
          {navigationItems.filter((item) => item.placement === 'MAIN').map((item) => {
            const path = navigationPath(item.routeKey);
            if (path) return <NavLink end={path === '/'} to={path} className={path === '/' ? 'nav-dashboard' : undefined} title={item.label} key={item.key} onClick={() => setMobileOpen(false)}><span className="nav-mark" aria-hidden="true"><NavIcon name={navIcon(item.iconKey)} /></span><span>{item.label}</span></NavLink>;
            const entries = item.children.flatMap((child) => navigationPath(child.routeKey) ? [child] : []);
            if (!entries.length) return null;
            const isActive = entries.some((entry) => location.pathname === navigationPath(entry.routeKey));
            const isOpen = activeSection === item.key && (!collapsed || isMobile);
            return (
              <div className={`nav-group ${isOpen ? "open" : ""} ${isActive ? 'current-group' : ''}`} key={item.key}>
                <button
                  aria-expanded={isOpen}
                  aria-label={item.label}
                  aria-current={isActive && !isOpen ? 'location' : undefined}
                  onClick={() => { if (collapsed && !isMobile) setCollapsed(false); setOpenGroup(isOpen && (!collapsed || isMobile) ? '' : item.key); }}
                  title={item.label}
                >
                  <span className="nav-mark" aria-hidden="true">
                    <NavIcon name={navIcon(item.iconKey)} />
                  </span>
                  <span>{item.label}</span>
                  <i aria-hidden="true">›</i>
                </button>
                <div className="nav-children" hidden={!isOpen}>
                  {entries.map((entry) => (
                    <NavLink
                      to={navigationPath(entry.routeKey)!}
                      key={entry.key}
                      onClick={() => { setMobileOpen(false); setOpenGroup(null); }}
                    >
                      {entry.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          {navigationItems.filter((item) => item.placement === 'FOOTER' && navigationPath(item.routeKey)).map((item) => <NavLink
            className="sidebar-user"
            to={navigationPath(item.routeKey)!}
            key={item.key}
            onClick={() => setMobileOpen(false)}
            title={item.label}
          >
            <NavIcon name={navIcon(item.iconKey)} />
            <span>{item.label}</span>
          </NavLink>)}
          <NavLink
            className="sidebar-user"
            to="/profil"
            onClick={() => setMobileOpen(false)}
            title="Profil saya"
          >
            <NavIcon name="access" />
            <span>Profil saya</span>
          </NavLink>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button
            ref={mobileMenuButton}
            className="mobile-menu"
            aria-label="Buka menu"
            aria-expanded={mobileOpen}
            aria-controls="app-sidebar"
            onClick={() => setMobileOpen(true)}
          >
            <span className="menu-bars" aria-hidden="true"><i /><i /><i /></span>
          </button>
          <div>
            <span className="breadcrumb"><span>{activeGroup?.label ?? 'SCM SPPG'}</span><i aria-hidden="true">›</i><span>{active}</span>{detail && <><i aria-hidden="true">›</i><span>Detail</span></>}</span>
            <strong>{active}</strong>
          </div>
          <div className="topbar-actions">
            <SystemStatusIndicator
              status={systemStatus.status}
              checkedAt={systemStatus.checkedAt}
            />
            {canOpenDashboard && (
              <NavLink
                className="notification-link toolbar-icon-action"
                to="/monitoring/notifikasi"
                aria-label={`${notifications.data?.belumDibaca ?? 0} notifikasi belum dibaca`}
                title="Buka pusat notifikasi"
              >
                <NavIcon name="notification" />
                {Boolean(notifications.data?.belumDibaca) && (
                  <b>{notifications.data!.belumDibaca}</b>
                )}
              </NavLink>
            )}
            {fieldModeEnabled && <NavLink
              className="field-link toolbar-icon-action"
              to="/field"
              aria-label="Buka mode lapangan"
              title="Buka mode lapangan"
            >
              <NavIcon name="field" />
            </NavLink>}
            <div className="account-control">
              <button
                ref={accountTrigger}
                type="button"
                className="account-trigger"
                aria-haspopup="dialog"
                aria-expanded={accountOpen}
                aria-controls="account-popover"
                title="Buka menu akun"
                onClick={() => setAccountOpen((open) => !open)}
              >
                <span className="account-avatar" aria-hidden="true">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="account-copy">
                  <strong>{user.name}</strong>
                  {' '}
                  <small>{roleLabel(user.role)}</small>
                </span>
                <span className="account-chevron" aria-hidden="true">
                  ⌄
                </span>
              </button>
              {accountOpen && (
                <div
                  ref={accountPopover}
                  id="account-popover"
                  className="account-popover"
                  role="dialog"
                  aria-label="Menu akun"
                >
                  <div className="account-popover-identity">
                    <span aria-hidden="true">
                      {user.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <strong>{user.name}</strong>
                      <small>{roleLabel(user.role)}</small>
                    </div>
                  </div>
                  <NavLink to="/profil" onClick={() => setAccountOpen(false)}>
                    <NavIcon name="access" />
                    <span>
                      <strong>Profil saya</strong>
                      <small>Lihat profil dan ubah kata sandi</small>
                    </span>
                  </NavLink>
                  <div className="account-separator" />
                  <button
                    type="button"
                    className="account-logout"
                    disabled={loggingOut}
                    onClick={() => void logout()}
                  >
                    <NavIcon name="logout" />
                    <span>
                      <strong>
                        {loggingOut ? "Sedang logout..." : "Logout"}
                      </strong>
                      <small>Keluar dari perangkat ini</small>
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="workspace-content" tabIndex={-1}>
          <Suspense fallback={<RouteContentFallback />}>
            <div className="route-content-enter" key={location.pathname}>
              <Outlet context={setDetail} />
            </div>
          </Suspense>
        </main>
      </div>
      {searchOpen && <MenuSearch items={navigationItems} onClose={() => setSearchOpen(false)} onSelect={path => {
        setSearchOpen(false); setMobileOpen(false); setOpenGroup(null);
        if (path !== location.pathname) navigate(path);
        requestAnimationFrame(() => document.querySelector<HTMLElement>('.workspace-content')?.focus({preventScroll:true}));
      }} />}
    </div>
  );
}

const systemStatusCopy: Record<SystemStatus, string> = {
  MEMERIKSA: 'Memeriksa koneksi',
  TERSEDIA: 'Sistem tersedia',
  OFFLINE: 'Tidak ada jaringan',
  GANGGUAN: 'Sistem bermasalah',
};

function SystemStatusIndicator({
  status,
  checkedAt,
}: {
  status: SystemStatus;
  checkedAt?: string;
}) {
  const checkedLabel = checkedAt
    ? new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }).format(new Date(checkedAt))
    : undefined;
  return (
    <span
      className={`network-status status-${status.toLowerCase()}`}
      role="status"
      aria-live="polite"
      title={checkedLabel ? `Terakhir diperiksa ${checkedLabel} WIB` : undefined}
    >
      <i aria-hidden="true" />
      {systemStatusCopy[status]}
    </span>
  );
}

function NavIcon({ name }: { name: NavIconName }) {
  const paths: Record<NavIconName, ReactNode> = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    database: (
      <>
        <ellipse cx="12" cy="5" rx="8" ry="3" />
        <path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" />
      </>
    ),
    access: (
      <>
        <circle cx="8" cy="8" r="3" />
        <path d="M2.5 20a5.5 5.5 0 0 1 11 0M16 11l2 2 4-4M17 4h4v4" />
      </>
    ),
    planning: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 3v4M17 3v4M3 10h18M8 14h3M8 17h7" />
      </>
    ),
    procurement: (
      <>
        <path d="M3 4h2l2.2 10.2a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 1.9-1.4L21 8H6" />
        <circle cx="10" cy="20" r="1.5" />
        <circle cx="18" cy="20" r="1.5" />
      </>
    ),
    warehouse: (
      <>
        <path d="M3 10l9-6 9 6v11H3zM3 10h18M8 21v-7h8v7" />
      </>
    ),
    production: (
      <>
        <path d="M4 21V10l6 3V8l6 3V5h4v16zM8 17h1M13 17h1M18 17h1" />
      </>
    ),
    distribution: (
      <>
        <path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z" />
        <circle cx="7" cy="19" r="2" />
        <circle cx="18" cy="19" r="2" />
      </>
    ),
    finance: (
      <>
        <rect x="3" y="6" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h3M15 15h2M7 3h10" />
      </>
    ),
    monitoring: (
      <>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" />
      </>
    ),
    notification: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
    field: (
      <>
        <path d="M12 21s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12Z" />
        <circle cx="12" cy="9" r="2.5" />
      </>
    ),
    logout: (
      <>
        <path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M14 8l4 4-4 4M18 12H8" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
