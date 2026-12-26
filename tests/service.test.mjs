import test from 'node:test';
import assert from 'node:assert/strict';

import { createAShareService } from '../packages/core/src/service.js';

test('shared service boots, serves a view, handles actions and health', async () => {
  let saved = null;
  const store = {
    async load() { return saved; },
    async save(state) { saved = state; },
  };
  const service = createAShareService({
    store,
    now: () => new Date('2026-12-26T10:00:00+08:00'),
  });
  const view = await service.getView();
  assert.equal(view.provider.mode, 'live');
  assert.ok(view.stocks.length >= 21);
  assert.ok(view.events.length > 0);

  const result = await service.runAction({
    type: 'save_settings',
    payload: { settings: { provider: 'mock' } },
  });
  assert.equal(result.ok, true);
  assert.equal(result.view.provider.mode, 'mock');
  assert.equal(saved.settings.provider, 'mock');

  const health = await service.health();
  assert.equal(health.ok, true);
  assert.equal(health.stocks, view.stocks.length);
  assert.equal(health.provider.mode, 'mock');
});

test('cloud API key writes are disabled; environment secrets are used instead', async () => {
  const store = { async load() { return null; }, async save() {} };
  const service = createAShareService({ store });
  const result = await service.runAction({ type: 'save_ai_key', payload: { key: 'sk-test-12345678' } });
  assert.equal(result.ok, false);
  assert.match(result.error || '', /Secrets/);
});
