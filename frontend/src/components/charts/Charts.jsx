/**
 * Chart wrappers around Recharts. Charts only DRAW numbers the backend already computed.
 * Each chart also has a text alternative (aria-label + the tables next to it) for accessibility.
 */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { inr, inrShort } from '../../lib/format';

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
      {label && <p className="mb-1 font-medium">{label}</p>}
      {payload.map((p) => (
        <p key={p.dataKey ?? p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.payload?.color }} aria-hidden="true" />
          <span className="muted">{p.name}:</span>
          <span className="font-medium">{inr(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

/** Donut of spending by category. `data`: [{category, amount, color}] */
export function CategoryDonut({ data, height = 240 }) {
  const rows = data.map((d) => ({ name: d.category, value: Number(d.amount), color: d.color }));
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <div style={{ height }} className="relative" role="img" aria-label={`Spending by category, total ${inr(total)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={1.5} stroke="none" isAnimationActive={false}>
            {rows.map((r) => (
              <Cell key={r.name} fill={r.color} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="muted text-xs">Total</span>
        <span className="text-lg font-semibold">{inr(total)}</span>
      </div>
    </div>
  );
}

/** Income vs expenses bars. `data`: [{label, income, expenses}] */
export function IncomeExpenseBars({ data, height = 260 }) {
  const rows = data.map((d) => ({ label: d.label, Income: Number(d.income), Spending: Number(d.expenses) }));
  return (
    <div style={{ height }} role="img" aria-label="Income and spending by period">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis tickFormatter={inrShort} tickLine={false} axisLine={false} width={64} />
          <Tooltip content={<ChartTooltip />} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Income" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="Spending" fill="#f97316" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Daily spending as an area chart. `data`: [{label, expenses}] */
export function SpendingArea({ data, height = 260 }) {
  const rows = data.map((d) => ({ label: d.label, Spending: Number(d.expenses) }));
  return (
    <div style={{ height }} role="img" aria-label="Spending over time">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#059669" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} />
          <YAxis tickFormatter={inrShort} tickLine={false} axisLine={false} width={64} />
          <Tooltip content={<ChartTooltip />} />
          <Area type="monotone" dataKey="Spending" stroke="#059669" strokeWidth={2} fill="url(#spendFill)" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Budget history bars: budget vs spent per month. `data`: [{label, budget, spent}] */
export function BudgetHistoryBars({ data, height = 240 }) {
  const rows = data.map((d) => ({ label: d.label, Budget: d.budget == null ? 0 : Number(d.budget), Spent: Number(d.spent) }));
  return (
    <div style={{ height }} role="img" aria-label="Budget compared with spending per month">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis tickFormatter={inrShort} tickLine={false} axisLine={false} width={64} />
          <Tooltip content={<ChartTooltip />} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Budget" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          <Bar dataKey="Spent" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
