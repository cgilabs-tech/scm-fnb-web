import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ReceiptQcDialog } from './ReceiptQcDialog';

it('submits per-item passed and rejected QC quantities', async () => {
  const onSubmit = vi.fn();
  render(<ReceiptQcDialog pending={false} onCancel={() => undefined} onSubmit={onSubmit} record={{ id: 'r1', items: [{ itemId: '00000000-0000-4000-8000-000000000001', bahanNama: 'Beras', batchCode: 'B1', quantity: '4' }] }} />);
  const user = userEvent.setup();
  const passed = screen.getByLabelText('Jumlah lolos Beras');
  await user.clear(passed); await user.type(passed, '3');
  const rejected = screen.getByLabelText('Jumlah ditolak');
  await user.clear(rejected); await user.type(rejected, '1');
  await user.selectOptions(screen.getByLabelText('Tindakan'), 'RETUR');
  await user.type(screen.getByLabelText('Alasan'), 'Kemasan rusak');
  await user.click(screen.getByRole('button', { name: 'Simpan QC' }));
  expect(onSubmit).toHaveBeenCalledWith({ data: { items: [{ itemId: '00000000-0000-4000-8000-000000000001', jumlahLolos: '3', jumlahDitolak: '1', tindakanPenolakan: 'RETUR', alasanPenolakan: 'Kemasan rusak' }], catatan: '' } });
});
