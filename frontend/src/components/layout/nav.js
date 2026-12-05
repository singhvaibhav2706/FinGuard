import { Bell, Bot, CircleHelp, LayoutDashboard, PieChart, Receipt, User, Wallet, Target } from 'lucide-react';

export const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/transactions', label: 'Expenses', icon: Receipt },
  { to: '/income', label: 'Income', icon: Wallet },
  { to: '/budget', label: 'Budget', icon: Target },
  { to: '/reports', label: 'Reports', icon: PieChart },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/finbot', label: 'FinBot', icon: Bot },
];

export const NAV_SECONDARY = [
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/faq', label: 'Help & FAQ', icon: CircleHelp },
];
