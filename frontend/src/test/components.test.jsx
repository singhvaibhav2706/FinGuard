/** Component tests: the user's view of forms and route guards, with the network mocked. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { api } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { useAuth } from '../store/auth';
import { ExpenseForm } from '../components/forms/ExpenseDialog';
import { RequireAuth } from '../components/layout/Guards';
import { LoginPage } from '../pages/AuthPages';
import { ConfirmDialog } from '../components/ui/Modal';

const META = {
  expense_categories: [{ name: 'Food', color: '#F97316', is_transfer: false }, { name: 'Investment', color: '#22C55E', is_transfer: true }],
  payment_methods: ['cash', 'upi'],
  income_sources: ['Salary'],
  user_types: ['student'],
  investment_types: ['SIP'],
  recurrence_types: ['daily', 'weekly', 'monthly'],
};

function wrap(ui, path = '/') {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  queryClient.clear();
  queryClient.setQueryData(['meta'], META);
  vi.restoreAllMocks();
});

describe('ExpenseForm', () => {
  it('blocks invalid input without calling the server', async () => {
    const post = vi.spyOn(api, 'post');
    wrap(<ExpenseForm onClose={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }));
    expect(await screen.findByText('Amount is required')).toBeInTheDocument();
    expect(screen.getByText('Choose a category')).toBeInTheDocument();
    expect(screen.getByLabelText(/Amount/)).toHaveAttribute('aria-invalid', 'true');
    expect(post).not.toHaveBeenCalled();
  });

  it('sends a clean payload and closes on success', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { id: 1 } });
    const onClose = vi.fn();
    wrap(<ExpenseForm onClose={onClose} />);
    await userEvent.type(screen.getByLabelText(/Amount/), '249.50');
    await userEvent.selectOptions(screen.getByLabelText(/Category/), 'Food');
    await userEvent.type(screen.getByLabelText('Description'), '  Lunch  ');
    await userEvent.click(screen.getByRole('switch', { name: /Repeats automatically/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }));
    expect(post).toHaveBeenCalledWith('/expenses', expect.objectContaining({
      amount: '249.50', category: 'Food', description: 'Lunch', notes: null, is_recurring: true, recurrence_type: 'monthly',
    }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('uses PATCH when editing and hides the repeat switch for generated copies', async () => {
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: {} });
    const copy = { id: 7, amount: 500, category: 'Food', expense_date: '2026-12-01', payment_method: 'cash', recurrence_source_id: 3, is_recurring: false };
    wrap(<ExpenseForm expense={copy} onClose={() => {}} />);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(patch).toHaveBeenCalledWith('/expenses/7', expect.not.objectContaining({ is_recurring: expect.anything() }));
  });
});

describe('LoginPage', () => {
  it('shows the server error on wrong credentials', async () => {
    vi.spyOn(api, 'post').mockRejectedValue({ response: { status: 401, data: { detail: 'Invalid email or password' } } });
    wrap(<LoginPage />);
    await userEvent.type(screen.getByLabelText(/Email/), 'a@b.co');
    await userEvent.type(screen.getByLabelText(/Password/), 'whatever1');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });
});

describe('RequireAuth', () => {
  const routes = (
    <Routes>
      <Route element={<RequireAuth />}><Route path="/dashboard" element={<p>Secret dashboard</p>} /></Route>
      <Route path="/login" element={<p>Login screen</p>} />
      <Route path="/onboarding" element={<p>Onboarding screen</p>} />
    </Routes>
  );
  it('sends guests to login', () => {
    useAuth.setState({ status: 'guest', user: null });
    wrap(routes, '/dashboard');
    expect(screen.getByText('Login screen')).toBeInTheDocument();
  });
  it('sends new users to onboarding', () => {
    useAuth.setState({ status: 'authed', user: { id: 1, name: 'A', onboarded_at: null } });
    wrap(routes, '/dashboard');
    expect(screen.getByText('Onboarding screen')).toBeInTheDocument();
  });
  it('lets onboarded users in', () => {
    useAuth.setState({ status: 'authed', user: { id: 1, name: 'A', onboarded_at: '2026-12-01T00:00:00Z' } });
    wrap(routes, '/dashboard');
    expect(screen.getByText('Secret dashboard')).toBeInTheDocument();
  });
});

describe('ConfirmDialog', () => {
  it('is an accessible modal that closes on Escape', async () => {
    const onClose = vi.fn();
    render(<ConfirmDialog open onClose={onClose} onConfirm={() => {}} title="Delete this?" message="Gone forever." />);
    const dialog = screen.getByRole('dialog', { name: 'Delete this?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});
