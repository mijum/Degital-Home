import { NextResponse } from 'next/server';
import {
  getCustomerSession,
  updateCustomerPassword,
} from '../../../../../backend/lib/customer-auth';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { isPlainObject } from '../../../../../backend/lib/validation';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { error: 'Please sign in or open your reset link first.' },
      { status: 401 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!isPlainObject(rawBody)) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const password = typeof rawBody.password === 'string' ? rawBody.password : '';
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: 'New password must be between 8 and 128 characters.' },
      { status: 400 }
    );
  }

  const updated = await updateCustomerPassword(session, password);
  if (!updated.ok) {
    return NextResponse.json(
      { error: updated.error },
      { status: updated.status ?? 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
