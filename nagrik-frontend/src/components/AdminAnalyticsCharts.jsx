import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell
} from 'recharts';

const CATEGORY_COLORS = ['#1e3a8a', '#2563eb', '#0284c7', '#0d9488', '#d97706', '#dc2626', '#475569', '#15803d'];

export default function AdminAnalyticsCharts({ categoryAnalytics = [], totalActual = 0 }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-white p-6 rounded-lg border border-slate-200 shadow-sm space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Category-Wise Volume & Resolution Chart
          </h2>
          <p className="text-xs text-slate-600">Live breakdown across active grievance records</p>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryAnalytics}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#475569" />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#475569" />
              <Tooltip />
              <Bar dataKey="total" name="Total Complaints" radius={[4, 4, 0, 0]}>
                {categoryAnalytics.map((entry, idx) => (
                  <Cell key={entry.name} fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} />
                ))}
              </Bar>
              <Bar dataKey="resolved" name="Resolved" fill="#15803d" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="lg:col-span-5 bg-white p-6 rounded-lg border border-slate-200 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-2">
          Category Breakdown Table
        </h2>
        <div className="space-y-2.5 text-xs">
          {categoryAnalytics.map((cat) => {
            const pct = totalActual > 0 ? Math.round((cat.total / totalActual) * 100) : 0;
            return (
              <div key={cat.name} className="p-2.5 rounded border border-slate-200 bg-slate-50 space-y-1">
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>{cat.name}</span>
                  <span className="font-mono">
                    {cat.total} ({pct}%)
                  </span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-blue-900 h-full" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>
                    Resolved: <strong>{cat.resolved}</strong>
                  </span>
                  <span>
                    High Priority: <strong className="text-red-700">{cat.highPriority}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

