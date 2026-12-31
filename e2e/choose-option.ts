import type { Locator } from '@playwright/test';

export async function chooseOption(form: Locator, label: string, option: string | RegExp) {
  await form.getByRole('combobox', { name: `Cari dan pilih ${label}`, exact: true }).click();
  await form.getByRole('option', { name: option }).click();
}
