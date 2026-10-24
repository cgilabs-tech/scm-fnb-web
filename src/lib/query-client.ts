import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

export const queryKeys = {
  screen: (key: string, params: object) => ['screen', key, params] as const,
  dashboard: (date: string) => ['monitoring', 'dashboard', date] as const,
  rbac: ['fondasi', 'rbac'] as const,
  outbox: ['field', 'outbox'] as const,
};
