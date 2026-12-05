/**
 * UI state shared across pages: the theme and the global "add / edit expense" dialog
 * (opened from the top bar, dashboard and transactions page).
 */
import { create } from 'zustand';

function readTheme() {
  try {
    return localStorage.getItem('fg-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export const useUI = create((set, get) => ({
  theme: readTheme(),
  toggleTheme() {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem('fg-theme', next);
    } catch {
      // private mode: the choice simply is not remembered
    }
    set({ theme: next });
  },

  expenseDialog: { open: false, expense: null },
  openExpenseDialog(expense = null) {
    set({ expenseDialog: { open: true, expense } });
  },
  closeExpenseDialog() {
    set({ expenseDialog: { open: false, expense: null } });
  },

  mobileNavOpen: false,
  setMobileNav(open) {
    set({ mobileNavOpen: open });
  },
}));
