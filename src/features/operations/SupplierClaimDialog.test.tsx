import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { resourceApi } from '../../lib/api';
import { SupplierClaimDialog } from './SupplierClaimDialog';

it('loads effective rejected QC items and submits a manual claim',async()=>{vi.spyOn(resourceApi,'receiptQc').mockResolvedValue({id:'qc1',items:[{itemId:'i1',bahanNama:'Beras',rejectedQuantity:'1.000'},{itemId:'i2',bahanNama:'Minyak',rejectedQuantity:'0.000'}]});const submit=vi.fn();render(<SupplierClaimDialog record={{id:'r1'}} pending={false} onCancel={()=>undefined} onSubmit={submit}/>);await screen.findByRole('option',{name:/Beras/,hidden:true});expect(screen.queryByRole('option',{name:/Minyak/,hidden:true})).not.toBeInTheDocument();const user=userEvent.setup();await user.type(screen.getByLabelText('Alasan *'),'Klaim manual');await user.click(screen.getByRole('button',{name:'Buat klaim'}));await waitFor(()=>expect(submit).toHaveBeenCalledWith({data:{itemId:'i1',alasan:'Klaim manual',dampakKomersial:false}}));});
