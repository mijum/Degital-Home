import Link from 'next/link';
import { Suspense } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Package,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { PurgeCacheButton } from '@/components/admin/PurgeCacheButton';
import { formatBDT } from '@/data/products';
import { getAdminCmsData } from '@/lib/cms';

async function AdminDashboardContent() {
  const { data, source } = await getAdminCmsData();

  const totalProducts = data.products.length;
  const activeProducts = data.products.filter(
    (p) => p.is_active !== false
  ).length;
  const pendingOrders = data.orders.filter(
    (o) => o.status === 'pending'
  ).length;
  const deliveredOrders = data.orders.filter(
    (o) => o.status === 'delivered'
  ).length;
  const totalRevenueBDT = data.orders
    .filter((o) => o.status === 'delivered')
    .reduce((sum, o) => sum + (Number(o.total_bdt) || 0), 0);
  const coupons = data.coupons ?? [];
  const activeCoupons = coupons.filter((c) => c.is_active).length;

  const stats = [
    {
      label: 'Active Subscriptions',
      value: `${activeProducts}/${totalProducts}`,
      sub: 'Live on storefront catalog',
      icon: Package,
      gradient: 'from-indigo-500 to-violet-600',
    },
    {
      label: 'Pending Orders',
      value: String(pendingOrders),
      sub: 'Awaiting bKash / Nagad check',
      icon: Clock,
      gradient: 'from-amber-500 to-orange-600',
    },
    {
      label: 'Delivered Orders',
      value: String(deliveredOrders),
      sub: `${data.orders.length} total recorded`,
      icon: CheckCircle2,
      gradient: 'from-emerald-400 to-teal-600',
    },
    {
      label: 'Total Revenue',
      value: formatBDT(totalRevenueBDT),
      sub: 'From delivered orders',
      icon: DollarSign,
      gradient: 'from-sky-500 to-blue-600',
    },
    {
      label: 'Active Coupons',
      value: String(activeCoupons),
      sub: `${coupons.length} total promo codes`,
      icon: Tag,
      gradient: 'from-pink-500 to-rose-600',
    },
  ];

  const recentActivity = [
    ...data.orders.slice(0, 3).map((o) => ({
      id: `act-ord-${o.id}`,
      title: `Order ${o.order_number} (${o.status})`,
      meta: `${o.customer_name} · ${formatBDT(o.total_bdt)}`,
      date: o.created_at,
      href: '/admin/orders',
    })),
    ...data.reviews.slice(0, 2).map((r) => ({
      id: `act-rev-${r.id}`,
      title: `Review by ${r.customer_name} (${r.rating}★)`,
      meta: r.plan_tag,
      date: r.created_at,
      href: '/admin/content',
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-6">
      {/* 5 Live KPI Cards */}
      <section aria-label="Dashboard statistics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <article
                key={stat.label}
                className="glass-card rounded-3xl p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="theme-text-muted text-[11px] font-bold uppercase tracking-wider">
                      {stat.label}
                    </p>
                    <p className="theme-text-primary mt-2 text-2xl font-extrabold tabular-nums">
                      {stat.value}
                    </p>
                    <p className="theme-text-secondary mt-1 text-xs font-medium">
                      {stat.sub}
                    </p>
                  </div>
                  <div
                    className={`glossy-medallion flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${stat.gradient} text-white shadow-md`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* WordPress "At a Glance" & "Site Health" + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="glass-card rounded-3xl p-6 xl:col-span-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="theme-chip flex h-9 w-9 items-center justify-center rounded-xl">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h1 className="theme-text-primary text-base font-extrabold">
                  At a Glance &amp; Site Health
                </h1>
                <p className="theme-text-muted text-xs font-medium">
                  Live CMS storage, security posture &amp; cache controls
                </p>
              </div>
            </div>

            <PurgeCacheButton />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="glass-inset rounded-2xl p-3.5 text-xs">
              <p className="theme-text-muted text-[10px] font-bold uppercase tracking-wider">
                CMS Storage Mode
              </p>
              <p className="theme-text-emerald mt-1 text-sm font-extrabold">
                {source === 'supabase'
                  ? '● Supabase PostgreSQL'
                  : '● Local Atomic JSON Store'}
              </p>
              <p className="theme-text-secondary mt-1 text-[11px]">
                {data.reviews.length} reviews · {data.faqs.length} FAQs ·{' '}
                {coupons.length} coupons
              </p>
            </div>

            <div className="glass-inset rounded-2xl p-3.5 text-xs">
              <p className="theme-text-muted text-[10px] font-bold uppercase tracking-wider">
                Cache &amp; Security
              </p>
              <p className="theme-text-primary mt-1 text-sm font-extrabold">
                &apos;use cache&apos; + revalidateTag()
              </p>
              <p className="theme-text-secondary mt-1 text-[11px]">
                HMAC Session · CSRF · Rate Limit · CSP Active
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Link
              href="/admin/products"
              className="glass-inset theme-text-primary flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-bold hover:text-indigo-500"
            >
              <span>Products</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/admin/media"
              className="glass-inset theme-text-primary flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-bold hover:text-indigo-500"
            >
              <span>Media</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/admin/pages"
              className="glass-inset theme-text-primary flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-bold hover:text-indigo-500"
            >
              <span>Pages</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/admin/appearance"
              className="glass-inset theme-text-primary flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-bold hover:text-indigo-500"
            >
              <span>Appearance</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/admin/coupons"
              className="glass-inset theme-text-primary flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-bold hover:text-indigo-500"
            >
              <span>Coupons</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/admin/tools"
              className="glass-inset theme-text-primary flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-bold hover:text-indigo-500"
            >
              <span>Backups</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section className="glass-card rounded-3xl p-6 xl:col-span-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="theme-text-primary text-base font-extrabold">
                  Recent Activity Feed
                </h2>
                <p className="theme-text-muted text-xs font-medium">
                  Latest orders and customer reviews
                </p>
              </div>
            </div>
            <Link
              href="/admin/orders"
              className="glass-pill theme-text-accent inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold"
            >
              <span>Orders</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {recentActivity.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="glass-inset flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5 transition hover:scale-[1.01]"
              >
                <div className="min-w-0">
                  <p className="theme-text-primary truncate text-xs font-extrabold">
                    {item.title}
                  </p>
                  <p className="theme-text-muted truncate text-[11px] font-medium">
                    {item.meta}
                  </p>
                </div>
                <span className="theme-text-muted shrink-0 text-[10px] font-semibold">
                  {item.date.slice(0, 10)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Orders Table */}
      <section className="glass-card rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="theme-text-primary text-lg font-extrabold">
              Recent Orders
            </h2>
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
              {data.orders.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="theme-text-muted py-10 text-center text-xs font-semibold"
                  >
                    No orders yet. New orders will appear here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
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
