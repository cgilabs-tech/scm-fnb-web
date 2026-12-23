import { create } from 'zustand';
import type { RolePermissions, SessionUser } from './contract';

interface SessionState {
  accessToken: string | null;
  user: SessionUser | null;
  refreshPromise: Promise<string | null> | null;
  setSession: (accessToken: string, user: SessionUser) => void;
  setToken: (accessToken: string) => void;
  setUserName: (name: string) => void;
  setPermissions: (permissions: RolePermissions) => void;
  setRefreshPromise: (promise: Promise<string | null> | null) => void;
  clear: () => void;
}

export const useSession = create<SessionState>((set) => ({
  accessToken: null,
  user: null,
  refreshPromise: null,
  setSession: (accessToken, user) => set({ accessToken, user }),
  setToken: (accessToken) => set({ accessToken }),
  setUserName: (name) => set((state) => ({ user: state.user ? { ...state.user, name } : null })),
  setPermissions: (permissions) => set((state) => ({ user: state.user ? { ...state.user, permissions } : null })),
  setRefreshPromise: (refreshPromise) => set({ refreshPromise }),
  clear: () => set({ accessToken: null, user: null, refreshPromise: null }),
}));
