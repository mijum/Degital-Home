'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCircle2,
  Download,
  Save,
  Search,
} from 'lucide-react';
import { formatBDT } from '@/data/products';
import type { Order, OrderStatus } from '@/types/store';

interface AdminOrdersClientProps {
  initialOrders: Order[];
  verificationSeals?: Record<string, string>;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminOrdersClient({
  initialOrders,
  verificationSeals = {},
}: AdminOrdersClientProps) {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialOrders.map((o) => [o.id, o.admin_note ?? '']))
  );
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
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

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (
      filteredOrders.length > 0 &&
      filteredOrders.every((o) => selectedIds.includes(o.id))
    ) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredOrders.map((o) => o.id));
    }
  };

  const handleBulkStatus = async (status: OrderStatus) => {
    if (selectedIds.length === 0) return;
    setError('');
    setToast('');
    try {
      const res = await fetch('/api/admin/orders/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedIds, status }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        updatedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || 'Bulk order update failed.');
        return;
      }
      const idSet = new Set(selectedIds);
      setOrders((prev) =>
        prev.map((o) => (idSet.has(o.id) ? { ...o, status } : o))
      );
      setSelectedIds([]);
      setToast(`Updated ${json.updatedCount ?? idSet.size} orders to "${status}".`);
      router.refresh();
    } catch {
      setError('Network error during bulk order update.');
    }
  };

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    const previousStatus = orders.find((o) => o.id === orderId)?.status;
    setError('');
    setToast('');
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o))
    );
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (previousStatus !== undefined) {
          setOrders((prev) =>
            prev.map((o) =>
              o.id === orderId ? { ...o, status: previousStatus } : o
            )
          );
        }
        setError(json.error || 'Failed to update order status.');
        return;
      }
      setToast(`Order updated to "${status}".`);
      router.refresh();
    } catch {
      if (previousStatus !== undefined) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId ? { ...o, status: previousStatus } : o
          )
        );
      }
      setError('Network error while updating order status.');
    }
  };

  const handleSaveNote = async (orderId: string) => {
    const note = noteDrafts[orderId] ?? '';
    setSavingNoteId(orderId);
    setError('');
    setToast('');
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ admin_note: note }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        order?: Order;
        error?: string;
      };
      if (!res.ok || !json.order) {
        setError(json.error || 'Failed to save internal note.');
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? json.order! : o))
      );
      setToast(`Saved internal note for ${json.order.order_number}.`);
      router.refresh();
    } catch {
      setError('Network error saving internal note.');
    } finally {
      setSavingNoteId(null);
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
      'Admin Note',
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
      order.admin_note ?? '',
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
            Verify bKash / Nagad TrxIDs, add internal notes, and bulk-update delivery status.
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

      {error && (
        <div
          role="alert"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30"
        >
          <span>{error}</span>
        </div>
      )}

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
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative max-w-sm flex-1">
            <label htmlFor="orders-search" className="visually-hidden">
              Search orders by ID, customer, or TrxID
            </label>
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

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="theme-text-primary text-xs font-bold">
                {selectedIds.length} selected:
              </span>
              <button
                type="button"
                onClick={() => handleBulkStatus('delivered')}
                className="rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white"
              >
                Mark Delivered
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus('pending')}
                className="rounded-full bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-white"
              >
                Mark Pending
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus('cancelled')}
                className="rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white"
              >
                Mark Cancelled
              </button>
            </div>
          )}
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Customer orders table"
          className="custom-scrollbar overflow-x-auto"
        >
          <table className="w-full min-w-[980px] border-collapse text-left text-xs">
            <thead>
              <tr className="theme-divider theme-text-muted border-b uppercase tracking-wider">
                <th className="py-3 pr-3 font-bold">
                  <input
                    type="checkbox"
                    aria-label="Select all orders"
                    checked={
                      filteredOrders.length > 0 &&
                      filteredOrders.every((o) => selectedIds.includes(o.id))
                    }
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className="py-3 pr-3 font-bold">Order ID</th>
                <th className="py-3 pr-3 font-bold">Customer</th>
                <th className="py-3 pr-3 font-bold">Plan</th>
                <th className="py-3 pr-3 font-bold">Method / TrxID</th>
                <th className="py-3 pr-3 font-bold">Total (৳)</th>
                <th className="py-3 pr-3 font-bold">Internal Note</th>
                <th className="py-3 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-400/15">
              {filteredOrders.map((order) => (
                <tr key={order.id}>
                  <td className="py-3.5 pr-3">
                    <input
                      type="checkbox"
                      aria-label={`Select order ${order.order_number}`}
                      checked={selectedIds.includes(order.id)}
                      onChange={() => toggleSelect(order.id)}
                    />
                  </td>
                  <td className="theme-text-primary py-3.5 pr-3 font-extrabold">
                    <p>{order.order_number}</p>
                    <p className="theme-text-muted font-mono text-[10px] font-semibold">
                      {order.id}
                    </p>
                    {verificationSeals[order.id] && (
                      <span className="mt-1 inline-flex rounded-full bg-indigo-500/12 px-2 py-0.5 font-mono text-[10px] font-extrabold text-indigo-600 ring-1 ring-indigo-500/25 dark:text-indigo-300">
                        {verificationSeals[order.id]}
                      </span>
                    )}
                    <p className="theme-text-muted mt-0.5 text-[10px] font-medium">
                      {new Date(order.created_at).toLocaleDateString('en-BD')}
                    </p>
                  </td>
                  <td className="py-3.5 pr-3">
                    <p className="theme-text-primary font-bold">
                      {order.customer_name}
                    </p>
                    <p className="theme-text-muted text-[11px]">
                      {order.whatsapp_number}
                    </p>
                  </td>
                  <td className="theme-text-secondary max-w-[200px] py-3.5 pr-3 font-medium">
                    {order.plan_summary}
                  </td>
                  <td className="py-3.5 pr-3">
                    <span
                      className={`mr-1.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        order.payment_method === 'bkash'
                          ? 'bg-pink-500/15 text-pink-500'
                          : 'bg-orange-500/15 text-orange-500'
                      }`}
                    >
                      {order.payment_method}
                    </span>
                    <span className="theme-text-accent font-mono font-bold">
                      {order.transaction_id}
                    </span>
                  </td>
                  <td className="theme-text-primary py-3.5 pr-3 text-sm font-extrabold tabular-nums">
                    {formatBDT(order.total_bdt)}
                  </td>
                  <td className="py-3.5 pr-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        aria-label={`Internal note for ${order.order_number}`}
                        placeholder="Add note..."
                        value={noteDrafts[order.id] ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [order.id]: e.target.value,
                          }))
                        }
                        className="glass-inset theme-text-primary h-8 w-36 rounded-xl px-2.5 text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={savingNoteId === order.id}
                        onClick={() => handleSaveNote(order.id)}
                        aria-label={`Save note for ${order.order_number}`}
                        className="glass-pill theme-text-accent flex h-8 w-8 items-center justify-center rounded-xl"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                  <td className="py-3.5">
                    <select
                      aria-label={`Status for order ${order.order_number}`}
                      value={order.status}
                      onChange={(e) =>
                        handleStatusChange(
                          order.id,
                          e.target.value as OrderStatus
                        )
                      }
                      className={`glass-pill cursor-pointer rounded-full px-3 py-1.5 text-xs font-extrabold capitalize ${
                        order.status === 'delivered'
                          ? 'text-emerald-500'
                          : order.status === 'cancelled'
                            ? 'text-rose-500'
                            : 'text-amber-500'
                      }`}
                    >
                      <option
                        value="pending"
                        className="bg-[Canvas] text-[CanvasText]"
                      >
                        Pending
                      </option>
                      <option
                        value="delivered"
                        className="bg-[Canvas] text-[CanvasText]"
                      >
                        Delivered
                      </option>
                      <option
                        value="cancelled"
                        className="bg-[Canvas] text-[CanvasText]"
                      >
                        Cancelled
                      </option>
                    </select>
                  </td>
                </tr>
              ))}
              {filteredOrders.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="theme-text-muted py-10 text-center text-xs font-semibold"
                  >
                    {orders.length === 0
                      ? 'No orders yet. New orders will appear here.'
                      : 'No orders matched your filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
