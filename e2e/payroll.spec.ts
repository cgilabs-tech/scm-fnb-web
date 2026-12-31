import { expect, test, type Page } from '@playwright/test';
import { chooseOption } from './choose-option';

const batchId = '10000000-0000-4000-8000-000000000001';
const employeeId = '20000000-0000-4000-8000-000000000001';
const assignmentId = '30000000-0000-4000-8000-000000000001';
const itemId = '40000000-0000-4000-8000-000000000001';
const today = '2026-10-31';
const financialProfileId = 'a0000000-0000-4000-8000-000000000001';
const syntheticAccount = '998877665544';

function financialProfile(status: 'DIAJUKAN' | 'AKTIF') {
  return {
    id: financialProfileId, employeeId, bankCode: 'UJI', bankName: 'Bank Browser Sintetis', maskedAccount: '****5544', hasValue: true,
    effectiveFrom: '2026-10-01', status, retentionPolicyVersion: status === 'AKTIF' ? 1 : undefined,
    retentionYears: status === 'AKTIF' ? 7 : undefined, createdBy: 'pk-browser', createdAt: '2026-10-31T01:00:00.000Z',
  };
}

async function installFinancialProfileApi(page: Page, mode: 'maker' | 'checker') {
  const requests: Array<{ path: string; method: string; headers: Record<string, string>; body: unknown }> = [];
  const employee = { id: employeeId, nama: 'Pegawai Rekening Sintetis', tugas: 'Petugas Rekening', gajiRupiah: 100000, status: 'AKTIF', version: 1 };
  let profile = mode === 'checker' ? financialProfile('DIAJUKAN') : undefined;
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(); const url = new URL(request.url()); const method = request.method();
    if (url.pathname.endsWith('/auth/login')) {
      const checker = mode === 'checker';
      await route.fulfill({ json: { accessToken: `financial-${mode}-token`, user: { id: checker ? 'ks-browser' : 'pk-browser', name: checker ? 'KS Browser' : 'PK Browser', username: checker ? 'ks.browser' : 'pk.browser', role: checker ? 'KS' : 'PK', permissions: { dashboard: ['V'], pegawai: ['V'], profilKeuanganPayroll: checker ? ['V', 'K'] : ['V', 'I', 'U'], ...(checker ? { profilKeuanganReveal: ['V'] } : {}) } } } }); return;
    }
    if (url.pathname.endsWith('/master/pegawai')) { await route.fulfill({ json: { items: [employee], total: 1, limit: 10, offset: 0 } }); return; }
    if (url.pathname.endsWith(`/keuangan/payroll/profil-keuangan/pegawai/${employeeId}`) && method === 'POST') {
      requests.push({ path: url.pathname, method, headers: request.headers(), body: request.postDataJSON() }); profile = financialProfile('DIAJUKAN');
      await route.fulfill({ status: 201, json: profile }); return;
    }
    if (url.pathname.endsWith(`/keuangan/payroll/profil-keuangan/${financialProfileId}/setujui`) && method === 'POST') {
      requests.push({ path: url.pathname, method, headers: request.headers(), body: request.postDataJSON() }); profile = financialProfile('AKTIF');
      await route.fulfill({ status: 201, json: profile }); return;
    }
    if (url.pathname.endsWith('/keuangan/payroll/profil-keuangan/step-up') && method === 'POST') {
      requests.push({ path: url.pathname, method, headers: request.headers(), body: request.postDataJSON() });
      await route.fulfill({ status: 201, json: { proof: 'financial-proof-once', expiresIn: 300 } }); return;
    }
    if (url.pathname.endsWith(`/keuangan/payroll/profil-keuangan/pegawai/${employeeId}/reveal`) && method === 'POST') {
      requests.push({ path: url.pathname, method, headers: request.headers(), body: request.postDataJSON() });
      await route.fulfill({ status: 201, headers: { 'cache-control': 'private, no-store' }, json: { bankCode: 'UJI', bankName: 'Bank Browser Sintetis', accountNumber: syntheticAccount, expiresIn: 60 } }); return;
    }
    if (url.pathname.endsWith(`/keuangan/payroll/profil-keuangan/pegawai/${employeeId}`)) { await route.fulfill({ headers: { 'cache-control': 'private, no-store' }, json: profile ? [profile] : [] }); return; }
    if (url.pathname.includes('/monitoring/')) { await route.fulfill({ json: {} }); return; }
    await route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
  });
  return requests;
}

async function openFinancialProfile(page: Page, username: string) {
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill(username); await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('Demo-Scm-2026!'); await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await page.evaluate(() => { window.history.pushState({}, '', '/master/pegawai'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.getByRole('heading', { name: 'Data pegawai' })).toBeVisible();
  await page.getByRole('button', { name: 'Buka aksi untuk Pegawai Rekening Sintetis' }).click();
  await page.getByRole('menuitem', { name: 'Kelola rekening penggajian' }).click();
  return page.getByRole('dialog', { name: 'Rekening penggajian Pegawai Rekening Sintetis' });
}

async function installSyntheticApi(page: Page) {
  const requests: Array<{ path: string; method: string; headers: Record<string, string>; body: unknown }> = [];
  const employee = { id: employeeId, nama: 'Pegawai Browser Sintetis', posisi: 'Petugas Browser', gajiRupiah: 100000, status: 'AKTIF' };
  const assignment = { id: assignmentId, employeeId, effectiveFrom: '2026-10-01', effectiveUntil: today, status: 'AKTIF' };
  let batch: Record<string, unknown> | undefined;
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(); const url = new URL(request.url()); const method = request.method();
    if (url.pathname.endsWith('/auth/login')) {
      await route.fulfill({ json: { accessToken: 'payroll-browser-token', user: { id: 'pk-browser', name: 'PK Browser', username: 'pk.browser', role: 'PK', permissions: { dashboard: ['V'], payroll: ['V', 'I', 'U'], pegawai: ['V'] } } } }); return;
    }
    if (url.pathname.endsWith('/master/pegawai')) { await route.fulfill({ json: { items: [employee], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/payroll/penugasan-pj')) { await route.fulfill({ json: { items: [assignment], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith(`/keuangan/payroll/${batchId}/event`)) { await route.fulfill({ json: [{ id: '50000000-0000-4000-8000-000000000001', sequence: 1, action: 'BUAT', actorId: 'pk-browser', reason: 'Payroll browser sintetis', occurredAt: '2026-10-31T01:00:00.000Z' }] }); return; }
    if (url.pathname.endsWith('/keuangan/payroll') && method === 'POST') {
      const body = request.postDataJSON(); requests.push({ path: url.pathname, method, headers: request.headers(), body });
      const input = body.items[0];
      batch = {
        id: batchId, periodStart: body.periodStart, periodEnd: body.periodEnd, name: body.name, reason: body.reason, status: 'DRAFT', revision: 1, itemRevision: 1, createdBy: 'pk-browser', createdAt: '2026-10-31T01:00:00.000Z', updatedAt: '2026-10-31T01:00:00.000Z',
        setting: { id: '60000000-0000-4000-8000-000000000001', version: 1, frequency: 'MINGGUAN', slipTrigger: 'SETELAH_VERIFIKASI' },
        totals: { employeeCount: 1, grossRupiah: 2200000, totalDeductionRupiah: 175000, netRupiah: 2025000 },
        items: [{ id: itemId, rootRevision: 1, sequence: 1, employeeId, employeeName: employee.nama, employeePosition: employee.posisi, dailyWageRupiah: input.dailyWageRupiah, attendanceDays: input.attendanceDays, attendanceSource: 'MANUAL', attendanceWageRupiah: 2000000, pjAllowanceRupiah: input.pjAllowanceRupiah, pjAssignmentId: input.pjAssignmentId, grossRupiah: 2200000, pph21DeductionRupiah: input.pph21DeductionRupiah, bpjsHealthDeductionRupiah: input.bpjsHealthDeductionRupiah, bpjsEmploymentDeductionRupiah: input.bpjsEmploymentDeductionRupiah, totalDeductionRupiah: 175000, netRupiah: 2025000 }],
      };
      await route.fulfill({ status: 201, json: batch }); return;
    }
    if (url.pathname.endsWith(`/keuangan/payroll/${batchId}/ajukan`) && method === 'POST') {
      requests.push({ path: url.pathname, method, headers: request.headers(), body: request.postDataJSON() }); batch = { ...batch, status: 'DIAJUKAN', revision: 2, submittedBy: 'pk-browser', submittedAt: '2026-10-31T02:00:00.000Z' };
      await route.fulfill({ status: 201, json: batch }); return;
    }
    if (url.pathname.endsWith('/keuangan/payroll')) { await route.fulfill({ json: { items: batch ? [batch] : [], total: batch ? 1 : 0, limit: 10, offset: 0 } }); return; }
    if (url.pathname.includes('/monitoring/')) { await route.fulfill({ json: {} }); return; }
    await route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
  });
  return requests;
}

async function installCorrectionSyntheticApi(page: Page) {
  const requests: Array<{ path: string; method: string; headers: Record<string, string>; body: unknown }> = [];
  const employee = { id: employeeId, nama: 'Pegawai Koreksi Sintetis', posisi: 'Petugas Koreksi', gajiRupiah: 100000, status: 'AKTIF' };
  const assignment = { id: assignmentId, employeeId, effectiveFrom: '2026-10-01', effectiveUntil: today, status: 'AKTIF' };
  const item = { id: itemId, rootRevision: 1, sequence: 1, employeeId, employeeName: employee.nama, employeePosition: employee.posisi, dailyWageRupiah: 100000, attendanceDays: 20, attendanceSource: 'MANUAL', attendanceWageRupiah: 2000000, pjAllowanceRupiah: 200000, pjAssignmentId: assignmentId, grossRupiah: 2200000, pph21DeductionRupiah: 100000, bpjsHealthDeductionRupiah: 50000, bpjsEmploymentDeductionRupiah: 25000, totalDeductionRupiah: 175000, netRupiah: 2025000 };
  const batch = { id: batchId, periodStart: '2026-10-01', periodEnd: today, name: 'Payroll Final Browser', reason: 'Final sintetis', status: 'DIVERIFIKASI', revision: 3, itemRevision: 1, createdBy: 'pk-browser', submittedBy: 'pk-browser', finalizedBy: 'ks-browser', finalizedAt: '2026-10-31T02:00:00.000Z', finalFingerprint: 'a'.repeat(64), createdAt: '2026-10-31T01:00:00.000Z', updatedAt: '2026-10-31T02:00:00.000Z', setting: { id: '60000000-0000-4000-8000-000000000001', version: 1, frequency: 'MINGGUAN', slipTrigger: 'SETELAH_VERIFIKASI' }, totals: { employeeCount: 1, grossRupiah: 2200000, totalDeductionRupiah: 175000, netRupiah: 2025000 }, items: [item] };
  let correction: Record<string, unknown> | undefined;
  let slip: Record<string, unknown> | undefined;
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(); const url = new URL(request.url()); const method = request.method();
    if (url.pathname.endsWith('/auth/login')) { await route.fulfill({ json: { accessToken: 'payroll-correction-token', user: { id: 'pk-browser', name: 'PK Browser', username: 'pk.browser', role: 'PK', permissions: { dashboard: ['V'], payroll: ['V', 'I', 'U'], pegawai: ['V'] } } } }); return; }
    if (url.pathname.endsWith('/master/pegawai')) { await route.fulfill({ json: { items: [employee], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/payroll/penugasan-pj')) { await route.fulfill({ json: { items: [assignment], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith(`/keuangan/payroll/${batchId}/event`)) { await route.fulfill({ json: [{ id: '50000000-0000-4000-8000-000000000001', sequence: 1, action: 'VERIFIKASI', actorId: 'ks-browser', reason: 'Final sintetis', occurredAt: '2026-10-31T02:00:00.000Z' }] }); return; }
    if (url.pathname.endsWith(`/keuangan/payroll/${batchId}/slip/readiness`)) { await route.fulfill({ json: { ready: true, trigger: 'SETELAH_VERIFIKASI', finalSourceAvailable: true, paymentFinal: false, templateAvailable: true, blockers: [], sourceFingerprint: batch.finalFingerprint, template: { id: '61000000-0000-4000-8000-000000000001', version: 1, organizationName: 'Organisasi Browser Sintetis', documentTitle: 'Slip Payroll', footer: 'Footer sintetis', effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 3, reason: 'Template sintetis', createdBy: 'pk-browser', createdAt: '2026-10-30T01:00:00.000Z', updatedAt: '2026-10-30T02:00:00.000Z' } } }); return; }
    if (url.pathname.endsWith(`/keuangan/payroll/${batchId}/slip/terbitkan`) && method === 'POST') {
      const body = request.postDataJSON(); requests.push({ path: url.pathname, method, headers: request.headers(), body });
      slip = { id: '62000000-0000-4000-8000-000000000001', batchId, employeeId, employeeName: employee.nama, sourceFingerprint: batch.finalFingerprint, templateId: '61000000-0000-4000-8000-000000000001', templateVersion: 1, version: 1, kind: 'TERBITAN_AWAL', paymentStatus: 'BELUM_DIBAYAR', sourceSnapshotSha256: 'b'.repeat(64), documentSha256: 'c'.repeat(64), documentSize: 2048, issuedBy: 'pk-browser', issuedAt: '2026-10-31T04:00:00.000Z', currentSource: true };
      await route.fulfill({ status: 201, json: slip }); return;
    }
    if (url.pathname.endsWith(`/keuangan/payroll/${batchId}/slip`)) { await route.fulfill({ json: { items: slip ? [slip] : [], total: slip ? 1 : 0, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith(`/keuangan/payroll/${batchId}/koreksi`) && method === 'POST') {
      const body = request.postDataJSON(); requests.push({ path: url.pathname, method, headers: request.headers(), body });
      const afterItem = { ...item, id: '70000000-0000-4000-8000-000000000001', attendanceDays: body.items[0].attendanceDays, attendanceWageRupiah: 2100000, grossRupiah: 2300000, netRupiah: 2125000 };
      correction = { id: '80000000-0000-4000-8000-000000000001', batchId, sequence: 1, sourceFingerprint: batch.finalFingerprint, reason: body.reason, status: 'DRAFT', revision: 1, itemRevision: 1, createdBy: 'pk-browser', createdAt: '2026-10-31T03:00:00.000Z', updatedAt: '2026-10-31T03:00:00.000Z', before: { totals: batch.totals, items: [item] }, after: { totals: { employeeCount: 1, grossRupiah: 2300000, totalDeductionRupiah: 175000, netRupiah: 2125000 }, items: [afterItem] }, delta: { employeeCount: 0, grossRupiah: 100000, totalDeductionRupiah: 0, netRupiah: 100000 }, itemDeltas: [{ employeeId, employeeName: employee.nama, change: 'DIUBAH', grossRupiah: 100000, totalDeductionRupiah: 0, netRupiah: 100000 }], gates: { ledgerPosted: false, paid: false, slipIssued: false } };
      await route.fulfill({ status: 201, json: correction }); return;
    }
    if (url.pathname.endsWith(`/keuangan/payroll/${batchId}/koreksi`)) { await route.fulfill({ json: { items: correction ? [correction] : [], total: correction ? 1 : 0, limit: 50, offset: 0 } }); return; }
    if (url.pathname.includes('/koreksi/') && url.pathname.endsWith('/event')) { await route.fulfill({ json: [{ id: '90000000-0000-4000-8000-000000000001', sequence: 1, action: 'BUAT', actorId: 'pk-browser', reason: 'Koreksi browser sintetis', occurredAt: '2026-10-31T03:00:00.000Z' }] }); return; }
    if (url.pathname.endsWith('/keuangan/payroll')) { await route.fulfill({ json: { items: [batch], total: 1, limit: 10, offset: 0 } }); return; }
    if (url.pathname.includes('/monitoring/')) { await route.fulfill({ json: {} }); return; }
    await route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
  });
  return requests;
}

test('maker membuat dan mengajukan payroll authoritative tanpa overflow desktop/tablet', async ({ page }) => {
  const requests = await installSyntheticApi(page);
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill('pk.browser'); await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('Demo-Scm-2026!'); await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await page.evaluate(() => { window.history.pushState({}, '', '/keuangan/payroll'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.getByRole('heading', { name: 'Penggajian per orang' })).toBeVisible(); await expect(page.getByText('Belum ada daftar penggajian')).toBeVisible();
  await page.getByRole('button', { name: 'Buat draf penggajian' }).click(); const form = page.getByRole('dialog', { name: 'Draf penggajian baru' });
  await expect(form.getByText('Memuat pegawai penggajian')).toBeHidden();
  await form.getByLabel('Periode mulai *').fill('2026-10-01'); await form.getByLabel('Periode selesai *').fill(today); await form.getByLabel('Nama daftar penggajian *').fill('Payroll Oktober Browser'); await form.getByLabel('Alasan / referensi *').fill('Payroll browser sintetis');
  await chooseOption(form, 'Pegawai *', /Pegawai Browser Sintetis/); await form.getByLabel('Gaji harian (Rp) *').fill('100000'); await chooseOption(form, 'Sumber absensi *', /Manual \/ impor lama/); await form.getByLabel('Jumlah hadir *').fill('20'); await form.getByLabel('Tunjangan PJ (Rp) *').fill('200000'); await chooseOption(form, 'Penugasan PJ efektif *', /2026-10-01/);
  await form.getByLabel('Potongan PPh 21 (Rp)').fill('100000'); await form.getByLabel('BPJS Kesehatan pekerja (Rp)').fill('50000'); await form.getByLabel('BPJS Ketenagakerjaan pekerja (Rp)').fill('25000');
  await expect(form.getByText(/jumlah bruto, potongan, dan neto tetap dihitung otomatis/)).toBeVisible(); await expect(form.getByText('Rp2.025.000')).toHaveCount(0);
  const modalDimensions = await form.evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(modalDimensions.document).toBeLessThanOrEqual(modalDimensions.visible + 1);
  await form.getByRole('button', { name: 'Simpan draf' }).click(); await expect(page.getByText('Payroll Oktober Browser')).toBeVisible(); await expect(page.getByText(/Rp\s*2\.025\.000/)).toBeVisible();
  await page.getByRole('button', { name: 'Detail' }).click(); const detail = page.getByRole('dialog', { name: 'Detail penggajian Payroll Oktober Browser' }); await expect(detail.getByText('Dasar perhitungan tersimpan')).toBeVisible(); await expect(detail.getByText('Pegawai Browser Sintetis')).toBeVisible(); await detail.getByRole('button', { name: 'Tutup detail' }).click();
  await page.getByRole('button', { name: 'Ajukan', exact: true }).click(); const action = page.getByRole('dialog', { name: 'Ajukan penggajian' }); await action.getByLabel('Alasan tindakan *').fill('Daftar masukan telah diperiksa'); await action.getByRole('button', { name: 'Ajukan penggajian' }).click();
  await expect(page.locator('.chip').getByText('Diajukan', { exact: true })).toBeVisible();
  expect(requests).toHaveLength(2); expect(requests[0].headers['idempotency-key']).toBeTruthy(); expect(requests[1].headers['if-match']).toBe('1'); expect(requests[1].headers['idempotency-key']).toBeTruthy();
  expect(requests[0].body).toMatchObject({ items: [{ dailyWageRupiah: 100000, attendanceDays: 20, pjAllowanceRupiah: 200000, pph21DeductionRupiah: 100000, bpjsHealthDeductionRupiah: 50000, bpjsEmploymentDeductionRupiah: 25000 }] });
  const dimensions = await page.locator('.workspace').evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(dimensions.document).toBeLessThanOrEqual(dimensions.visible + 1);
});

test('maker membuat koreksi append-only dan melihat delta backend tanpa overflow', async ({ page }) => {
  const requests = await installCorrectionSyntheticApi(page);
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill('pk.browser'); await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('Demo-Scm-2026!'); await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await page.evaluate(() => { window.history.pushState({}, '', '/keuangan/payroll'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await page.getByRole('button', { name: 'Detail' }).click(); const detail = page.getByRole('dialog', { name: 'Detail penggajian Payroll Final Browser' });
  await expect(detail.getByText('Koreksi pascafinal')).toBeVisible(); await detail.getByRole('button', { name: 'Buat koreksi' }).click();
  const form = page.getByRole('dialog', { name: 'Koreksi nominatif final' }); await expect(form.getByText(/Formulir tidak menghitung bruto/)).toBeVisible();
  await form.getByLabel('Alasan koreksi *').fill('Koreksi browser sintetis'); await form.getByLabel('Jumlah hadir *').fill('21'); await form.getByRole('button', { name: 'Simpan draf koreksi' }).click();
  await expect(detail.getByText('Koreksi #1')).toBeVisible(); await expect(detail.getByText(/\+Rp\s*100\.000/).first()).toBeVisible();
  await detail.getByRole('button', { name: 'Bandingkan' }).click(); const comparison = page.getByRole('dialog', { name: 'Detail koreksi 1' });
  await expect(comparison.getByText('Proses lanjutan')).toBeVisible(); await expect(comparison.getByText('Neto sebelum')).toBeVisible();
  expect(requests).toHaveLength(1); expect(requests[0].headers['idempotency-key']).toBeTruthy(); expect(requests[0].body).toMatchObject({ reason: 'Koreksi browser sintetis', items: [{ employeeId, attendanceDays: 21 }] });
  const comparisonDimensions = await comparison.evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(comparisonDimensions.document).toBeLessThanOrEqual(comparisonDimensions.visible + 1);
  const dimensions = await page.locator('.workspace').evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(dimensions.document).toBeLessThanOrEqual(dimensions.visible + 1);
});

test('maker menerbitkan slip dari readiness backend dengan label belum dibayar tanpa overflow', async ({ page }) => {
  const requests = await installCorrectionSyntheticApi(page);
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill('pk.browser'); await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('Demo-Scm-2026!'); await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await page.evaluate(() => { window.history.pushState({}, '', '/keuangan/payroll'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await page.getByRole('button', { name: 'Detail' }).click(); const detail = page.getByRole('dialog', { name: 'Detail penggajian Payroll Final Browser' });
  await expect(detail.getByText('Siap diterbitkan')).toBeVisible(); await expect(detail.getByText(/templat v1/)).toBeVisible();
  await detail.getByRole('button', { name: 'Terbitkan' }).click(); const issue = page.getByRole('dialog', { name: 'Terbitkan slip' });
  await expect(issue.getByText(/Belum dibayar/)).toBeVisible(); await issue.getByLabel('Alasan *').fill('Penerbitan slip browser sintetis'); await issue.getByRole('button', { name: 'Terbitkan' }).click();
  await expect(detail.getByText('v1 · TERBITAN AWAL')).toBeVisible(); await expect(detail.getByText('Belum Dibayar')).toBeVisible(); await expect(detail.getByText('cccccccccccc…')).toBeVisible();
  const request = requests.find((entry) => entry.path.endsWith('/slip/terbitkan')); expect(request?.headers['idempotency-key']).toBeTruthy(); expect(request?.body).toEqual({ employeeId, reason: 'Penerbitan slip browser sintetis' });
  const detailDimensions = await detail.evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(detailDimensions.document).toBeLessThanOrEqual(detailDimensions.visible + 1);
  const dimensions = await page.locator('.workspace').evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(dimensions.document).toBeLessThanOrEqual(dimensions.visible + 1);
});

test('maker mengajukan rekening payroll write-only dan hanya melihat hasil masked tanpa overflow', async ({ page }) => {
  const requests = await installFinancialProfileApi(page, 'maker');
  const dialog = await openFinancialProfile(page, 'pk.browser');
  await expect(dialog.getByText('Belum ada profil rekening penggajian untuk pegawai ini.')).toBeVisible();
  await dialog.getByLabel('Kode bank').fill('UJI'); await dialog.getByLabel('Nama bank').fill('Bank Browser Sintetis');
  await dialog.getByLabel('Berlaku mulai').fill('2026-10-01'); await dialog.getByLabel('Nomor rekening baru').fill(syntheticAccount);
  await dialog.getByLabel('Alasan penggantian').fill('Rekening browser sintetis'); await dialog.getByRole('button', { name: 'Ajukan rekening' }).click();
  await expect(dialog.getByText('****5544')).toBeVisible(); await expect(dialog.getByText(syntheticAccount)).toHaveCount(0);
  await expect(dialog.getByLabel('Nomor rekening baru')).toHaveValue('');
  expect(requests).toHaveLength(1); expect(requests[0].headers['idempotency-key']).toBeTruthy(); expect(requests[0].body).toMatchObject({ accountNumber: syntheticAccount, bankCode: 'UJI' });
  const dialogDimensions = await dialog.evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(dialogDimensions.document).toBeLessThanOrEqual(dialogDimensions.visible + 1);
  const dimensions = await page.locator('.workspace').evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(dimensions.document).toBeLessThanOrEqual(dimensions.visible + 1);
});

test('checker menyetujui dan reveal rekening sementara dibersihkan saat blur tanpa overflow', async ({ page }) => {
  const requests = await installFinancialProfileApi(page, 'checker');
  const dialog = await openFinancialProfile(page, 'ks.browser');
  await expect(dialog.getByText('****5544')).toBeVisible(); await dialog.getByRole('button', { name: 'Setujui' }).click();
  await dialog.getByLabel('Alasan keputusan').fill('Data rekening browser cocok'); await dialog.getByRole('button', { name: 'Konfirmasi' }).click();
  await expect(dialog.getByText(/Kebijakan v1/)).toBeVisible();
  await dialog.getByLabel('Kata sandi aktif').fill('Demo-Scm-2026!'); await dialog.getByLabel('Alasan melihat nomor penuh').fill('Verifikasi rekening browser');
  await dialog.getByRole('button', { name: 'Autentikasi dan lihat nomor' }).click(); await expect(dialog.getByText(syntheticAccount)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await expect(dialog.getByText(syntheticAccount)).toHaveCount(0);
  const approval = requests.find((entry) => entry.path.endsWith('/setujui')); const reveal = requests.find((entry) => entry.path.endsWith('/reveal'));
  expect(approval?.headers['idempotency-key']).toBeTruthy(); expect(approval?.body).toEqual({ reason: 'Data rekening browser cocok' });
  expect(reveal?.headers['x-step-up-proof']).toBe('financial-proof-once'); expect(reveal?.body).toEqual({ reason: 'Verifikasi rekening browser' });
  const dialogDimensions = await dialog.evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(dialogDimensions.document).toBeLessThanOrEqual(dialogDimensions.visible + 1);
});
