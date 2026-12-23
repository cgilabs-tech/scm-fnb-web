import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { SearchableSelect } from './SearchableSelect';

function Example() {
  const [value, setValue] = useState('');
  return <label>Jadwal Menu
    <SearchableSelect aria-label="Jadwal Menu" value={value} onChange={(event) => setValue(event.target.value)}>
      <option value="">Pilih jadwal</option>
      <option value="jadwal-1">Jadwal Sekolah Dasar · v1</option>
      <option value="jadwal-2">Jadwal Balita · v2</option>
    </SearchableSelect>
    <output>{value}</output>
  </label>;
}

describe('SearchableSelect', () => {
  it('mencari dan memilih opsi melalui satu field combobox', () => {
    render(<Example />);
    const input = screen.getByRole('combobox', { name: 'Cari dan pilih Jadwal Menu' });

    fireEvent.change(input, { target: { value: 'balita' } });

    const options = within(screen.getByRole('listbox'));
    expect(options.queryByRole('option', { name: /Sekolah Dasar/ })).not.toBeInTheDocument();
    fireEvent.click(options.getByRole('option', { name: 'Jadwal Balita · v2' }));
    expect(screen.getByText('jadwal-2', { selector: 'output' })).toBeVisible();
    expect(input).toHaveValue('Jadwal Balita · v2');
  });

  it('mendukung navigasi keyboard dan empty state', () => {
    render(<Example />);
    const input = screen.getByRole('combobox', { name: 'Cari dan pilih Jadwal Menu' });
    fireEvent.change(input, { target: { value: 'tidak tersedia' } });
    expect(screen.getByText('Pilihan tidak ditemukan.')).toBeVisible();
    fireEvent.change(input, { target: { value: 'sekolah' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('jadwal-1', { selector: 'output' })).toBeVisible();
  });
});
