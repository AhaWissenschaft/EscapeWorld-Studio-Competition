import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MaterialRow } from './billOfMaterials';
import { summarizeMaterialPower } from './materialPower';

const row = (kind: MaterialRow['kind'], unitPowerW: number | null, quantity: number): MaterialRow => ({
  kind, unitPowerW, quantity, room: 'Test', reference: 'test', label: 'Test',
  widthM: 1, depthM: 1, heightM: 1
});
test('quantity weighted, zero known, openings excluded', () => assert.deepEqual(
  summarizeMaterialPower([row('module',12,3),row('obstacle',0,2),row('opening',null,2),row('module',null,4)]),
  {knownPowerW:36,knownQuantity:5,unknownQuantity:4}));
test('invalid ratings unknown', () => assert.deepEqual(
  summarizeMaterialPower([row('module',NaN,2),row('module',-1,1),row('module',Infinity,3)]),
  {knownPowerW:0,knownQuantity:0,unknownQuantity:6}));
test('empty', () => assert.deepEqual(summarizeMaterialPower([]),
  {knownPowerW:0,knownQuantity:0,unknownQuantity:0}));
