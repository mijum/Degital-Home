import { NextResponse } from 'next/server';
import { listCustomerOrdersRecord } from '../../../../../backend/lib/cms-store';
import { getCustomerSession } from '../../../../../backend/lib/customer-auth';

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401 }
    );
  }

  const orders = await listCustomerOrdersRecord({
    customerId: session.sub,
    customerEmail: session.email,
  });
  return NextResponse.json({
    ok: true,
    orders: orders.map((o) => ({
      id: o.id,
      order_number: o.order_number,
      plan_summary: o.plan_summary,
      total_bdt: o.total_bdt,
      payment_method: o.payment_method,
      transaction_id: o.transaction_id,
      status: o.status,
      created_at: o.created_at,
    })),
  });
}
