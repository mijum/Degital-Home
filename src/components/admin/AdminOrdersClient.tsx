'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, CheckCircle2, Download, Search } from 'lucide-react';
import { formatBDT } from '@/data/products';
import type { Order, OrderStatus } from '@/types/store';

interface AdminOrdersClientProps {
  initialOrders: Order[];
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminOrdersClient({ initialOrders }: AdminOrdersClientProps) {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');
  const [exportedCsv, setExportedCsv] = useState(false);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesStatus =
        statusFilter === 'all' || order.status === statusFilter;
      const matchesQuery =
        !q ||
        order.order_number.toLowerCase().includes(q) ||
        order.customer_name.toLowerCase().includes(q) ||
        order.transaction_id.toLowerCase().includes(q) ||
        order.sender_number.toLowerCase().includes(q) ||
        order.plan_summary.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [orders, statusFilter, query]);

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o))
    );
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setToast(`Order updated to "${status}".`);
      router.refresh();
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Order ID',
      'Customer Name',
      'WhatsApp Number',
      'Email',
      'Plan Summary',
      'Payment Method',
      'Sender Number',
      'Transaction ID',
      'Total BDT',
      'Status',
      'Created At',
    ];
    const rows = filteredOrders.map((order) => [
      order.order_number,
      order.customer_name,
      order.whatsapp_number,
      order.customer_email,
      order.plan_summary,
      order.payment_method,
      order.sender_number,
      order.transaction_id,
      order.total_bdt,
      order.status,
      order.created_at,
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `digital-home-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportedCsv(true);
    setToast(`Exported ${filteredOrders.length} orders to CSV.`);
    window.setTimeout(() => setExportedCsv(false), 1200);
  };

  return (
    <div className="space-y-5">
      <div className="glass-card flex flex-col justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="theme-text-primary text-xl font-extrabold">
            Customer Orders ({orders.length})
          </h1>
          <p className="theme-text-muted mt-0.5 text-xs font-medium">
            Verify bKash / Nagad Sender Numbers &amp; TrxIDs and update delivery
            status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'pending', 'delivered', 'cancelled'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                aria-pressed={statusFilter === st}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize transition-transform duration-150 active:scale-[0.97] ${
                  statusFilter === st
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                    : 'glass-inset theme-text-secondary'
                }`}
              >
                {st}
              </button>
            )
          )}

          <button
            type="button"
            data-testid="export-orders-csv"
            onClick={handleExportCsv}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-150 active:scale-[0.97] ${
              exportedCsv
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'glass-pill theme-text-accent hover:bg-indigo-500/10'
            }`}
          >
            {exportedCsv ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exported CSV</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </>
            )}
          </button>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      <div className="glass-card rounded-3xl p-5 sm:p-6">
        <div className="mb-4 max-w-sm">
          <label htmlFor="orders-search" className="visually-hidden">
            Search orders by ID, customer, or TrxID
          </label>
          <div className="relative">
            <Search
              className="theme-text-muted pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="orders-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Order ID, Customer, TrxID..."
              className="glass-inset theme-text-primary h-10 w-full rounded-full pl-10 pr-4 text-xs font-medium"
            />
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Customer orders table"
          className="custom-scrollbar overflow-x-auto"
        >
          <table className="w-full min-w-[880px] border-collapse text-left text-xs">
            <thead>
              <tr className="theme-divider theme-text-muted border-b uppercase tracking-wider">
                <th className="py-3 pr-3 font-bold">Order ID</th>
                <th className="py-3 pr-3 font-bold">Customer</th>
                <th className="py-3 pr-3 font-bold">Plan</th>
                <th className="py-3 pr-3 font-bold">Method</th>
                <th className="py-3 pr-3 font-bold">Sender Number</th>
                <th className="py-3 pr-3 font-bold">TrxID</th>
                <th className="py-3 pr-3 font-bold">Total (৳)</th>
                <th className="py-3 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-400/15">
              {filteredOrders.map((order) => (
                <tr key={order.id}>
                  <td className="theme-text-primary py-3.5 pr-3 font-extrabold">
                    {order.order_number}
                  </td>
                  <td className="py-3.5 pr-3">
                    <p className="theme-text-primary font-bold">
                      {order.customer_name}
                    </p>
                    <p className="theme-text-muted text-[11px]">
                      {order.whatsapp_number}
                    </p>
                  </td>
                  <td className="theme-text-secondary py-3.5 pr-3 font-medium">
                    {order.plan_summary}
                  </td>
                  <td className="py-3.5 pr-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                        order.payment_method === 'bkash'
                          ? 'bg-pink-500/15 text-pink-500'
                          : 'bg-orange-500/15 text-orange-500'
                      }`}
                    >
                      {order.payment_method}
                    </span>
                  </td>
                  <td className="theme-text-secondary py-3.5 pr-3 font-mono font-semibold">
                    {order.sender_number}
                  </td>
                  <td className="theme-text-accent py-3.5 pr-3 font-mono font-bold">
                    {order.transaction_id}
                  </td>
                  <td className="theme-text-primary py-3.5 pr-3 font-extrabold">
                    {formatBDT(order.total_bdt)}
                  </td>
                  <td className="py-3.5">
                    <label
                      htmlFor={`status-${order.id}`}
                      className="visually-hidden"
                    >
                      Status for {order.order_number}
                    </label>
                    <select
                      id={`status-${order.id}`}
                      value={order.status}
                      onChange={(e) =>
                        handleStatusChange(
                          order.id,
                          e.target.value as OrderStatus
                        )
                      }
                      className="glass-pill theme-text-primary rounded-full px-3 py-1 text-xs font-bold capitalize"
                    >
                      <option value="pending" className="bg-[Canvas] text-[CanvasText]">
                        Pending
                      </option>
                      <option value="delivered" className="bg-[Canvas] text-[CanvasText]">
                        Delivered
                      </option>
                      <option value="cancelled" className="bg-[Canvas] text-[CanvasText]">
                        Cancelled
                      </option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
