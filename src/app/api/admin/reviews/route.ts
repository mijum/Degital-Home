import { saveReview } from '../../../../../backend/handlers/admin/content';

export async function POST(request: Request) {
  return saveReview(request);
}
