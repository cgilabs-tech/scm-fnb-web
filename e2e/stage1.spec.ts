import { test, expect, type Page } from '@playwright/test';

async function login(page: Page, username = 'sri.ks') {
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill(username);
  await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('Demo-Scm-2026!');
  await page.getByRole('checkbox', { name: 'Ingat saya' }).check();
  await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await expect(page).toHaveURL(/\/$/);
}

test('desktop login, dashboard drill-down, and deep link', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('heading', { name: 'Selamat datang, Sri' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mulai pekerjaan' })).toBeVisible();
  const sidebar = page.locator('#app-sidebar');
  await expect.poll(() => sidebar.evaluate((element) => getComputedStyle(element).width)).toBe('224px');
  await page.getByRole('button', { name: 'Ciutkan menu' }).click();
  await expect.poll(() => sidebar.evaluate((element) => getComputedStyle(element).width)).toBe('76px');
  await page.getByRole('button', { name: 'Perluas menu' }).click();
  await page.goto('/pengadaan/po?statusPenerimaan=BELUM');
  await expect(page.getByRole('heading', { name: 'Pesanan pembelian (PO)' })).toBeVisible();
  await expect(page.getByText('PO-SYN-2607-004')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Pesanan pembelian (PO)' })).toBeVisible();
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
  await expect(page.getByLabel('V Riwayat audit untuk Pengawas Gizi')).not.toBeChecked();
  await expect(page.getByLabel('I Riwayat audit untuk Pengawas Gizi')).not.toBeChecked();
  await expect(page.getByLabel('U Riwayat audit untuk Pengawas Gizi')).not.toBeChecked();
  await expect(page.getByLabel('K Riwayat audit untuk Pengawas Gizi')).not.toBeChecked();
  await expect(page.getByLabel('A Riwayat audit untuk Pengawas Gizi')).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Simpan hak akses' })).toBeDisabled();
});

test('owner can inspect audit center and open before-after detail', async ({ page }) => {
  await login(page, 'pemilik.py');
  await page.goto('/pengaturan/audit');
  await expect(page.getByRole('heading', { name: 'Pusat audit' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ekspor CSV' })).toBeVisible();
  const firstDetail = page.getByRole('button', { name: 'Detail' }).first();
  await expect(firstDetail).toBeVisible();
  await firstDetail.click();
  await expect(page.getByRole('heading', { name: /.+/ }).last()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sebelum' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sesudah' })).toBeVisible();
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
    const photoId = await savePhoto(new Blob(['photo'], { type: 'image/jpeg' }), ownerId);
    await saveOutbox({ clientId: 'old-client', idempotencyKey: 'old-key', kind: 'penerimaan', endpoint: '/gudang/penerimaan', method: 'POST', payload: { items: [{ bahanId: 'b1', quantity: '5' }] }, photoIds: [photoId], dependencyIds: [], ownerId, status: 'KONFLIK', attempts: 1, createdAt: new Date().toISOString(), parentVersion: 2, latestServerState: { id: 'po1', version: 3, status: 'DISETUJUI', receiptProgress: [{ bahanId: 'b1', receivableQuantity: '3' }] } });
    return { photoId, hasPhoto: Boolean(await getPhoto(photoId, ownerId)), count: (await listOutbox(ownerId)).length };
  }, ownerId);
  expect(result.hasPhoto).toBe(true); expect(result.count).toBeGreaterThan(0);
  await page.goto('/field/antrian');
  const article = page.locator('article').filter({ hasText: 'penerimaan' });
  const rebaseButton = article.getByRole('button', { name: 'Revisi dari server' });
  await rebaseButton.click();
  await expect(rebaseButton).toBeHidden();
  const rebased = await page.evaluate(async (ownerId) => {
    const { listOutbox, getPhoto } = await import('/src/field/db.ts');
    const items = await listOutbox(ownerId); const item = items.find((entry) => entry.kind === 'penerimaan');
    return { item, photoStillPresent: item ? Boolean(await getPhoto(item.photoIds[0], ownerId)) : false };
  }, ownerId);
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
    if (url.pathname.endsWith('/rincian-lama')) return route.fulfill({ json: [] });
    if (url.pathname.endsWith(`/${invoice.id}`)) {
      await route.fulfill({ json: { ...invoice, po: { id: 'po-1', nomor: 'PO-BROWSER-001' },
        creditNotes: [{ id: 'cn-1', nomor: 'CN-BROWSER-001', nominalRupiah: 500, status: 'DISETUJUI' }],
        adjustments: [{ id: 'adj-1', jenis: 'NOTA_KREDIT', nominalRupiah: -500 }], audit: [] } });
      return;
    }
    await route.fulfill({ json: { items: [invoice], total: 1, limit: 10, offset: 0 } });
  });
  await page.goto('/keuangan/invoice');
  await page.getByRole('button', { name: 'Buka aksi untuk INV-BROWSER-001' }).click();
  await page.getByRole('menuitem', { name: 'Lihat detail' }).click();
  await expect(page.getByRole('tab')).toHaveText(['Ringkasan', 'Keterkaitan', 'Pembayaran', 'Dampak komersial', 'Riwayat']);
  await page.getByRole('tab', { name: 'Keterkaitan' }).click();
  await expect(page.getByText('PO-BROWSER-001')).toBeVisible();
  await expect(page.getByText('CN-BROWSER-001')).toBeVisible();
});

test('monitoring stock center stays usable at the project viewport', async ({ page }) => {
  await login(page);
  await page.route('**/api/v1/monitoring/stok**', async (route) => route.fulfill({ json: {
    tanggal: '2026-07-22', ambangKedaluwarsaHari: 7, konfigurasiKedaluwarsa: 'TERSEDIA',
    ringkasan: { stokDiBawahMinimum: 1, batchKedaluwarsa: 0, batchSegeraKedaluwarsa: 1, selisihKartuStok: 0 },
    stokMinimum: [{ bahanId: '00000000-0000-4000-8000-000000000101', bahanNama: 'Beras sintetis', saldo: '4.000', minimum: '5.000', status: 'DI_BAWAH_MINIMUM' }],
    batchFefo: [{ id: '00000000-0000-4000-8000-000000000102', bahanId: '00000000-0000-4000-8000-000000000101', bahanNama: 'Beras sintetis', kodeBatch: 'BATCH-RESPONSIVE', saldo: '4.000', kedaluwarsa: '2026-07-25', lokasi: 'Rak A', urutanFefo: '1', status: 'SEGERA_KEDALUWARSA' }],
    rekonsiliasi: [],
  } }));
  await page.goto('/monitoring/stok');
  await expect(page.getByRole('heading', { name: 'Stok, FEFO & rekonsiliasi' })).toBeVisible();
  await expect(page.getByText('Beras sintetis').first()).toBeVisible();
  await expect(page.getByText('BATCH-RESPONSIVE')).toBeVisible();
  const viewport = page.viewportSize();
  const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewport + 1);
  if (viewport && viewport.width <= 640) {
    const stockCell = page.locator('td[data-label="Saldo"]').first();
    await expect(stockCell).toBeVisible();
    expect(await stockCell.evaluate((element) => getComputedStyle(element).display)).toBe('grid');
  }
});

test('weekly stock opname remains usable on desktop and tablet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile');
  await login(page, 'budi.gd');
  const record = {
    id: '00000000-0000-4000-8000-000000000111', mingguMulai: '2026-10-26', tanggal: '2026-10-30',
    status: 'DRAFT', recordStatus: 'DRAFT', version: 2, adaSelisih: false, jumlahBatch: 2,
    batchDihitung: 0, batchBerselisih: 0, dibuatOleh: '00000000-0000-4000-8000-000000000112',
    dibuatOlehNama: 'Petugas Gudang Sintetis', dibuatPada: '2026-10-30T01:00:00.000Z', diperbaruiPada: '2026-10-30T01:00:00.000Z',
    items: [
      { id: 'item-1', batchId: 'batch-1', bahanId: 'bahan-1', bahanNama: 'Beras sintetis', kodeBatch: 'BATCH-RESP-01', uomId: 'uom-1', jumlahSistem: '10.000', versiBatch: 1 },
      { id: 'item-2', batchId: 'batch-2', bahanId: 'bahan-2', bahanNama: 'Minyak sintetis', kodeBatch: 'BATCH-RESP-02', uomId: 'uom-2', jumlahSistem: '5.000', versiBatch: 3 },
    ],
  };
  await page.route('**/api/v1/gudang/stok-opname**', async (route) => {
    const url = new URL(route.request().url());
    await route.fulfill({ json: url.pathname.endsWith(record.id) ? record : { items: [record], total: 1, limit: 10, offset: 0 } });
  });
  await page.goto('/gudang/stok-opname');
  await expect(page.getByRole('heading', { name: 'Stok opname mingguan' })).toBeVisible();
  await expect(page.getByText('BATCH-RESP-01')).toBeHidden();
  await page.getByRole('button', { name: 'Buka', exact: true }).click();
  await expect(page.getByText('BATCH-RESP-01')).toBeVisible();
  await page.getByRole('button', { name: 'Isi hitung fisik' }).click();
  await expect(page.getByRole('heading', { name: 'Hitung seluruh batch' })).toBeVisible();
  const dimensions = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  await expect(page.getByLabel('Jumlah fisik *').first()).toBeVisible();
});

test('finance category maker-checker journey stays auditable on desktop and tablet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile');
  test.setTimeout(90_000);
  const code = `E2E_${testInfo.project.name.toUpperCase()}_${Date.now()}`;
  await login(page, 'dewi.pk');
  await page.goto('/keuangan/kategori-pengeluaran');
  await expect(page.getByRole('heading', { name: 'Kategori pengeluaran' })).toBeVisible();
  await page.getByRole('button', { name: 'Tambah kategori' }).click();
  await page.getByLabel('Kode *').fill(code);
  await page.getByLabel('Nama *').fill(`Kategori sintetis ${testInfo.project.name}`);
  await page.getByRole('combobox', { name: /Peruntukan dana aktif/ }).click();
  await page.getByRole('option', { name: /OPERASIONAL/ }).click();
  await page.getByLabel('Bagian laporan *').fill('Uji browser sintetis');
  await page.getByLabel('Item').check();
  await page.getByLabel('Kuantitas').check();
  await page.getByLabel('Satuan', { exact: true }).check();
  await page.getByLabel('Harga satuan', { exact: true }).check();
  await page.getByRole('button', { name: 'Simpan draft' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText('Draft kategori disimpan.');
  await page.getByLabel('Cari kategori').fill(code);
  const row = page.getByRole('row').filter({ hasText: code });
  await expect(row).toContainText('Draf');
  await row.getByRole('button', { name: 'Ajukan' }).click();
  await page.getByLabel('Alasan *').fill('Mapping sintetis sudah diperiksa maker');
  await page.getByRole('button', { name: 'Ajukan kategori' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText('berhasil diajukan');

  await page.getByTitle('Buka menu akun').click();
  await page.getByRole('button', { name: /Logout/ }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, 'sri.ks');
  await page.goto('/keuangan/kategori-pengeluaran');
  await page.getByLabel('Cari kategori').fill(code);
  const submittedRow = page.getByRole('row').filter({ hasText: code });
  await expect(submittedRow).toContainText('Diajukan');
  await submittedRow.getByRole('button', { name: 'Aktifkan' }).click();
  await page.getByLabel('Alasan *').fill('Checker menyetujui kategori sintetis browser');
  await page.getByRole('button', { name: 'Aktifkan kategori' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText('berhasil diaktifkan');
  const activeRow = page.getByRole('row').filter({ hasText: code });
  await expect(activeRow).toContainText('Aktif');
  await activeRow.getByRole('button', { name: 'Detail' }).click();
  await expect(page.getByRole('heading', { name: 'Riwayat keputusan' })).toBeVisible();
  await expect(page.getByText('AJUKAN', { exact: true })).toBeVisible();
  await expect(page.getByText('AKTIFKAN', { exact: true })).toBeVisible();
  const dimensions = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
});
