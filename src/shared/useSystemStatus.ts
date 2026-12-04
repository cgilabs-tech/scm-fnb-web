import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { systemApi } from '../lib/api';

export type SystemStatus = 'MEMERIKSA' | 'TERSEDIA' | 'OFFLINE' | 'GANGGUAN';

export function useSystemStatus() {
  const [online, setOnline] = useState(() => navigator.onLine);
  const query = useQuery({
    queryKey: ['system', 'health', 'ready'],
    queryFn: ({ signal }) => systemApi.ready(signal),
    enabled: online,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    if (online) void query.refetch();
  }, [online]);

  const status: SystemStatus = !online
    ? 'OFFLINE'
    : query.isPending || query.isFetching && !query.data
      ? 'MEMERIKSA'
      : query.isError
        ? 'GANGGUAN'
        : 'TERSEDIA';

  return {
    status,
    checkedAt: query.data?.timestamp,
    retry: query.refetch,
  };
}
