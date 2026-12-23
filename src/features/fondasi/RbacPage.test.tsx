import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RbacMatrix, RbacResource, RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { RbacPage } from './RbacPage';

const resources: RbacResource[] = ['master', 'resep', 'menu', 'pembelian', 'langsung', 'penerimaan', 'gudang', 'stokOpname', 'produksi', 'persiapanQc', 'sampel', 'distribusi', 'sisaPangan', 'keuangan', 'rab', 'dashboard', 'pembinaan', 'setting', 'pengguna', 'audit', 'pegawai', 'kategoriPengeluaran', 'kategoriPengeluaranKeputusan', 'aturanPembulatan', 'aturanPembulatanKeputusan', 'aturanKalkulasiFinance', 'identitasTerlindungi', 'identitasReveal', 'dokumenIdentitas', 'identitasRetensi', 'identitasKunci', 'profilKeuanganPayroll', 'profilKeuanganReveal', 'profilKeuanganRetensi', 'profilKeuanganKunci'];
const matrix = Object.fromEntries(resources.map((resource) => [resource, { KS: ['V'], PG: [], PK: [], GD: [], TM: [], AL: [], PY: resource === 'pengguna' ? ['V', 'U'] : ['V'] }])) as unknown as RbacMatrix;
const permissions = Object.fromEntries(resources.map((resource) => [resource, matrix[resource].PY])) as RolePermissions;
async function auditRow() {
  const label = await screen.findByText('Riwayat audit');
  const row = label.closest('tr');
  if (!row) throw new Error('Baris Riwayat audit tidak ditemukan');
  return within(row);
}

describe('RbacPage', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); useSession.getState().clear(); });

  it('loads persisted access and saves a managed change with its reason', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...matrix, audit: { ...matrix.audit, PG: ['V'] } }), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);
    const checkbox = (await auditRow()).getByLabelText('V Riwayat audit untuk Ahli Gizi');
    fireEvent.click(checkbox);
    fireEvent.change(screen.getByLabelText('Alasan perubahan'), { target: { value: 'Kebutuhan audit PG' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan hak akses' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const body = JSON.parse(String(fetchMock.mock.calls[2][1]?.body));
    expect(body).toEqual({ changes: [{ role: 'PG', resource: 'audit', permissions: ['V'] }], reason: 'Kebutuhan audit PG' });
  }, 30_000);

  it('saves lihat, input, dan verifikasi sebagai tiga capability tanpa kode IK', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    const updated = { ...matrix, audit: { ...matrix.audit, PG: ['V', 'I', 'K'] } } as RbacMatrix;
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(updated), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);

    const row = await auditRow();
    fireEvent.click(row.getByLabelText('V Riwayat audit untuk Ahli Gizi'));
    fireEvent.click(row.getByLabelText('I Riwayat audit untuk Ahli Gizi'));
    fireEvent.click(row.getByLabelText('K Riwayat audit untuk Ahli Gizi'));
    fireEvent.change(screen.getByLabelText('Alasan perubahan'), { target: { value: 'Input dan verifikasi audit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan hak akses' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      changes: [{ role: 'PG', resource: 'audit', permissions: ['V', 'I', 'K'] }],
      reason: 'Input dan verifikasi audit',
    });
  }, 30_000);

  it('shows a retryable error when the persisted matrix cannot be loaded', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ statusCode: 503, code: 'GALAT_INTERNAL', message: 'Layanan belum tersedia' }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);
    expect(await screen.findByText('Data belum dapat ditampilkan')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  });

  it('shows separate rows for rounding-rule configuration and decisions', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);
    expect(await screen.findByText('Aturan pembulatan keuangan')).toBeVisible();
    expect(screen.getByText('Keputusan aturan pembulatan')).toBeVisible();
  });

  it('menampilkan resource setting dengan nama Pengaturan dapur yang konsisten', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);

    expect(await screen.findByText('Pengaturan dapur')).toBeVisible();
    expect(screen.queryByText('Ambang internal')).not.toBeInTheDocument();
  });

  it('mengelompokkan area akses mengikuti urutan menu sidebar', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);

    const expectedGroups = ['Dashboard', 'Master data', 'Akses', 'Perencanaan', 'Pengadaan', 'Gudang', 'Produksi', 'Distribusi', 'Keuangan', 'Pemantauan', 'Pengaturan'];
    await screen.findByRole('rowgroup', { name: 'Dashboard' });
    expect(screen.getAllByRole('rowgroup').map((group) => group.getAttribute('aria-label')).filter(Boolean)).toEqual(expectedGroups);
    expect(within(screen.getByRole('rowgroup', { name: 'Akses' })).getByText('Pengguna & akses')).toBeVisible();
    expect(within(screen.getByRole('rowgroup', { name: 'Pengaturan' })).getByText('Pengaturan dapur')).toBeVisible();
    expect(within(screen.getByRole('rowgroup', { name: 'Pengaturan' })).getByText('Riwayat audit')).toBeVisible();
  });

  it('creates a dynamic role with no client-defined grants', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 'OP', nama: 'Operator Dapur', aktif: true }), { status: 201 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const { container } = render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);
    await waitFor(() => expect(container.querySelector<HTMLInputElement>('input[aria-label="Kode peran"]')).not.toBeNull());
    const codeInput = container.querySelector<HTMLInputElement>('input[aria-label="Kode peran"]');
    const nameInput = container.querySelector<HTMLInputElement>('input[aria-label="Nama peran"]');
    const submit = container.querySelector<HTMLButtonElement>('.role-create-actions button');
    if (!codeInput || !nameInput || !submit) throw new Error('Form role baru tidak tersedia');
    fireEvent.change(codeInput, { target: { value: 'op' } });
    fireEvent.change(nameInput, { target: { value: 'Operator Dapur' } });
    fireEvent.click(submit);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ code: 'OP', nama: 'Operator Dapur' });
  });

  it('allows a delegated manager to update another role but not its own role', async () => {
    const delegatedMatrix = Object.fromEntries(resources.map((resource) => [resource, {
      KS: resource === 'pengguna' ? ['V', 'U'] : ['V'], PG: [], PK: [], GD: [], TM: [], AL: [], PY: resource === 'pengguna' ? ['V', 'U'] : ['V'],
    }])) as unknown as RbacMatrix;
    const delegatedPermissions = Object.fromEntries(resources.map((resource) => [resource, delegatedMatrix[resource].KS])) as RolePermissions;
    useSession.getState().setSession('token', { id: 'head', name: 'Kepala SCM', username: 'sri.ks', role: 'KS', permissions: delegatedPermissions });
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(delegatedMatrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'KS', nama: 'Kepala SCM', aktif: true }, { code: 'PG', nama: 'Pengawas Gizi', aktif: true }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...delegatedMatrix, audit: { ...delegatedMatrix.audit, PG: ['V'] } }), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);

    const row = await auditRow();
    expect(row.getByLabelText('V Riwayat audit untuk Ahli Gizi')).toBeVisible();
    expect(row.getByLabelText('V Riwayat audit untuk Kepala SPPG')).toBeDisabled();
    expect(screen.queryByText('Buat peran baru')).not.toBeInTheDocument();
    fireEvent.click(row.getByLabelText('V Riwayat audit untuk Ahli Gizi'));
    fireEvent.change(screen.getByLabelText('Alasan perubahan'), { target: { value: 'Kebutuhan audit PG' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan hak akses' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ changes: [{ role: 'PG', resource: 'audit', permissions: ['V'] }], reason: 'Kebutuhan audit PG' });
  }, 30_000);

  it('mengatur assignment sidebar per role dan menandai menu tanpa izin lihat', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    const navigation = {
      role: 'PG', revision: 3, items: [
        { key: 'group.planning', label: 'Perencanaan', placement: 'MAIN', sortOrder: 10, children: [
          { key: 'planning.menu', label: 'Menu', routeKey: 'planning.menu', placement: 'MAIN', sortOrder: 10, assigned: true, eligible: true, requiredResources: ['menu'], children: [] },
          { key: 'planning.recipe', label: 'Resep', routeKey: 'planning.recipe', placement: 'MAIN', sortOrder: 20, assigned: false, eligible: false, requiredResources: ['resep'], children: [] },
        ] },
      ],
    };
    const updated = { ...navigation, revision: 4, items: [{ ...navigation.items[0], children: navigation.items[0].children.map((item) => item.key === 'planning.menu' ? { ...item, assigned: false } : item) }] };
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }, { code: 'PG', nama: 'Pengawas Gizi', aktif: true }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(navigation), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(updated), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);

    fireEvent.click(await screen.findByRole('tab', { name: 'Menu per role' }));
    const menu = await screen.findByRole('checkbox', { name: 'Menu' });
    expect(menu).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Resep' })).toBeDisabled();
    expect(screen.getByText('Belum memiliki izin Lihat')).toBeVisible();
    fireEvent.click(menu);
    fireEvent.change(screen.getByLabelText('Alasan perubahan menu'), { target: { value: 'Sederhanakan sidebar PG' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan menu role' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(new Headers(fetchMock.mock.calls[3][1]?.headers).get('If-Match')).toBe('3');
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toEqual({ navigationKeys: [], reason: 'Sederhanakan sidebar PG' });
  }, 30_000);

  it('mengoperasikan tab pengaturan akses dengan keyboard', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }, { code: 'PG', nama: 'Pengawas Gizi', aktif: true }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ role: 'PG', revision: 1, items: [] }), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);

    const accessTab = await screen.findByRole('tab', { name: 'Hak akses aksi' });
    accessTab.focus();
    fireEvent.keyDown(accessTab, { key: 'ArrowRight' });
    const navigationTab = screen.getByRole('tab', { name: 'Menu per role' });
    expect(navigationTab).toHaveFocus();
    expect(navigationTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', navigationTab.id);
    fireEvent.keyDown(navigationTab, { key: 'Home' });
    expect(accessTab).toHaveFocus();
    expect(accessTab).toHaveAttribute('aria-selected', 'true');
  });
});
