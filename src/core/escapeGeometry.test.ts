/**
 * Warum existiert diese Datei?
 * Automatisierte Node-Unit-Tests (`node:test`) für die gesamte Geometrie-, Strahlenoptik- und Brandschutz-Engine.
 *
 * Wie wird sie getestet?
 * Ausführung via `npx --yes tsx --test src/core/escapeGeometry.test.ts`
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { runAllVerificationTests } from './testSuiteRunner';

describe('EscapeGeometry Institutional Verification Suite (44 Tests)', () => {
  const summary = runAllVerificationTests();

  for (const item of summary.results) {
    test(`${item.id} [${item.group}] ${item.name}`, () => {
      assert.equal(item.passed, true, item.detail);
    });
  }
});
