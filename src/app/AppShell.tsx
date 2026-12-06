import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { apiRequest, authApi } from "../lib/api";
import {
  canView,
  canViewAny,
  financeFoundationPermissions,
  roleLabel,
} from "../lib/permissions";
import { queryClient, queryKeys } from "../lib/query-client";
import { useSession } from "../lib/session";
import { screens } from "../features/operations/registry";
import { useSystemStatus, type SystemStatus } from "../shared/useSystemStatus";
import { RouteContentFallback } from "../shared/RouteLoading";

const groups = [
  "Master data",
  "Akses (RBAC)",
  "Perencanaan",
  "Pengadaan",
  "Gudang",
  "Produksi",
  "Distribusi",
  "Keuangan",
  "Monitoring",
  "Pengaturan",
];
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
const groupIcons: Record<string, NavIconName> = {
  "Master data": "database",
  "Akses (RBAC)": "access",
  Perencanaan: "planning",
  Pengadaan: "procurement",
  Gudang: "warehouse",
  Produksi: "production",
  Distribusi: "distribution",
  Keuangan: "finance",
  Monitoring: "monitoring",
  Pengaturan: "settings",
};

export function AppShell() {
  const user = useSession((state) => state.user)!;
  const clear = useSession((state) => state.clear);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(
    () => window.matchMedia?.("(max-width: 820px)").matches ?? false,
  );
  const [openGroup, setOpenGroup] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const wasMobileOpen = useRef(false);
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const accountPopover = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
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
  const active =
    location.pathname === "/"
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
        "SCM");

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
      sidebar.current?.querySelector<HTMLElement>("nav a, nav button")?.focus();
      const closeWithEscape = (event: KeyboardEvent) => {
        if (event.key === "Escape") setMobileOpen(false);
      };
      document.addEventListener("keydown", closeWithEscape);
      wasMobileOpen.current = true;
      return () => document.removeEventListener("keydown", closeWithEscape);
    }
    if (wasMobileOpen.current) mobileMenuButton.current?.focus();
    wasMobileOpen.current = false;
  }, [mobileOpen]);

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
      className={`app-shell ${collapsed ? "sidebar-collapsed" : ""} ${mobileOpen ? "mobile-menu-open" : ""}`}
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
            <span>SC</span>
          </div>
          <div className="brand-copy">
            <strong>SCM</strong>
            <small>Operasional Dapur</small>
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
        <nav className="sidebar-nav" aria-label="Navigasi utama">
          {canView("dashboard", user.permissions) && (
            <NavLink
              end
              to="/"
              className="nav-dashboard"
              title="Dashboard"
              onClick={() => setMobileOpen(false)}
            >
              <span className="nav-mark" aria-hidden="true">
                <NavIcon name="dashboard" />
              </span>
              <span>Dashboard</span>
            </NavLink>
          )}
          {groups.map((group) => {
            const custom =
              group === "Akses (RBAC)"
                ? [
                    {
                      title: "Matriks hak akses",
                      path: "/akses",
                      permission: "users" as const,
                    },
                  ]
                : group === "Perencanaan"
                  ? [
                      {
                        title: "Kalkulasi Menu",
                        path: "/perencanaan/kalkulasi-menu",
                        permission: "menu" as const,
                      },
                    ]
                  : group === "Gudang"
                    ? [
                        {
                          title: "Stok opname",
                          path: "/gudang/stok-opname",
                          permission: "stockOpname" as const,
                        },
                      ]
                    : group === "Keuangan"
                      ? [
                          {
                            title: "Absensi harian",
                            path: "/keuangan/absensi",
                            permission: "attendance" as const,
                          },
                          {
                            title: "Pemetaan Bahan–HET",
                            path: "/keuangan/mapping-het",
                            permission: "mappingHet" as const,
                          },
                          {
                            title: "Pemeriksaan biaya menu",
                            path: "/keuangan/review-food-cost",
                            permission: "foodCostReview" as const,
                          },
                          {
                            title: "Kategori pengeluaran",
                            path: "/keuangan/kategori-pengeluaran",
                            permission: "expenseCategory" as const,
                          },
                          {
                            title: "Penerimaan dana",
                            path: "/keuangan/top-up",
                            permission: "financeTopUp" as const,
                          },
                          {
                            title: "Pembayaran kewajiban",
                            path: "/keuangan/payment",
                            permission: "financePayment" as const,
                          },
                          {
                            title: "Penggajian",
                            path: "/keuangan/payroll",
                            permission: "payroll" as const,
                          },
                        ]
                      : group === "Monitoring"
                        ? [
                            {
                              title: "Kesiapan operasional",
                              path: "/monitoring/kesiapan",
                              permission: "dashboard" as const,
                            },
                            {
                              title: "Notifikasi",
                              path: "/monitoring/notifikasi",
                              permission: "dashboard" as const,
                            },
                            {
                              title: "Kualitas data",
                              path: "/monitoring/kualitas-data",
                              permission: "dashboard" as const,
                            },
                            {
                              title: "Stok & FEFO",
                              path: "/monitoring/stok",
                              permission: "dashboard" as const,
                            },
                            {
                              title: "Penutupan hari",
                              path: "/monitoring/tutup-hari",
                              permission: "dashboard" as const,
                            },
                            {
                              title: "Laporan operasional",
                              path: "/monitoring/laporan",
                              permission: "dashboard" as const,
                            },
                            {
                              title: "Evaluasi pemasok",
                              path: "/monitoring/pemasok",
                              permission: "dashboard" as const,
                            },
                          ]
                        : group === "Pengaturan"
                          ? [
                              {
                                title: "Daftar pengguna",
                                path: "/pengaturan/pengguna",
                                permission: "users" as const,
                              },
                              {
                                title: "Pusat audit",
                                path: "/pengaturan/audit",
                                permission: "audit" as const,
                              },
                            ]
                          : [];
            const financeFoundation =
              group === "Keuangan" &&
              canViewAny(financeFoundationPermissions, user.permissions)
                ? [{ title: "Pengaturan Keuangan", path: "/keuangan/fondasi" }]
                : [];
            const entries = [
              ...financeFoundation,
              ...custom.filter((item) =>
                canView(item.permission, user.permissions),
              ),
              ...screens.filter(
                (screen) =>
                  screen.group === group &&
                  canView(screen.permission, user.permissions),
              ),
            ];
            if (!entries.length) return null;
            const isActive = entries.some(
              (entry) => location.pathname === entry.path,
            );
            const isOpen = openGroup === group || isActive;
            return (
              <div className={`nav-group ${isOpen ? "open" : ""}`} key={group}>
                <button
                  aria-expanded={isOpen}
                  onClick={() => setOpenGroup(openGroup === group ? "" : group)}
                  title={group}
                >
                  <span className="nav-mark" aria-hidden="true">
                    <NavIcon name={groupIcons[group]} />
                  </span>
                  <span>{group}</span>
                  <i aria-hidden="true">›</i>
                </button>
                <div className="nav-children">
                  {entries.map((entry) => (
                    <NavLink
                      to={entry.path}
                      key={entry.path}
                      onClick={() => setMobileOpen(false)}
                    >
                      {entry.title}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <NavLink
            className="sidebar-user"
            to="/field"
            onClick={() => setMobileOpen(false)}
            title="Mode lapangan"
          >
            <NavIcon name="field" />
            <span>Mode lapangan</span>
          </NavLink>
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
            ☰
          </button>
          <div>
            <span className="breadcrumb">SCM Pilot / {active}</span>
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
            <NavLink
              className="field-link toolbar-icon-action"
              to="/field"
              aria-label="Buka mode lapangan"
              title="Buka mode lapangan"
            >
              <NavIcon name="field" />
            </NavLink>
            <div className="account-control">
              <button
                ref={accountTrigger}
                type="button"
                className="account-trigger"
                aria-label={`Buka menu akun ${user.name}`}
                aria-haspopup="dialog"
                aria-expanded={accountOpen}
                aria-controls="account-popover"
                onClick={() => setAccountOpen((open) => !open)}
              >
                <span className="account-avatar" aria-hidden="true">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="account-copy">
                  <strong>{user.name}</strong>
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
        <main className="workspace-content">
          <Suspense fallback={<RouteContentFallback />}>
            <div className="route-content-enter" key={location.pathname}>
              <Outlet />
            </div>
          </Suspense>
        </main>
      </div>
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
