import { expect, test, type Page } from '@playwright/test';

const employeeId = '20000000-0000-4000-8000-000000000001';
const attendanceId = '30000000-0000-4000-8000-000000000001';

async function installAttendanceApi(page: Page, role: 'PK' | 'KS') {
  const employee = { id: employeeId, nama: 'Pegawai Absensi Sintetis', posisi: 'Petugas Persiapan', status: 'AKTIF' };
  let record = {
    id: attendanceId, employeeId, employeeName: employee.nama, employeePosition: employee.posisi,
    attendanceDate: '2026-11-11', version: 1, revision: role === 'KS' ? 2 : 1,
    attendanceStatus: 'HADIR', workflowStatus: role === 'KS' ? 'DIAJUKAN' : 'DRAFT',
    clockIn: '07:00', clockOut: '15:00', reason: 'Kehadiran browser sintetis', createdBy: 'pk-browser',
    submittedBy: role === 'KS' ? 'pk-browser' : undefined, submittedAt: role === 'KS' ? '2026-11-11T01:00:00Z' : undefined,
    createdAt: '2026-11-11T00:00:00Z', updatedAt: '2026-11-11T01:00:00Z',
  };
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(); const url = new URL(request.url()); const method = request.method();
    if (url.pathname.endsWith('/auth/login')) {
      const checker = role === 'KS';
      await route.fulfill({ json: { accessToken: `attendance-${role}-token`, user: { id: checker ? 'ks-browser' : 'pk-browser', name: role, username: `${role.toLowerCase()}.browser`, role, permissions: { dashboard: ['V'], absensi: checker ? ['V', 'K'] : ['V', 'I', 'U'] } } } }); return;
    }
    if (url.pathname.endsWith('/master/pegawai')) { await route.fulfill({ json: { items: [employee], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/absensi/rekap')) { await route.fulfill({ json: { periodStart: '2026-11-01', periodEnd: '2026-11-30', items: [{ employeeId, employeeName: employee.nama, employeePosition: employee.posisi, presentDays: 1, permitDays: 0, sickDays: 0, absentDays: 0, verifiedDays: 1 }] } }); return; }
    if (url.pathname.endsWith(`/keuangan/absensi/${attendanceId}/verifikasi`) && method === 'POST') {
      record = { ...record, workflowStatus: 'DIVERIFIKASI', revision: 3 };
      await route.fulfill({ status: 201, json: record }); return;
    }
    if (url.pathname.endsWith('/keuangan/absensi')) { await route.fulfill({ json: { items: [record], total: 1, limit: 10, offset: 0 } }); return; }
    if (url.pathname.includes('/monitoring/')) { await route.fulfill({ json: {} }); return; }
    await route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
  });
}

async function loginAndOpen(page: Page, role: 'PK' | 'KS') {
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill(`${role.toLowerCase()}.browser`);
  await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('Demo-Scm-2026!');
  await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await page.evaluate(() => { window.history.pushState({}, '', '/keuangan/absensi'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.getByRole('heading', { name: 'Absensi per tanggal' })).toBeVisible();
}

test('PK melihat affordance draft absensi tanpa overflow responsif', async ({ page }) => {
  await installAttendanceApi(page, 'PK'); await loginAndOpen(page, 'PK');
  await expect(page.getByRole('button', { name: 'Catat absensi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ubah' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ajukan' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Batalkan' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Verifikasi' })).toHaveCount(0);
  const dimensions = await page.locator('.workspace').evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.visible + 1);
});

test('KS memverifikasi absensi diajukan tanpa affordance maker', async ({ page }) => {
  await installAttendanceApi(page, 'KS'); await loginAndOpen(page, 'KS');
  await expect(page.getByRole('button', { name: 'Catat absensi' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ubah' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Verifikasi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tolak' })).toBeVisible();
  await page.getByRole('button', { name: 'Verifikasi' }).click();
  const dialog = page.getByRole('dialog', { name: 'Verifikasi absensi' });
  await dialog.getByLabel('Alasan tindakan *').fill('Data browser telah diperiksa');
  await dialog.getByRole('button', { name: 'Verifikasi absensi' }).click();
  await expect(page.getByRole('row').getByText('Diverifikasi', { exact: true })).toBeVisible();
  const dimensions = await page.locator('.workspace').evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.visible + 1);
});
