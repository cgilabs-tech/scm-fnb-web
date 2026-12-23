import { describe, expect, it } from 'vitest';
import { expectedNavigationRouteKeys, firstKnownNavigationPath, navigationPath } from './navigation-routes';

describe('navigation route registry', () => {
  it('memetakan routeKey katalog ke rute React yang diizinkan', () => {
    expect(navigationPath('dashboard')).toBe('/');
    expect(navigationPath('master.operational-bdd')).toBe('/master/bdd-operasional');
    expect(navigationPath('master.portion-budget-cap')).toBe('/master/pagu-porsi');
    expect(navigationPath('planning.menu-calculation')).toBe('/perencanaan/kalkulasi-menu');
    expect(navigationPath('finance.payment')).toBe('/keuangan/payment');
  });

  it('tidak meneruskan routeKey asing sebagai URL', () => {
    expect(navigationPath('https://contoh.invalid/berbahaya')).toBeUndefined();
    expect(navigationPath('/pengaturan/audit')).toBeUndefined();
    expect(navigationPath(undefined)).toBeUndefined();
  });

  it('tidak memetakan mode lapangan ketika fitur dinonaktifkan', () => {
    expect(navigationPath('field')).toBeUndefined();
  });

  it('memiliki allow-list untuk seluruh routeKey katalog awal', () => {
    expect(expectedNavigationRouteKeys.filter((routeKey) => !navigationPath(routeKey))).toEqual([]);
  });

  it('melewati routeKey asing saat memilih landing menu', () => {
    expect(firstKnownNavigationPath([
      { key: 'asing', label: 'Asing', routeKey: 'https://contoh.invalid', placement: 'MAIN', sortOrder: 1, children: [] },
      { key: 'group', label: 'Perencanaan', placement: 'MAIN', sortOrder: 2, children: [
        { key: 'menu', label: 'Menu', routeKey: 'planning.menu', placement: 'MAIN', sortOrder: 1, children: [] },
      ] },
    ])).toBe('/perencanaan/menu');
  });
});
