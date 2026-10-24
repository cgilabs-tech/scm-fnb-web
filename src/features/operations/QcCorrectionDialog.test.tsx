import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { resourceApi } from '../../lib/api';
import { QcCorrectionDialog } from './QcCorrectionDialog';

it('submits the effective QC version for If-Match',async()=>{vi.spyOn(resourceApi,'receiptQc').mockResolvedValue({id:'qc-1',version:4,items:[{itemId:'i1',bahanNama:'Beras',passedQuantity:'2',rejectedQuantity:'1'}]});const submit=vi.fn();render(<QcCorrectionDialog record={{id:'r1'}} pending={false} onCancel={()=>undefined} onSubmit={submit}/>);const user=userEvent.setup();await screen.findByText('Beras');await user.type(screen.getByLabelText('Alasan *'),'Koreksi hasil');await user.click(screen.getByRole('button',{name:'Simpan koreksi QC'}));await waitFor(()=>expect(submit).toHaveBeenCalled());expect(submit.mock.calls[0][0].data.parentVersion).toBe(4);});
