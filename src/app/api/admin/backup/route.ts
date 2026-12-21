import { exportCmsBackup, restoreCmsBackup } from '../../../../../backend/handlers/admin/content';

export async function GET() {
  return exportCmsBackup();
}

export async function POST(request: Request) {
  return restoreCmsBackup(request);
}
