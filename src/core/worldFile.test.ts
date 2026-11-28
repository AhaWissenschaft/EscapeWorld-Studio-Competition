import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWorldFile } from './worldFile';

test('project import rejects unsupported versions, malformed rooms and overlarge files', () => {
  assert.throws(() => parseWorldFile('{"schemaVersion":"99","worldRooms":[]}'));
  assert.throws(() => parseWorldFile('{"schemaVersion":"2.5.0","worldRooms":[{"title":"Test","w":1000000}]}'));
  assert.throws(() => parseWorldFile(' '.repeat(2_000_001)));
});
