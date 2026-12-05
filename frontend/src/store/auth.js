/**
 * Who is logged in. Zustand is a tiny global store: any component can read `user`
 * and React re-renders it when the value changes.
 *
 * status:
 *   'loading' – the app just opened and is asking the backend "is my refresh cookie still valid?"
 *   'authed'  – logged in, `user` is set
 *   'guest'   – not logged in
 */
import { create } from 'zustand';
import { api, refreshSession, setAccessToken, setSessionExpiredHandler } from '../lib/api';
import { queryClient } from '../lib/queryClient';

export const useAuth = create((set, get) => ({
  status: 'loading',
  user: null,

  /** Called once when the app opens: restores the session from the refresh cookie. */
  async bootstrap() {
    try {
      const data = await refreshSession();
      set({ status: 'authed', user: data.user });
    } catch {
      setAccessToken(null);
      set({ status: 'guest', user: null });
    }
  },

  async login(email, password) {
    const { data } = await api.post('/auth/login', { email, password });
    get()._start(data);
    return data.user;
  },

  async register(name, email, password) {
    const { data } = await api.post('/auth/register', { name, email, password });
    get()._start(data);
    return data.user;
  },

  /** After a password change the backend returns fresh tokens (old ones are revoked). */
  applyTokens(data) {
    get()._start(data);
  },

  setUser(user) {
    set({ user });
  },

  async logout() {
    try {
      await api.post('/auth/logout'); // revokes every token on the server and clears the cookie
    } catch {
      // Even if the network fails, forget the session locally.
    }
    get()._end();
  },

  /** Clears everything held in memory: token, user and all cached API data (fix for S6). */
  _end() {
    setAccessToken(null);
    queryClient.clear();
    set({ status: 'guest', user: null });
  },

  _start(data) {
    queryClient.clear(); // never show the previous user's cached data
    setAccessToken(data.access_token);
    set({ status: 'authed', user: data.user });
  },
}));

// When a refresh fails in the middle of using the app, end the session cleanly.
setSessionExpiredHandler(() => {
  if (useAuth.getState().status === 'authed') useAuth.getState()._end();
});
