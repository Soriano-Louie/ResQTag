import test from 'node:test';
import assert from 'node:assert/strict';
import pool from '../src/config/db.js';
import { cancelOrder } from '../src/controllers/tagOrderController.js';

function response() {
  return {
    code: 200,
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; return this; }
  };
}

test('cancels an owned pending order using SQL-mode-safe parameters', async t => {
  const calls = [];
  t.mock.method(pool, 'query', async (sql, values) => {
    calls.push({ sql, values });
    // Double-quoted strings would be identifiers with ANSI_QUOTES enabled.
    assert.ok(!sql.includes('"'));
    if (sql.startsWith('SELECT')) {
      assert.deepEqual(values, ['42', 7]);
      return [[{ order_id: 42, order_status: 'pending' }]];
    }
    assert.match(sql, /WHERE order_id = \? AND user_id = \? AND order_status = \?/);
    assert.deepEqual(values, ['cancelled', '42', 7, 'pending']);
    return [{ affectedRows: 1 }];
  });
  const res = response();
  await cancelOrder({ user: { user_id: 7 }, params: { id: '42' } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.data.orderStatus, 'cancelled');
  assert.equal(calls.length, 2);
});

for (const status of [null, 'processing', 'printed', 'delivered', 'cancelled']) {
  test(`does not update an unavailable or non-pending order: ${status}`, async t => {
    t.mock.method(pool, 'query', async (sql) => {
      assert.ok(sql.startsWith('SELECT'), 'must not update this order');
      return [status === null ? [] : [{ order_id: 42, order_status: status }]];
    });
    const res = response();
    await cancelOrder({ user: { user_id: 7 }, params: { id: '42' } }, res);
    assert.equal(res.code, status === null ? 404 : 400);
  });
}

test('does not report success when status changes before cancellation', async t => {
  t.mock.method(pool, 'query', async sql => sql.startsWith('SELECT')
    ? [[{ order_id: 42, order_status: 'pending' }]]
    : [{ affectedRows: 0 }]);
  const res = response();
  await cancelOrder({ user: { user_id: 7 }, params: { id: '42' } }, res);
  assert.equal(res.code, 409);
  assert.equal(res.data.orderStatus, undefined);
});
