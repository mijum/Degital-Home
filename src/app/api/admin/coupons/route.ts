import { listCoupons, saveCoupon } from '../../../../../backend/handlers/admin/coupons';

export async function GET() {
  return listCoupons();
}

export async function POST(request: Request) {
  return saveCoupon(request);
}
