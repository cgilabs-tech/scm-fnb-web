import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ReceiptCorrectionDialog } from './ReceiptCorrectionDialog';

it('submits selected receipt items as append-only correction payload', async () => {
  const onSubmit = vi.fn();
  render(<ReceiptCorrectionDialog pending={false} onCancel={() => undefined} onSubmit={onSubmit} record={{ id: 'r1', nomorPo: 'PO-1', items: [{ itemId: '00000000-0000-4000-8000-000000000001', bahanNama: 'Beras', batchCode: 'B1', quantity: '4' }] }} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('checkbox'));
  const quantity = screen.getByLabelText('Jumlah benar Beras');
  await user.clear(quantity);
  await user.type(quantity, '3');
  await user.type(screen.getByLabelText(/Alasan koreksi/), 'Jumlah aktual berbeda');
  await user.click(screen.getByRole('button', { name: 'Simpan koreksi' }));
  expect(onSubmit).toHaveBeenCalledWith({ reason: 'Jumlah aktual berbeda', data: { alasan: 'Jumlah aktual berbeda', items: [{ itemId: '00000000-0000-4000-8000-000000000001', jumlahBenar: '3' }] } });
});
