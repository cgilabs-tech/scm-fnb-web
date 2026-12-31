import { expect, test } from '@playwright/test';
import { chooseOption } from './choose-option';

for (const checker of [false, true]) {
  test(`Tarik tunai: ${checker ? 'verifikasi tanpa input' : 'satu draf, satu referensi dan pengajuan'}`, async ({ page }) => {
    const date = '2026-12-31';
    await page.clock.setFixedTime(new Date(`${date}T05:00:00Z`));
    const posts: { path: string; body: unknown; revision?: string; key?: string }[] = [];
    let item = { id: 'withdrawal', status: checker ? 'DIAJUKAN' : 'DRAFT', createdBy: 'maker', revision: checker ? 2 : 1,
      transactionDate: date, cashSource: { name: 'Bank Uji' }, transferDestinationName: 'Kas kecil dapur',
      bankReference: 'REF-UJI', internalNumber: 'KELUAR-UJI', totalRealRupiah: 2000000, reason: 'Kas dapur', transferIncomingNumber: '' };
    let exists = checker;
    await page.route('**/api/v1/**', async route => {
      const req = route.request();
      const { pathname: path } = new URL(req.url());
      if (path.endsWith('/auth/login')) return route.fulfill({ json: { accessToken: 'synthetic', user: {
        id: checker ? 'checker' : 'maker', username: 'uji', name: 'Uji', role: checker ? 'KS' : 'PK',
        permissions: { transferFinance: checker ? ['V', 'K'] : ['V', 'I', 'U'], dashboard: ['V'],
          lampiranFinance: checker ? ['V'] : ['V','I','U'], jenisBuktiFinance: ['V'] },
      } } });
      if (path.endsWith('/tarik-tunai/pilihan')) return route.fulfill({ json: [
        { id: 'bank', label: 'Bank Uji', destinations: [{ id: 'cash', label: 'Kas kecil dapur' }] },
      ] });
      if (path.includes('/tarik-tunai') && req.method() === 'POST') {
        posts.push({ path, body: req.postDataJSON(), revision: req.headers()['if-match'], key: req.headers()['idempotency-key'] });
        exists = true;
        if (path.endsWith('/ajukan')) item = { ...item, revision: 2, status: 'DIAJUKAN' };
        if (path.endsWith('/verifikasi')) item = { ...item, revision: 3, status: 'DIVERIFIKASI', transferIncomingNumber: 'MASUK-UJI' };
        return route.fulfill({ status: 201, json: item });
      }
      if (path.endsWith('/tarik-tunai')) return route.fulfill({ json: { items: exists ? [item] : [], total: Number(exists), limit: 10, offset: 0 } });
      if (path.includes('/lampiran/finance/')) return route.fulfill({ json: [] });
      if (req.method() !== 'GET') return route.abort();
      return route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
    });
    await page.goto('/login');
    await page.getByLabel('Nama pengguna').fill('uji');
    await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('sintetis-untuk-uji');
    await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.evaluate(() => { history.pushState({}, '', '/keuangan/fondasi'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await expect(page.getByRole('heading', { name: 'Tarik tunai ke kas kecil' })).toBeVisible();
    const create = page.getByRole('button', { name: 'Buat draf tarik tunai' });
    const dialog = page.getByRole('dialog');
    if (checker) {
      await expect(create).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Ajukan' })).toHaveCount(0);
    } else {
      await create.click();
      await chooseOption(dialog, 'Rekening asal *', /Bank Uji/);
      await chooseOption(dialog, 'Kas kecil tujuan *', /Kas kecil dapur/);
      await dialog.getByLabel('Nominal (Rp) *').fill('2000000');
      await dialog.getByLabel('Referensi penarikan bank *').fill('REF-UJI');
      await dialog.getByLabel('Keperluan penarikan *').fill('Kas dapur');
      await dialog.getByRole('button', { name: 'Simpan draf' }).click();
      await expect(dialog.getByRole('heading', { name: /Bukti keuangan/ })).toBeVisible();
      expect(posts[0].body).toEqual({ transactionDate: date, cashSourceComponentId: 'bank', transferDestinationId: 'cash',
        bankReference: 'REF-UJI', nominalRupiah: 2000000, reason: 'Kas dapur' });
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(page.getByRole('button', { name: 'Verifikasi' })).toHaveCount(0);
    }
    const action = checker ? 'Verifikasi' : 'Ajukan';
    await page.getByRole('button', { name: action, exact: true }).click();
    await dialog.getByLabel('Alasan tindakan *').fill('Uji alur');
    await dialog.getByRole('button', { name: action, exact: true }).click();
    await expect(dialog).toBeHidden();
    expect(posts).toHaveLength(checker ? 1 : 2);
    expect(posts.at(-1)).toMatchObject({ revision: checker ? '2' : '1', key: expect.any(String) });
    if (checker) await expect(page.getByText(/KELUAR-UJI \/ MASUK-UJI/)).toBeVisible();
    await expect(page.getByRole('button', { name: action, exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}
