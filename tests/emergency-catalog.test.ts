import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emergencyCatalogRows } from '../src/lib/emergency-catalog';

test('snapshot contains all 1108 distinct active products with valid exact prices', () => {
  assert.equal(emergencyCatalogRows.length, 1108);
  assert.equal(new Set(emergencyCatalogRows.map(row => row.slug)).size, 1108);
  assert.ok(emergencyCatalogRows.every(row => row.status === 'active' && typeof row.slug === 'string' && typeof row.title === 'string' && Number(row.price_kes) > 0));
  assert.equal(Number(emergencyCatalogRows.find(row => row.slug === 'hp-1030-g7-core-i7-16gb-512gb-10th-x360-touch')?.price_kes), 52000);
  assert.ok(emergencyCatalogRows.every(row => !('supplier_cost' in row) && !('customer_email' in row) && !('service_role_key' in row)));
});
