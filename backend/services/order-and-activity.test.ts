import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  clearIdempotencyStoreForTesting,
  IdempotencyConflictError,
} from '@backend/lib/idempotency';
import {
  appendActivity,
  pickChanges,
  readActivityLog,
  recordAdminActivity,
  savedAs,
} from '@backend/services/activity-log';
import { recordAuthEvent, shortenEmail } from '@backend/services/auth-log';
import {
  OrderRejectedError,
  placeOrderOnce,
  type OrderConfirmation,
  type OrderRequest,
} from '@backend/services/order-placement';

const order = (over: Partial<OrderRequest> = {}): OrderRequest => ({
  customerName: 'Buyer One',
  customerEmail: 'buyer@example.com',
  whatsappNumber: '01711223344',
  paymentMethod: 'bkash',
  senderNumber: '01711223344',
  transactionId: 'TRX123456',
  items: [{ product_id: 'prod_netflix', variant_id: 'var_1', quantity: 1 }],
  couponCode: undefined,
  ...over,
});

describe('Checkout double-click protection', () => {
  let placed = 0;
  const execute = async (): Promise<OrderConfirmation> => {
    placed += 1;
    const orderId = `ord_${placed}`;
    await new Promise((r) => setTimeout(r, 15));
    return { ok: true, orderId, referenceCode: 'DH-1', verificationCode: 'VRF-1', status: 'pending', totalBdt: 350, createdAt: 'now' };
  };
  const submit = (o: OrderRequest, customerId = 'cus_1', clientKey?: string) =>
    placeOrderOnce({ customerId, clientKey, order: o, execute });
  const reset = () => {
    clearIdempotencyStoreForTesting();
    placed = 0;
  };

  it('places one order for a double-click and for a later retry, whatever the letter case or extra fields', async () => {
    reset();
    const [first, second] = await Promise.all([submit(order()), submit(order())]);
    const retry = await submit(
      order({
        transactionId: ' trx123456 ',
        items: [{ quantity: 1, variantId: 'var_1', productId: 'prod_netflix', price_bdt: 1 }],
      })
    );
    assert.equal(placed, 1);
    assert.deepEqual([first.replayed, second.replayed, retry.replayed], [false, true, true]);
    assert.deepEqual(second.result, first.result);
    assert.deepEqual(retry.result, first.result);
  });

  it('treats another customer, transaction or cart as a separate order', async () => {
    reset();
    await submit(order());
    const others = await Promise.all([
      submit(order(), 'cus_2'),
      submit(order({ transactionId: 'TRX999999' })),
      submit(order({ items: [{ product_id: 'prod_netflix', variant_id: 'var_1', quantity: 2 }] })),
    ]);
    assert.equal(placed, 4);
    assert.ok(others.every((o) => !o.replayed));
  });

  it('lets the customer try again after a rejected order', async () => {
    reset();
    const failing = () =>
      placeOrderOnce({
        customerId: 'cus_1',
        order: order(),
        execute: async () => {
          throw new OrderRejectedError('Checkout is temporarily unavailable.', 503);
        },
      });
    await assert.rejects(failing, (err: unknown) => err instanceof OrderRejectedError && err.status === 503);
    assert.equal((await submit(order())).replayed, false);
    assert.equal(placed, 1);
  });

  it('honours an Idempotency-Key header, refuses it for a different order, and ignores a malformed one', async () => {
    reset();
    await submit(order(), 'cus_1', 'checkout-key-0001');
    assert.equal((await submit(order(), 'cus_1', 'checkout-key-0001')).replayed, true);
    await assert.rejects(
      () => submit(order({ transactionId: 'TRX777777' }), 'cus_1', 'checkout-key-0001'),
      IdempotencyConflictError
    );
    assert.equal((await submit(order(), 'cus_1', 'bad key!')).replayed, false);
    assert.equal((await submit(order(), 'cus_1', 'bad key!')).replayed, true);
  });
});

describe('Admin activity log', () => {
  const ENV_KEYS = ['AUDIT_LOG_PATH', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'] as const;
  const savedEnv = new Map(ENV_KEYS.map((k) => [k, process.env[k]]));
  const session = { sub: 'admin@digitalhome.local', provider: 'local' } as Parameters<typeof recordAdminActivity>[1];
  const request = new Request('https://digitalhome.bd/api/admin/products', {
    headers: { 'x-forwarded-for': '203.0.113.9' },
  });
  let dir = '';
  let file = '';

  before(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dh-activity-'));
  });
  after(async () => {
    for (const [k, v] of savedEnv) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await fs.rm(dir, { recursive: true, force: true });
  });
  const useFile = (name: string) => {
    file = path.join(dir, name);
    process.env.AUDIT_LOG_PATH = file;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'none';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'none';
  };

  it('records who changed what, with only the changed fields and no raw IP address', async () => {
    useFile('changes.jsonl');
    await recordAdminActivity(request, session, {
      action: 'UPDATE',
      table: 'products',
      recordId: 'prod_netflix',
      before: { name: 'Netflix', starting_price_bdt: 350, api_token: 'old' },
      after: { name: 'Netflix', starting_price_bdt: 390, api_token: 'new' },
    });
    const { events, valid } = await readActivityLog();
    assert.equal(valid, true);
    assert.equal(events.length, 1);
    assert.equal(events[0].actor_id, 'admin@digitalhome.local');
    assert.equal(events[0].action, 'UPDATE');
    assert.equal(events[0].record_id, 'prod_netflix');
    assert.deepEqual(events[0].before_state, { starting_price_bdt: 350, api_token: '[REDACTED]' });
    assert.deepEqual(events[0].after_state, { starting_price_bdt: 390, api_token: '[REDACTED]' });
    const raw = await fs.readFile(file, 'utf8');
    assert.equal(raw.includes('203.0.113.9'), false);
    assert.ok(events[0].ip_hash);
  });

  it('keeps one intact chain across parallel changes and detects an edited or removed line', async () => {
    useFile('chain.jsonl');
    await Promise.all(
      Array.from({ length: 12 }, (_, i) => appendActivity({ action: 'UPDATE', tableName: 'faqs', recordId: `faq_${i}` }))
    );
    await appendActivity({ action: 'DELETE', tableName: 'faqs', recordId: 'faq_last' });
    const log = await readActivityLog();
    assert.deepEqual([log.events.length, log.valid], [13, true]);

    const lines = (await fs.readFile(file, 'utf8')).trimEnd().split('\n');
    await fs.writeFile(file, [...lines.slice(0, 4), lines[4].replace('faq_', 'faq_x'), ...lines.slice(5), ''].join('\n'));
    assert.deepEqual(await readActivityLog().then((l) => [l.valid, l.brokenAtIndex]), [false, 4]);
    await fs.writeFile(file, [...lines.slice(0, 6), ...lines.slice(7), ''].join('\n'));
    assert.deepEqual(await readActivityLog().then((l) => [l.valid, l.brokenAtIndex]), [false, 6]);
  });

  it('never fails the admin change when the log cannot be written', async () => {
    useFile('blocked');
    await fs.mkdir(file);
    const original = console.error;
    const logged: unknown[] = [];
    console.error = (...args: unknown[]) => void logged.push(args);
    try {
      await recordAdminActivity(request, session, { action: 'DELETE', table: 'reviews', recordId: 'rev_1' });
    } finally {
      console.error = original;
    }
    assert.equal(logged.length, 1);
  });

  it('leaves the file alone in Supabase mode, where the database triggers keep the log', async () => {
    useFile('supabase.jsonl');
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://unit-test-proj.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_unit_test_placeholder';
    const original = console.info;
    const printed: string[] = [];
    console.info = (...args: unknown[]) => void printed.push(args.join(' '));
    try {
      await recordAdminActivity(request, session, {
        action: 'SAVE',
        table: 'reviews',
        recordId: 'rev_1',
        after: { customer_name: 'Someone' },
      });
    } finally {
      console.info = original;
    }
    await assert.rejects(fs.access(file));
    assert.equal(printed.length, 1);
    assert.match(printed[0], /"table":"reviews","record":"rev_1","changed":\["customer_name"\]/);
    assert.equal(printed[0].includes('Someone'), false);
  });

  it('logs logins with a shortened email, and repeated blocked tries once a minute', async () => {
    useFile('logins.jsonl');
    await recordAuthEvent(request, { role: 'customer', action: 'LOGIN_FAILED', account: 'Nadia@example.com' });
    await recordAuthEvent(request, { role: 'customer', action: 'LOGIN_FAILED', account: 'my-secret-password' });
    for (let i = 0; i < 20; i++) {
      await recordAuthEvent(request, { role: 'customer', action: 'LOGIN_BLOCKED', account: 'nadia@example.com' });
    }
    await recordAuthEvent(request, { role: 'admin', action: 'LOGIN_FAILED', account: 'typed@example.com' });
    const { events, valid } = await readActivityLog();
    assert.equal(valid, true);
    assert.deepEqual(
      events.map((e) => [e.table_name, e.action, e.record_id]),
      [
        ['customer_account', 'LOGIN_FAILED', 'na***@example.com'],
        ['customer_account', 'LOGIN_FAILED', 'invalid'],
        ['customer_account', 'LOGIN_BLOCKED', 'na***@example.com'],
        ['admin_account', 'LOGIN_FAILED', null],
      ]
    );
    assert.ok(events.every((e) => e.ip_hash));
    assert.doesNotMatch(await fs.readFile(file, 'utf8'), /nadia|secret|typed/i);
    assert.deepEqual(
      ['ab@x.com', 'abc@x.com', 'abcd@x.com', undefined, '  '].map(shortenEmail),
      ['a***@x.com', 'a***@x.com', 'ab***@x.com', '', '']
    );
  });

  it('names the action from what was stored before', () => {
    assert.deepEqual([savedAs(null), savedAs({}), savedAs(undefined)], ['INSERT', 'UPDATE', 'SAVE']);
    assert.deepEqual(pickChanges({ a: 1, b: [1] }, { a: 1, b: [2], c: 3 }), { before: { b: [1] }, after: { b: [2], c: 3 } });
  });
});
