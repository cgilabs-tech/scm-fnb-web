import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../lib/api';
import { useSession } from '../lib/session';
import { replaceOperationalCache } from './db';
import { pullOperationalReferences } from './sync';

vi.mock('../lib/api', () => ({ apiRequest: vi.fn() }));
vi.mock('./db', () => ({
  applyMasterChanges: vi.fn(),
  masterCursor: vi.fn(),
  replaceOperationalCache: vi.fn(),
}));
vi.mock('./outbox', () => ({ syncOutbox: vi.fn() }));

const mockedRequest = vi.mocked(apiRequest);
const mockedReplace = vi.mocked(replaceOperationalCache);

describe('operational reference synchronization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSession.getState().setSession('token', { id: 'u1', name: 'Gudang', username: 'gudang', role: 'GD' });
  });

  it('paginates all approved POs and stores detailed records for the active owner', async () => {
    const first = Array.from({ length: 50 }, (_, index) => ({ id: `po-${index}`, nomor: `PO-${index}`, version: 1, receiptProgress: [] }));
    const second = [{ id: 'po-50', nomor: 'PO-50', version: 2, receiptProgress: [] }];
    mockedRequest.mockImplementation(async (path) => {
      if (path.includes('offset=0')) return { items: first, total: 51, limit: 50, offset: 0 };
      if (path.includes('offset=50')) return { items: second, total: 51, limit: 50, offset: 50 };
      const id = path.split('/').at(-1)!;
      return { id, nomor: id.toUpperCase(), version: 3, receiptProgress: [] };
    });
    await pullOperationalReferences('u1');
    expect(mockedRequest).toHaveBeenCalledWith('/pengadaan/po?limit=50&offset=50&status=DISETUJUI');
    expect(mockedReplace).toHaveBeenCalledWith('u1', expect.arrayContaining([expect.objectContaining({ id: 'po-50' })]));
    expect(mockedReplace.mock.calls[0][1]).toHaveLength(51);
  });

  it('does not commit a completed pull after the active user changes', async () => {
    mockedRequest.mockImplementation(async (path) => {
      if (path.startsWith('/pengadaan/po?')) return { items: [{ id: 'po-1', nomor: 'PO-1', version: 1, receiptProgress: [] }], total: 1, limit: 50, offset: 0 };
      useSession.getState().setSession('token-2', { id: 'u2', name: 'Gudang 2', username: 'gudang2', role: 'GD' });
      return { id: 'po-1', nomor: 'PO-1', version: 1, receiptProgress: [] };
    });
    await pullOperationalReferences('u1');
    expect(mockedReplace).not.toHaveBeenCalled();
  });
});
