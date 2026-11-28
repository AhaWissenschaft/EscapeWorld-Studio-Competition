import assert from 'node:assert/strict';
import { test } from 'node:test';
import sample from '../../examples/verification-lab.json';
import { parseWorldFile } from './worldFile';
import { buildBillOfMaterials, billOfMaterialsCsv } from './billOfMaterials';

test('BOM groups equivalent installed parts and retains dimensional variants and both doors', () => {
  const rooms = parseWorldFile(JSON.stringify(sample));
  const mirror = rooms[0].modules[0];
  rooms[0].modules.push({ ...mirror, id: 'same', angle: 70 }, { ...mirror, id: 'larger', w: 1.4 });
  const rows = buildBillOfMaterials(rooms);
  assert.deepEqual(rows.filter(row => row.reference === 'cat-mirror-precision').map(row => row.quantity).sort(), [1, 2]);
  assert.equal(rows.filter(row => row.kind === 'opening').length, 2);
  assert.equal(rows.reduce((total, row) => total + row.quantity, 0), 6);
});

test('CSV escapes spreadsheet formulas and quotes in user-supplied labels', () => {
  const rooms = parseWorldFile(JSON.stringify(sample));
  rooms[0].modules[0].name = ' =WEBSERVICE("test"), note';
  const csv = billOfMaterialsCsv(buildBillOfMaterials(rooms));
  assert.match(csv, /"' =WEBSERVICE\(""test""\), note"/);
  assert.match(csv, /width_m/);
  assert.ok(csv.endsWith('\r\n'));
});
