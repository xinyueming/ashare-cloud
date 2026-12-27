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

test('cloud Feishu reads webhook and signing secret from environment', async () => {
  const previousWebhook = process.env.FEISHU_WEBHOOK;
  const previousSecret = process.env.FEISHU_SECRET;
  process.env.FEISHU_WEBHOOK = 'https://open.feishu.cn/open-apis/bot/v2/hook/test-webhook';
  process.env.FEISHU_SECRET = 'test-signing-secret';
  try {
    const store = { async load() { return null; }, async save() {} };
    const service = createAShareService({ store });
    const view = await service.getView();
    assert.equal(view.cloud, true);
    assert.equal(view.feishu.configured, true);
    assert.equal(view.feishu.secretSet, true);
    assert.match(view.feishu.webhookMasked, /open\.feishu\.cn/);
  } finally {
    if (previousWebhook == null) delete process.env.FEISHU_WEBHOOK;
    else process.env.FEISHU_WEBHOOK = previousWebhook;
    if (previousSecret == null) delete process.env.FEISHU_SECRET;
    else process.env.FEISHU_SECRET = previousSecret;
  }
});
