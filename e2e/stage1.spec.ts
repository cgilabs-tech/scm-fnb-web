import { test, expect, type Page } from '@playwright/test';

async function login(page: Page, username = 'sri.ks') {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Kata sandi' }).click();
  await page.getByLabel('Nama pengguna').fill(username);
  await page.getByLabel('Kata sandi').fill('Demo-Scm-2026!');
  await page.getByRole('button', { name: 'Masuk dengan aman' }).click();
  await expect(page).toHaveURL(/\/$/);
}

test('desktop login, dashboard drill-down, and deep link', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('heading', { name: 'Dashboard operasional' })).toBeVisible();
  await page.goto('/pengadaan/po?statusPenerimaan=BELUM');
  await expect(page.getByRole('heading', { name: 'Purchase order' })).toBeVisible();
  await expect(page.getByText('PO-SYN-2607-004')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Purchase order' })).toBeVisible();
});

test('receipt table keeps the Bahasa Indonesia API contract', async ({ page }) => {
  await login(page, 'rina.pg');
  await page.route('**/api/v1/gudang/penerimaan**', async (route) => {
    await route.fulfill({ json: { items: [{ id: '00000000-0000-4000-8000-000000000081', tanggal: '2026-07-14',
      nomorPo: 'PO-BROWSER-RECEIPT', jumlahItem: 1, statusPoSetelahPenerimaan: 'SEBAGIAN', statusQc: 'SELESAI',
      qcPassedQuantity: '5.000', qcRejectedQuantity: '1.000', recordStatus: 'DITERIMA', status: 'DITERIMA',
      poId: '00000000-0000-4000-8000-000000000082', jenis: 'PENERIMAAN_PO', poVersion: 2, version: 2 }],
      total: 1, limit: 10, offset: 0 } });
  });
  await page.goto('/gudang/penerimaan');
  await expect(page.getByRole('heading', { name: 'Penerimaan' })).toBeVisible();
  await expect(page.getByText('PO-BROWSER-RECEIPT')).toBeVisible();
  await expect(page.getByText('5.000', { exact: true })).toBeVisible();
  await expect(page.getByText('1.000', { exact: true })).toBeVisible();
});

test('role visibility denies finance to field assistant', async ({ page }) => {
  await login(page, 'lia.al');
  await page.goto('/keuangan/transaksi');
  await expect(page).toHaveURL(/tidak-diizinkan/);
  await expect(page.getByText('403')).toBeVisible();
});

test('owner can edit the persisted RBAC matrix', async ({ page }) => {
  await login(page, 'pemilik.py');
  await page.goto('/akses');
  await expect(page.getByRole('heading', { name: 'Matriks hak akses' })).toBeVisible();
  await expect(page.getByText('Dapat dikelola')).toBeVisible();
  await expect(page.getByLabel('Audit log untuk Pengawas Gizi')).toHaveValue('X');
  await expect(page.getByRole('button', { name: 'Simpan hak akses' })).toBeDisabled();
});

test('mobile field shell remains usable', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile');
  await login(page, 'budi.gd');
  await page.goto('/field');
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page.locator('nav')).toBeVisible();
});

test('offline conflict can be rebased in IndexedDB without losing photo', async ({ page }) => {
  await login(page, 'budi.gd');
  const ownerId = await page.evaluate(async () => (await import('/src/lib/session.ts')).useSession.getState().user!.id);
  await page.goto('/field');
  await expect(page.getByText('Staf Gudang')).toBeVisible();
  const result = await page.evaluate(async (ownerId) => {
    const { saveOutbox, savePhoto, getPhoto, listOutbox } = await import('/src/field/db.ts');
    const photoId = await savePhoto(new Blob(['photo'], { type: 'image/jpeg' }));
    await saveOutbox({ clientId: 'old-client', idempotencyKey: 'old-key', kind: 'penerimaan', endpoint: '/gudang/penerimaan', method: 'POST', payload: { items: [{ bahanId: 'b1', quantity: '5' }] }, photoIds: [photoId], dependencyIds: [], ownerId, status: 'KONFLIK', attempts: 1, createdAt: new Date().toISOString(), parentVersion: 2, latestServerState: { id: 'po1', version: 3, status: 'DISETUJUI', receiptProgress: [{ bahanId: 'b1', receivableQuantity: '3' }] } });
    return { photoId, hasPhoto: Boolean(await getPhoto(photoId)), count: (await listOutbox()).length };
  }, ownerId);
  expect(result.hasPhoto).toBe(true); expect(result.count).toBeGreaterThan(0);
  await page.goto('/field/antrian');
  const article = page.locator('article').filter({ hasText: 'penerimaan' });
  const rebaseButton = article.getByRole('button', { name: 'Revisi dari server' });
  await rebaseButton.click();
  await expect(rebaseButton).toBeHidden();
  const rebased = await page.evaluate(async () => {
    const { listOutbox, getPhoto } = await import('/src/field/db.ts');
    const items = await listOutbox(); const item = items.find((entry) => entry.kind === 'penerimaan');
    return { item, photoStillPresent: item ? Boolean(await getPhoto(item.photoIds[0])) : false };
  });
  expect(rebased.item?.clientId).not.toBe('old-client');
  expect(rebased.item?.idempotencyKey).not.toBe('old-key');
  expect(rebased.item?.parentVersion).toBe(3);
  expect((rebased.item?.payload.items as Array<{ quantity: string }>)[0].quantity).toBe('3');
  expect(rebased.photoStillPresent).toBe(true);
});

test('normalized finance detail exposes stable relationship and commercial tabs', async ({ page }) => {
  await login(page, 'dewi.pk');
  const invoice = { id: '00000000-0000-4000-8000-000000000091', nomor: 'INV-BROWSER-001', tanggal: '2026-07-22',
    nominalRupiah: 2000, totalKreditRupiah: 500, kewajibanBersihRupiah: 1500, status: 'TERCATAT', recordStatus: 'TERCATAT' };
  await page.route('**/api/v1/keuangan/invoice**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith(`/${invoice.id}`)) {
      await route.fulfill({ json: { ...invoice, po: { id: 'po-1', nomor: 'PO-BROWSER-001' },
        creditNotes: [{ id: 'cn-1', nomor: 'CN-BROWSER-001', nominalRupiah: 500, status: 'DISETUJUI' }],
        adjustments: [{ id: 'adj-1', jenis: 'NOTA_KREDIT', nominalRupiah: -500 }], audit: [] } });
      return;
    }
    await route.fulfill({ json: { items: [invoice], total: 1, limit: 10, offset: 0 } });
  });
  await page.goto('/keuangan/invoice');
  await page.getByRole('button', { name: 'Pilih' }).click();
  await page.getByRole('button', { name: 'Lihat detail' }).click();
  await expect(page.getByRole('tab').allTextContents()).resolves.toEqual(['Ringkasan', 'Keterkaitan', 'Dampak komersial', 'Riwayat']);
  await page.getByRole('tab', { name: 'Keterkaitan' }).click();
  await expect(page.getByText('PO-BROWSER-001')).toBeVisible();
  await expect(page.getByText('CN-BROWSER-001')).toBeVisible();
});
