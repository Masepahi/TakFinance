"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatNumber } from "@/lib/format/numbers";

const COLORS = ["#74472f", "#b45309", "#15803d", "#1d4ed8", "#9333ea", "#b91c1c", "#78716c", "#0e7490"];
const faTick = (value: number | string) => formatNumber(Number(value), { fractionDigits: 0 });

export function SalesTrendChart({ data }: { data: Array<{ label: string; revenue: number; profit: number }> }) {
  return (
    <div className="h-64 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={faTick} width={64} />
          <Tooltip formatter={(value) => formatNumber(Number(value)) + " تومان"} />
          <Legend />
          <Line type="monotone" dataKey="revenue" name="فروش خالص" stroke="#74472f" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="profit" name="سود ناخالص" stroke="#15803d" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SimpleBarChart({ data, height = 240, color = "#74472f", unit = "تومان" }: { data: Array<{ label: string; value: number; color?: string }>; height?: number; color?: string; unit?: string }) {
  return (
    <div style={{ height }} className="w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={50} />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={faTick} width={60} />
          <Tooltip formatter={(value) => (unit ? formatNumber(Number(value)) + " " + unit : formatNumber(Number(value)))} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]}>
            {data.map((d, i) => <Cell key={i} fill={d.color ?? color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PaymentPieChart({ data }: { data: Array<{ name: string; value: number }> }) {
  if (data.length === 0) return <p className="py-8 text-center text-xs text-muted">پرداختی در این بازه ثبت نشده است.</p>;
  return (
    <div className="h-56 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" outerRadius={78} label={(entry) => entry.name}>
            {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Pie>
          <Tooltip formatter={(value) => formatNumber(Number(value)) + " تومان"} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BusyHoursChart({ data }: { data: Array<{ hour: string; value: number }> }) {
  return (
    <div className="h-56 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={28} />
          <Tooltip formatter={(value) => formatNumber(Number(value)) + " سفارش"} labelFormatter={(l) => `ساعت ${l}`} />
          <Bar dataKey="value" fill="#1d4ed8" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
