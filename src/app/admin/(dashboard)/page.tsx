import Link from 'next/link';
import { Suspense } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Package,
} from 'lucide-react';
import { formatBDT } from '@/data/products';
import { getAdminCmsData } from '@/lib/cms';

async function AdminDashboardContent() {
  const { data } = await getAdminCmsData();

  const totalProducts = data.products.length;
  const activeProducts = data.products.filter((p) => p.is_active !== false).length;
  const pendingOrders = data.orders.filter((o) => o.status === 'pending').length;
  const deliveredOrders = data.orders.filter(
    (o) => o.status === 'delivered'
  ).length;
  const totalRevenueBDT = data.orders
    .filter((o) => o.status === 'delivered')
    .reduce((sum, o) => sum + (Number(o.total_bdt) || 0), 0);

  const stats = [
    {
      label: 'Total Products',
      value: String(totalProducts),
      sub: `${activeProducts} active on storefront`,
      icon: Package,
      gradient: 'from-indigo-500 to-violet-600',
    },
    {
      label: 'Pending Orders',
      value: String(pendingOrders),
      sub: 'Awaiting bKash / Nagad verification',
      icon: Clock,
      gradient: 'from-amber-500 to-orange-600',
    },
    {
      label: 'Delivered Orders',
      value: String(deliveredOrders),
      sub: `${data.orders.length} total recorded orders`,
      icon: CheckCircle2,
      gradient: 'from-emerald-400 to-teal-600',
    },
    {
      label: 'Total Revenue (BDT)',
      value: formatBDT(totalRevenueBDT),
      sub: 'From delivered orders',
      icon: DollarSign,
      gradient: 'from-sky-500 to-blue-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Quick Stats Grid */}
      <section aria-label="Dashboard statistics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <article
                key={stat.label}
                className="glass-card rounded-3xl p-5 sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="theme-text-muted text-xs font-bold uppercase tracking-wider">
                      {stat.label}
                    </p>
                    <p className="theme-text-primary mt-2 text-2xl font-extrabold sm:text-3xl">
                      {stat.value}
                    </p>
                    <p className="theme-text-secondary mt-1 text-xs font-medium">
                      {stat.sub}
                    </p>
                  </div>
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${stat.gradient} text-white shadow-md`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Quick Actions + Recent Orders */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="glass-card rounded-3xl p-6 xl:col-span-8">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h1 className="theme-text-primary text-lg font-extrabold">
                Recent Orders
              </h1>
              <p className="theme-text-muted text-xs font-medium">
                Latest bKash &amp; Nagad transactions
              </p>
            </div>
            <Link
              href="/admin/orders"
              className="glass-pill theme-text-accent inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold"
            >
              <span>Manage All</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label="Recent orders table"
            className="custom-scrollbar overflow-x-auto"
          >
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="theme-divider theme-text-muted border-b uppercase tracking-wider">
                  <th className="py-2.5 pr-3 font-bold">Order ID</th>
                  <th className="py-2.5 pr-3 font-bold">Customer</th>
                  <th className="py-2.5 pr-3 font-bold">Plan</th>
                  <th className="py-2.5 pr-3 font-bold">TrxID</th>
                  <th className="py-2.5 pr-3 font-bold">Amount</th>
                  <th className="py-2.5 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/15">
                {data.orders.slice(0, 5).map((order) => (
                  <tr key={order.id}>
                    <td className="theme-text-primary py-3 pr-3 font-extrabold">
                      {order.order_number}
                    </td>
                    <td className="theme-text-secondary py-3 pr-3 font-semibold">
                      {order.customer_name}
                    </td>
                    <td className="theme-text-secondary py-3 pr-3">
                      {order.plan_summary}
                    </td>
                    <td className="theme-text-accent py-3 pr-3 font-mono font-bold">
                      {order.transaction_id}
                    </td>
                    <td className="theme-text-primary py-3 pr-3 font-extrabold">
                      {formatBDT(order.total_bdt)}
                    </td>
                    <td className="py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                          order.status === 'delivered'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : order.status === 'cancelled'
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="glass-card flex flex-col justify-between gap-4 rounded-3xl p-6 xl:col-span-4">
          <div>
            <h2 className="theme-text-primary text-lg font-extrabold">
              Quick CMS Shortcuts
            </h2>
            <p className="theme-text-muted mt-1 text-xs font-medium">
              Edit storefront content live without touching code.
            </p>

            <div className="mt-4 space-y-2.5">
              <Link
                href="/admin/products"
                className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3 text-xs font-bold transition hover:scale-[1.01]"
              >
                <span className="theme-text-primary">
                  Edit Product BDT Prices &amp; Tiers
                </span>
                <ArrowRight className="theme-text-accent h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/admin/content"
                className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3 text-xs font-bold transition hover:scale-[1.01]"
              >
                <span className="theme-text-primary">
                  Manage Reviews ({data.reviews.length}) &amp; FAQs (
                  {data.faqs.length})
                </span>
                <ArrowRight className="theme-text-accent h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/admin/settings"
                className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3 text-xs font-bold transition hover:scale-[1.01]"
              >
                <span className="theme-text-primary">
                  Update Hero Text &amp; bKash/Nagad Numbers
                </span>
                <ArrowRight className="theme-text-accent h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="glass-inset rounded-2xl p-4 text-xs">
            <p className="theme-text-primary font-extrabold">
              Active Payment Numbers
            </p>
            <p className="theme-text-secondary mt-1">
              bKash: <strong>{data.site_settings.bkash_number}</strong> · Nagad:{' '}
              <strong>{data.site_settings.nagad_number}</strong>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}
