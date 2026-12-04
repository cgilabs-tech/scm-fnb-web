import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Dialog } from './Dialog';

function Harness({ pending = false }: { pending?: boolean }) {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>Buka dialog</button>{open && <Dialog title="Konfirmasi data" onClose={() => setOpen(false)} isDismissDisabled={pending}><p>Periksa data sebelum melanjutkan.</p><button>Setujui</button></Dialog>}</>;
}

describe('Dialog', () => {
  it('menutup dengan Escape dan mengembalikan focus', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Buka dialog' });
    await user.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Konfirmasi data' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('mencegah dismissal saat mutation pending', async () => {
    const user = userEvent.setup();
    render(<Harness pending />);
    await user.click(screen.getByRole('button', { name: 'Buka dialog' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Konfirmasi data' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tutup dialog' })).toBeDisabled();
  });
});
