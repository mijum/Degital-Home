import { listAdminProducts, saveProduct } from '../../../../../backend/handlers/admin/products';

export async function GET() {
  return listAdminProducts();
}

export async function POST(request: Request) {
  return saveProduct(request);
}
