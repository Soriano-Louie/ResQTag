import test from 'node:test';
import assert from 'node:assert/strict';
import pool from '../src/config/db.js';
import { getPublicEmergencyProfile } from '../src/controllers/publicController.js';
const token = '0123456789abcdef0123456789abcdef';
const record = { qr_id: 1, user_id: 7, status: 'active', account_status: 'active', first_name: 'Test', last_name: 'Holder', blood_type: 'O+', address: 'Private address' };
function response() { return { code: 200, headers: {}, set(k,v) { this.headers[k]=v; }, status(n) { this.code=n; return this; }, json(v) { this.data=v; return this; } }; }

test('scan uses one read and preserves privacy and contact priority', async t => {
  let reads = 0;
  t.mock.method(pool, 'query', async sql => {
    if (sql.startsWith('UPDATE')) return [{}];
    reads++;
    assert.ok(sql.includes('FROM qr_tags q'));
    return [[{ ...record,
      privacy_json: JSON.stringify({ blood_type: 0 }),
      contacts_json: JSON.stringify([
        { contact_id: 2, name: 'Second', is_public: 1, priority_order: 2 },
        { contact_id: 3, name: 'Private', is_public: 0, priority_order: 0 },
        { contact_id: 1, name: 'First', is_public: 1, priority_order: 1 }
      ])
    }]];
  });
  const res = response();
  await getPublicEmergencyProfile({ params: { token } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.data.data.full_name, 'Test Holder');
  for (const field of ['address', 'blood_type', 'qr_id', 'privacy_json', 'public_photo']) {
    assert.equal(res.data.data[field], undefined);
  }
  assert.deepEqual(res.data.data.emergency_contacts.map(c => c.name), ['First', 'Second']);
  assert.equal(reads, 1);
});

for (const [label, rows, status, code] of [
  ['revoked token', [], 'not_found', 404],
  ['inactive tag', [{ ...record, status: 'inactive' }], 'inactive', 200],
  ['inactive account', [{ ...record, account_status: 'inactive' }], 'inactive', 200],
  ['missing account', [{ ...record, account_status: null }], 'inactive', 200]
]) test(label + ' does not retrieve contacts or photos', async t => {
  let reads = 0;
  t.mock.method(pool, 'query', async () => { reads++; return [rows]; });
  const res = response();
  await getPublicEmergencyProfile({ params: { token } }, res);
  assert.equal(res.code, code);
  assert.equal(res.data.status, status);
  assert.equal(res.data.data, undefined);
  assert.equal(reads, 1);
});

test('hidden contacts stay hidden and scan analytics never block the response', async t => {
  t.mock.method(pool, 'query', async sql => {
    if (sql.startsWith('UPDATE')) return new Promise(() => {});
    return [[{ ...record, privacy_json: { emergency_contacts: 0 },
      contacts_json: [{ name: 'Hidden by master setting', is_public: 1 }] }]];
  });
  const res = response();
  await getPublicEmergencyProfile({ params: { token } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.data.data.emergency_contacts, []);
});

test('invalid token does not access database', async t => {
  t.mock.method(pool, 'query', () => { throw new Error('Must not query'); });
  const res = response();
  await getPublicEmergencyProfile({ params: { token: 'invalid' } }, res);
  assert.equal(res.code, 400);
});
