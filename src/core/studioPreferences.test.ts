import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultPreferences, PREFERENCES_KEY, readPreferences, writePreferences } from './studioPreferences';

test('preferences round-trip independently of project storage', () => {
  const items = new Map([['existing-project', 'project state']]);
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => { items.set(key, value); }
  };
  assert.deepEqual(readPreferences(storage), defaultPreferences);
  const custom = { ...defaultPreferences, lang: 'en', startup: 'workspace', snap: 0, showEgress: false } as const;
  assert.equal(writePreferences(storage, custom), true);
  assert.deepEqual(readPreferences(storage), custom);
  assert.equal(items.get('existing-project'), 'project state');
});

test('invalid fields use defaults and valid preferences survive a partial record', () => {
  const getItem = (key: string) => key === PREFERENCES_KEY
    ? '{"lang":"en","snap":"0.01","mode":"other","showEgress":1}' : null;
  assert.deepEqual(readPreferences({ getItem }), { ...defaultPreferences, lang: 'en' });
});

test('left and right workspace panel visibility persist independently', () => {
  const value = { ...defaultPreferences, leftPanelOpen: false, rightPanelOpen: true };
  const json = JSON.stringify(value);
  assert.deepEqual(readPreferences({ getItem: () => json }), value);
});

test('unavailable storage is reported and does not throw', () => {
  assert.equal(writePreferences({ setItem() { throw new Error('blocked'); } }, { ...defaultPreferences }), false);
  assert.deepEqual(readPreferences({ getItem() { throw new Error('blocked'); } }), defaultPreferences);
});
