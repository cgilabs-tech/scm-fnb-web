import { expect, test } from '@playwright/test';

test('PO: buka aksi dengan keyboard, kembali dari penerimaan ke baris dan posisi yang sama', async ({ page }) => {
  const rows = Array.from({ length: 26 }, (_, i) => ({
    id: `po${i}`, nomor: `PO-${i + 1}`, tanggal: '2026-12-30', version: 1, status: 'DISETUJUI',
    pemasokNama: 'Pemasok uji', statusPembayaran: 'BELUM', statusPenerimaan: 'BELUM',
    receiptProgress: [{ bahanId: 'b0', bahanNama: 'Beras', receivableQuantity: '2', orderedQuantity: '2', satuan: 'kg' }],
  }));
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    if (pathname.endsWith('/auth/login')) return route.fulfill({ json: {
      accessToken: 'po-browser-token', user: { id: 'uji', username: 'uji', name: 'Uji', role: 'GD',
        permissions: { dashboard: ['V'], pembelian: ['V'], penerimaan: ['V', 'I', 'K'] } },
    } });
    if (request.method() !== 'GET') return route.abort();
    if (pathname.endsWith('/progres-penerimaan')) return route.fulfill({ json: { items: [{
      bahanId: 'b0', bahanNama: 'Beras', receivedQuantity: '0', orderedQuantity: '2', remainingQuantity: '2',
      dapatTerima: true, persentase: 0, penerimaanMenungguQc: [], klaimTerbuka: [],
    }] } });
    if (pathname.endsWith('/po')) {
      const offset = Number(searchParams.get('offset'));
      return route.fulfill({ json: { items: rows.slice(offset, offset + 10), total: rows.length, limit: 10, offset } });
    }
    if (pathname.endsWith('/po/po17')) return route.fulfill({ json: rows[17] });
    if (pathname.endsWith('/riwayat')) return route.fulfill({ json: [] });
    if (pathname.endsWith('/timeline')) return route.fulfill({ json: {} });
    return route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
  });
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill('uji');
  await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('sintetis-untuk-uji');
  await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.evaluate(() => {
    history.pushState({}, '', '/pengadaan/po?view=list&offset=10');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  const row = page.locator('[data-record="po17"]');
  const trigger = row.getByRole('button', { name: 'Buka aksi untuk PO-18' });
  await expect(trigger).toBeVisible();
  await row.evaluate(async el => {
    await Promise.allSettled(document.getAnimations().filter(a => a instanceof CSSAnimation && a.animationName === 'route-content-reveal').map(a => a.finished));
    el.scrollIntoView({ block: 'center' });
  });
  const top = await row.evaluate(el => el.getBoundingClientRect().top);
  await trigger.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('menuitem', { name: 'Lihat detail' }).click();
  await page.getByRole('link', { name: 'Catat penerimaan' }).click();
  await expect(page.getByRole('dialog').filter({ hasText: /Penerimaan/i })).toBeVisible();
  await page.goBack();
  await expect(trigger).toBeFocused();
  await expect.poll(async () => Math.abs(await row.evaluate(el => el.getBoundingClientRect().top) - top)).toBeLessThan(5);
});
