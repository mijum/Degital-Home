import { Suspense } from 'react';
import { AdminOrdersClient } from '@/components/admin/AdminOrdersClient';
import { getAdminCmsData } from '@/lib/cms';
import { computeOrderVerificationSeal } from '../../../../../backend/lib/order-verification';

async function AdminOrdersLoader() {
  const { data } = await getAdminCmsData();
  const verificationSeals = Object.fromEntries(
    data.orders.map((order) => [
      order.id,
      computeOrderVerificationSeal({
        orderId: order.id,
        referenceCode: order.order_number,
        totalBdt: order.total_bdt,
        paymentMethod: order.payment_method,
        transactionId: order.transaction_id,
        whatsappNumber: order.whatsapp_number,
      }),
    ])
  );
  return (
    <AdminOrdersClient
      initialOrders={data.orders}
      verificationSeals={verificationSeals}
    />
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminOrdersLoader />
    </Suspense>
  );
}
