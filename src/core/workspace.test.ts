import assert from 'node:assert/strict';
import { test } from 'node:test';
import sample from '../../examples/verification-lab.json';
import { parseWorldFile } from './worldFile';
import { RoomHistory, captureProject, restoreProject, readSavedProjects, saveProjectCopy, removeProjectCopy } from './workspace';

const rooms = () => parseWorldFile(JSON.stringify(sample));

test('history replays whole room edits, groups a gesture, and clears abandoned redo', () => {
  const project = rooms();
  const history = new RoomHistory(project);
  history.beginGesture();
  project[0].modules[0].x = 2.5;
  history.capture(project);
  project[0].modules[0].x = 2;
  history.capture(project);
  history.endGesture(project);
  assert.equal(history.undo()?.[0].modules[0].x, 3);
  assert.equal(history.canUndo, false);
  assert.equal(history.redo()?.[0].modules[0].x, 2);
  const replacement = history.undo()!;
  replacement[0].modules[0].x = 4;
  history.capture(replacement);
  assert.equal(history.canRedo, false);
  assert.equal(history.undo()?.[0].modules[0].x, 3);
});

test('repeated reads of the same model do not create edit steps', () => {
  const project = rooms();
  const history = new RoomHistory(project);
  history.capture(project);
  assert.equal(history.undo(), null);
});

test('session recovery accepts the old room format and rejects invalid snapshots', () => {
  const project = rooms();
  assert.deepEqual(restoreProject(captureProject(project)), project);
  assert.throws(() => restoreProject('{"unexpected":true}'));
  project[0].w = Infinity;
  assert.throws(() => captureProject(project));
});

test('named snapshots preserve independent revisions and delete by ID', () => {
  const project = rooms();
  const first = saveProjectCopy([], 'project-a', 'Design A', project);
  project[0].w = 10;
  const second = saveProjectCopy(first, 'project-b', 'Design B', project);
  const restored = readSavedProjects(JSON.stringify(second));
  assert.equal(restoreProject(restored[0].snapshot)[0].w, 8);
  assert.equal(restoreProject(restored[1].snapshot)[0].w, 10);
  assert.deepEqual(removeProjectCopy(restored, 'project-a').map(p => p.id), ['project-b']);
  assert.throws(() => readSavedProjects(JSON.stringify([{ ...restored[0], snapshot: '{}' }])));
});
