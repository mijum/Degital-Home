import { blockOrderListing, submitOrder } from '../../../../backend/handlers/orders';

export async function GET() {
  return blockOrderListing();
}

export async function POST(request: Request) {
  return submitOrder(request);
}
