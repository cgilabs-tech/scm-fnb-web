import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SignatureProfileLink } from '../keuangan/SignatureEditor';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '../../lib/session';
import { ProfilePage } from './ProfilePage';

const profile = {
  id: 'user-1', name: 'Sri Wahyuni', username: 'sri.ks', role: 'KS' as const,
  aktif: true, status: 'AKTIF' as const, dibuatPada: '2026-07-01T00:00:00.000Z',
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><ProfilePage /></MemoryRouter></QueryClientProvider>);
}

describe('ProfilePage', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); useSession.getState().clear(); });

  it.each([false, true])('membuka tanda tangan dari SPM dan kembali ke surat yang sama (tersimpan: %s)', async (saved) => {
    const id = '00000000-0000-4000-8000-000000000001';
    const signature = saved ? { id: 'sig-1', created_at: profile.dibuatPada } : null;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async url => new Response(JSON.stringify(
      String(url).endsWith('/tanda-tangan-saya') ? { keyReady: true, signature } : profile,
    )));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[`/keuangan/spm?id=${id}`]}>
      <Routes><Route path="/keuangan/spm" element={<SignatureProfileLink/>}/><Route path="/profil" element={<ProfilePage/>}/></Routes>
    </MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText(saved ? /Ingin mengubah/ : /Belum punya/)).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: /Profil saya → Tanda tangan saya/ }));
    expect(await screen.findByRole('button', { name: saved?'Ganti tanda tangan':'Simpan tanda tangan' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tanda tangan saya' })).toHaveFocus();
    const back = screen.getByRole('link', { name: 'Kembali ke SPM' });
    expect(back).toHaveAttribute('href', `/keuangan/spm?id=${id}`);
    fireEvent.click(back);
    expect(await screen.findByRole('link', { name: /Profil saya → Tanda tangan saya/ })).toBeVisible();
  });

  it('menampilkan pratinjau dan waktu WIB, membuka editor hanya saat diminta, lalu melepas gambar', async () => {
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
    useSession.getState().setSession('token', profile);
    const release=vi.fn();
    vi.stubGlobal('URL', Object.assign(class extends URL {}, {createObjectURL:()=> 'blob:preview',revokeObjectURL:release}));
    const fetchMock=vi.spyOn(globalThis,'fetch').mockImplementation(async url=>{
      if (String(url).endsWith('/pratinjau')) return new Response('mock',{headers:{'Content-Type':'image/png'}});
      return new Response(JSON.stringify(String(url).endsWith('/tanda-tangan-saya')?{keyReady:true,signature:{id:'sig-1',created_at:profile.dibuatPada}}:profile));
    });
    renderPage();
    const toggle=await screen.findByRole('button',{name:'Tanda tangan saya'});
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('pratinjau'),expect.anything());
    fireEvent.click(toggle);
    expect(await screen.findByRole('img',{name:/Pratinjau tanda tangan/})).toHaveAttribute('src','blob:preview');
    expect(screen.getByText('Aktif sejak').parentElement).toHaveClass('success');
    expect(screen.getByText(/07\.00 WIB/)).toBeVisible();
    expect(screen.queryByText('Simpan tanda tangan')).toBeNull();
    fireEvent.click(screen.getByText('Ganti tanda tangan'));
    expect(release).toHaveBeenCalledWith('blob:preview');
    expect(screen.getByText('Simpan tanda tangan')).toBeVisible();
    fireEvent.click(screen.getByText('Batal'));
    expect(screen.getByText('Ganti tanda tangan')).toHaveFocus();
    await screen.findByRole('img',{name:/Pratinjau tanda tangan/});
    fireEvent.blur(window);
    expect(screen.queryByRole('img',{name:/Pratinjau tanda tangan/})).toBeNull();
    expect(release).toHaveBeenCalledTimes(2);
  });

  it('menawarkan pemuatan ulang saat pratinjau gagal tanpa membuka editor', async () => {
    useSession.getState().setSession('token', profile);
    vi.spyOn(globalThis,'fetch').mockImplementation(async url=>{
      if (String(url).endsWith('/pratinjau')) return new Response(null,{status:404});
      return new Response(JSON.stringify(String(url).endsWith('/tanda-tangan-saya')?{keyReady:true,signature:{id:'sig-1',created_at:profile.dibuatPada}}:profile));
    });
    renderPage();
    fireEvent.click(await screen.findByRole('button',{name:'Tanda tangan saya'}));
    expect(await screen.findByText('Muat ulang')).toBeVisible();
    expect(screen.queryByText('Simpan tanda tangan')).toBeNull();
  });

  it('menampilkan profil pengguna aktif', async () => {
    useSession.getState().setSession('token', profile);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(profile), { status: 200 }));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Sri Wahyuni' })).toBeVisible();
    expect(screen.getByText('@sri.ks')).toBeVisible();
    expect(screen.getByText('Kepala SPPG')).toBeVisible();
    expect(screen.getByLabelText('Kata sandi saat ini')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Nama profil')).toHaveValue('Sri Wahyuni');
  });

  it('mengubah nama profil dan langsung memperbarui sesi aktif', async () => {
    useSession.getState().setSession('token', profile);
    const updated = { ...profile, name: 'Sri Wahyuni Utami' };
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(profile), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(updated), { status: 200 }));
    renderPage();
    await screen.findByRole('heading', { name: 'Sri Wahyuni' });
    fireEvent.change(screen.getByLabelText('Nama profil'), { target: { value: 'Sri Wahyuni Utami' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan nama profil' }));
    expect(await screen.findByText('Nama profil berhasil diperbarui. Perubahan langsung tampil pada akun aktif.')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Sri Wahyuni Utami' })).toBeVisible();
    expect(useSession.getState().user?.name).toBe('Sri Wahyuni Utami');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ nama: 'Sri Wahyuni Utami' });
  });

  it('menolak konfirmasi yang berbeda tanpa mengirim kata sandi', async () => {
    useSession.getState().setSession('token', profile);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(profile), { status: 200 }));
    renderPage();
    await screen.findByRole('heading', { name: 'Sri Wahyuni' });
    fireEvent.change(screen.getByLabelText('Kata sandi saat ini'), { target: { value: 'Password-Lama-1' } });
    fireEvent.change(screen.getByLabelText('Kata sandi baru'), { target: { value: 'Password-Baru-2' } });
    fireEvent.change(screen.getByLabelText('Konfirmasi kata sandi baru'), { target: { value: 'Tidak-Sama-3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ubah kata sandi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Konfirmasi kata sandi baru tidak cocok.');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it('mengirim kontrak perubahan kata sandi tanpa menyimpan nilainya di sesi', async () => {
    useSession.getState().setSession('token', profile);
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(profile), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ changed: true }), { status: 200 }));
    renderPage();
    await screen.findByRole('heading', { name: 'Sri Wahyuni' });
    fireEvent.change(screen.getByLabelText('Kata sandi saat ini'), { target: { value: 'Password-Lama-1' } });
    fireEvent.change(screen.getByLabelText('Kata sandi baru'), { target: { value: 'Password-Baru-2' } });
    fireEvent.change(screen.getByLabelText('Konfirmasi kata sandi baru'), { target: { value: 'Password-Baru-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ubah kata sandi' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ currentPassword: 'Password-Lama-1', newPassword: 'Password-Baru-2' });
    expect(useSession.getState().user).toBeNull();
  });
});
