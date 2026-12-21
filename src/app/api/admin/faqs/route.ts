import { saveFaq } from '../../../../../backend/handlers/admin/content';

export async function POST(request: Request) {
  return saveFaq(request);
}
