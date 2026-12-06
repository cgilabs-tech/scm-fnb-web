import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { PayrollFinancialProfileDialog } from './PayrollFinancialProfileDialog';

const { list, submit, reveal, decide } = vi.hoisted(() => ({ list: vi.fn(), submit: vi.fn(), reveal: vi.fn(), decide: vi.fn() }));
vi.mock('../../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/api')>();
  return { ...original, payrollFinancialProfileApi: { list, submit, reveal, decide } };
});

const permissions = (overrides: RolePermissions): RolePermissions => ({ profilKeuanganPayroll: [], profilKeuanganReveal: [], ...overrides });
function setup(grants: RolePermissions, deviceSession = false) {
  useSession.setState({ accessToken: 'token', user: { id: 'user-1', username: 'pk', name: 'PK Sintetis', role: 'PK', permissions: grants, deviceSession } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><PayrollFinancialProfileDialog employee={{ id: '10000000-0000-4000-8000-000000000001', nama: 'Pegawai Sintetis' }} onClose={vi.fn()} /></QueryClientProvider>);
}

describe('PayrollFinancialProfileDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    list.mockResolvedValue([{ id: 'profile-1', employeeId: 'employee-1', bankCode: 'UJI', bankName: 'Bank Uji', maskedAccount: '****5544', hasValue: true, effectiveFrom: '2026-01-01', status: 'AKTIF', retentionPolicyVersion: 1, retentionYears: 7, createdBy: 'maker', createdAt: '2026-01-01T00:00:00Z' }]);
    submit.mockResolvedValue({}); decide.mockResolvedValue({});
  });

  it('pembacaan biasa hanya menampilkan rekening masked dan snapshot retensi', async () => {
    setup(permissions({ profilKeuanganPayroll: ['V'] }));
    expect(await screen.findByText('****5544')).toBeInTheDocument();
    expect(screen.getByText(/Kebijakan v1/)).toBeInTheDocument();
    expect(screen.queryByText('998877665544')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reveal/i })).not.toBeInTheDocument();
  });

  it('mengosongkan input rekening write-only sebelum request selesai', async () => {
    let finish: (() => void) | undefined;
    submit.mockReturnValue(new Promise((resolve) => { finish = () => resolve({}); }));
    setup(permissions({ profilKeuanganPayroll: ['I'] }));
    await userEvent.type(screen.getByLabelText('Kode bank'), 'UJI');
    await userEvent.type(screen.getByLabelText('Nama bank'), 'Bank Uji');
    await userEvent.type(screen.getByLabelText('Berlaku mulai'), '2026-11-01');
    await userEvent.type(screen.getByLabelText('Nomor rekening baru'), '998877665544');
    await userEvent.type(screen.getByLabelText('Alasan penggantian'), 'Rekening payroll sintetis');
    await userEvent.click(screen.getByRole('button', { name: 'Ajukan rekening' }));
    expect(screen.getByLabelText('Nomor rekening baru')).toHaveValue('');
    expect(submit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ accountNumber: '998877665544' }));
    await act(async () => finish?.());
  });

  it('menyembunyikan reveal rekening saat browser kehilangan fokus', async () => {
    reveal.mockResolvedValue({ bankCode: 'UJI', bankName: 'Bank Uji', accountNumber: '998877665544', expiresIn: 60 });
    setup(permissions({ profilKeuanganReveal: ['V'] }));
    await userEvent.type(screen.getByLabelText('Kata sandi aktif'), 'Password-Sintetis!');
    await userEvent.type(screen.getByLabelText('Alasan melihat nomor penuh'), 'Verifikasi transfer sintetis');
    await userEvent.click(screen.getByRole('button', { name: 'Autentikasi dan lihat nomor' }));
    expect(await screen.findByText('998877665544')).toBeInTheDocument();
    fireEvent.blur(window);
    await waitFor(() => expect(screen.queryByText('998877665544')).not.toBeInTheDocument());
  });

  it('membuang respons reveal user lama setelah user switch', async () => {
    let finish: ((value: { bankCode: string; bankName: string; accountNumber: string; expiresIn: number }) => void) | undefined;
    reveal.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    setup(permissions({ profilKeuanganReveal: ['V'] }));
    await userEvent.type(screen.getByLabelText('Kata sandi aktif'), 'Password-Sintetis!');
    await userEvent.type(screen.getByLabelText('Alasan melihat nomor penuh'), 'Verifikasi transfer sintetis');
    await userEvent.click(screen.getByRole('button', { name: 'Autentikasi dan lihat nomor' }));
    act(() => useSession.getState().setSession('token-2', { id: 'user-2', username: 'ks', name: 'KS Sintetis', role: 'KS', permissions: permissions({ profilKeuanganReveal: ['V'] }) }));
    await act(async () => finish?.({ bankCode: 'UJI', bankName: 'Bank Uji', accountNumber: '998877665544', expiresIn: 60 }));
    expect(screen.queryByText('998877665544')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Kata sandi aktif')).toHaveValue('');
  });
});
