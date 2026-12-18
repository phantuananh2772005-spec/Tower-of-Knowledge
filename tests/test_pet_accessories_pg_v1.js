const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { after, test } = require('node:test');
const express = require('express');
const db = require('../database/db');
const auth = require('../services/auth.service');
const { mutateCoinsInTransaction } = require('../services/wallet.service');
const { responseFormatter } = require('../middlewares/response.middleware');
const petRoutes = require('../routes/pet.routes');
const inventoryRoutes = require('../routes/inventory.routes');
const collectionRoutes = require('../routes/collection.routes');

after(() => db.close());

const discardFixtures = new Error('Roll back accessory test fixtures');

async function useRolledBackDatabase(work) {
  const original = { ...db };
  let savepoint = 0;
  await assert.rejects(original.transaction(async tx => {
    Object.assign(db, tx, {
      async transaction(operation) {
        const name = 'acc_test_' + (++savepoint);
        await tx.execute('SAVEPOINT ' + name);
        try {
          const result = await operation(tx);
          await tx.execute('RELEASE SAVEPOINT ' + name);
          return result;
        } catch (error) {
          await tx.execute('ROLLBACK TO SAVEPOINT ' + name);
          await tx.execute('RELEASE SAVEPOINT ' + name);
          throw error;
        }
      }
    });
    try {
      await work(tx);
    } finally {
      Object.assign(db, original);
    }
    throw discardFixtures;
  }), error => error === discardFixtures);
}

async function withShopRoutes(token, work) {
  const app = express();
  app.use(express.json(), responseFormatter);
  app.use('/api', petRoutes);
  app.use('/api/items', inventoryRoutes);
  app.use('/api/collection', collectionRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  async function send(method, path, body) {
    const response = await fetch(base + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        ...(body !== undefined && { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  }
  try {
    await work(send);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

function assertSuccess(response) {
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.success, true);
  return response.body.data;
}

function assertRejected(response) {
  assert.equal(response.status, 400, JSON.stringify(response.body));
  assert.equal(response.body.success, false);
}

test('Pet items: per-pet hats, shared auras, each pet remembers its own outfit', async () => {
  const username = 'v1_acc_' + randomUUID().slice(0, 8);
  const password = 'riverpaw';
  await useRolledBackDatabase(async tx => {
    const { user } = await auth.register({ username, password, display_name: 'Thử Tủ Đồ' });
    const session = await auth.login({ username, password });
    await db.transaction(inner => mutateCoinsInTransaction(inner, user.id, 1000, 'ADMIN_ADJUSTMENT', {
      note: 'Accessory test fixture'
    }));
    const current = (await tx.queryOne('SELECT equipped_pet_id FROM users WHERE id = $1', [user.id])).equipped_pet_id;
    assert.equal(current, 'pet_sparky');

    await withShopRoutes(session.token, async send => {
      const catalog = assertSuccess(await send('GET', '/items'));
      const byId = Object.fromEntries(catalog.map(item => [item.id, item]));
      assert.equal(byId.sparky_witch_hat.pet_id, 'pet_sparky');
      assert.equal(byId.sparky_witch_hat.slot, 'HEAD');
      assert.equal(byId.sparky_witch_hat.pet_owned, true);
      assert.equal(byId.aura_sparkle.pet_id, null);
      assert.equal(byId.aura_sparkle.slot, 'AURA');

      assertRejected(await send('PUT', '/items/equipped', { accessory_id: 'sparky_witch_hat' }));
      assertRejected(await send('POST', '/items/aura_rainbow/buy'));
      assertSuccess(await send('POST', '/items/sparky_witch_hat/buy'));
      assertSuccess(await send('POST', '/items/aura_sparkle/buy'));

      const worn = assertSuccess(await send('PUT', '/items/equipped', { accessory_id: 'sparky_witch_hat' }));
      assert.equal(worn.pet_id, 'pet_sparky');
      assert.deepEqual(worn.equipped_accessories.map(item => item.id), ['sparky_witch_hat']);

      assertSuccess(await send('POST', '/pets/pet_kitsune/buy'));
      assertRejected(await send('PUT', '/items/equipped', { accessory_id: 'sparky_witch_hat', pet_id: 'pet_kitsune' }));
      assertRejected(await send('PUT', '/items/equipped', { accessory_id: 'aura_sparkle', pet_id: 'pet_golem' }));
      assertSuccess(await send('PUT', '/items/equipped', { accessory_id: 'aura_sparkle', pet_id: 'pet_kitsune' }));

      const after = Object.fromEntries(assertSuccess(await send('GET', '/items')).map(item => [item.id, item]));
      assert.deepEqual(after.sparky_witch_hat.worn_by, ['pet_sparky']);
      assert.deepEqual(after.aura_sparkle.worn_by, ['pet_kitsune']);
      assert.equal(after.sparky_witch_hat.equipped, true);
      assert.equal(after.aura_sparkle.equipped, false);

      assertSuccess(await send('POST', '/pets/pet_kitsune/equip'));
      let me = await auth.getCurrentUser(user.id);
      assert.deepEqual(me.equipped_accessories.map(item => item.id), ['aura_sparkle']);
      assertSuccess(await send('POST', '/pets/pet_sparky/equip'));
      me = await auth.getCurrentUser(user.id);
      assert.deepEqual(me.equipped_accessories.map(item => item.id), ['sparky_witch_hat']);
      assert.equal(me.equipped_accessory.id, 'sparky_witch_hat');

      const cleared = assertSuccess(await send('PUT', '/items/equipped', { accessory_id: null, slot: 'HEAD' }));
      assert.deepEqual(cleared.equipped_accessories, []);
      assertRejected(await send('PUT', '/items/equipped', { accessory_id: null, slot: 'FEET' }));
    });
  });
});

test('Cosmetics progression: achievement and level rewards are granted once, event items only while running', async () => {
  const username = 'v1_prog_' + randomUUID().slice(0, 8);
  const password = 'riverpaw';
  await useRolledBackDatabase(async tx => {
    const { user } = await auth.register({ username, password, display_name: 'Thử Thành Tựu' });
    const session = await auth.login({ username, password });
    await db.transaction(inner => mutateCoinsInTransaction(inner, user.id, 2000, 'ADMIN_ADJUSTMENT', { note: 'Progression test fixture' }));

    await withShopRoutes(session.token, async send => {
      let library = assertSuccess(await send('GET', '/collection'));
      assert.deepEqual(library.new_rewards, []);
      assert.ok(library.sets.length >= 5, 'Themed sets are listed');
      // Hats that sat badly on every pet are retired: not listed, not sold, not granted (config/pet-hats.js).
      assert.equal(library.items.find(item => item.id === 'head_bear_ears'), undefined);
      assert.deepEqual(library.achievements.find(a => a.id === 'pets_3').rewards, []);
      const tiara = library.items.find(item => item.id === 'head_tiara');
      assert.equal(tiara.owned, false);
      assert.deepEqual(library.achievements.find(a => a.id === 'items_5').rewards.map(r => r.id), ['head_tiara']);

      assertRejected(await send('POST', '/items/head_bear_ears/buy'));
      assertSuccess(await send('POST', '/pets/pet_kitsune/buy'));
      assertSuccess(await send('POST', '/pets/pet_spike_hedgehog/buy'));
      library = assertSuccess(await send('GET', '/collection'));
      assert.ok(!library.new_rewards.includes('head_bear_ears'), 'A retired hat is not granted');
      assert.deepEqual(assertSuccess(await send('GET', '/collection')).new_rewards, [], 'Granted only once');

      await tx.execute('UPDATE users SET xp = 100000 WHERE id = $1', [user.id]);
      library = assertSuccess(await send('GET', '/collection'));
      for (const id of ['head_circlet_bronze', 'head_circlet_silver', 'head_circlet_gold']) assert.ok(library.new_rewards.includes(id), id);

      const worn = assertSuccess(await send('PUT', '/items/equipped', { accessory_id: 'head_circlet_gold', pet_id: 'pet_kitsune' }));
      assert.deepEqual(worn.equipped_accessories.map(item => item.slot), ['HEAD']);
      // A shared hat goes only on the pets it was fitted to: the hedgehog and Sparky wear none.
      assertRejected(await send('PUT', '/items/equipped', { accessory_id: 'head_circlet_gold', pet_id: 'pet_spike_hedgehog' }));
      assertRejected(await send('PUT', '/items/equipped', { accessory_id: 'head_circlet_gold', pet_id: 'pet_sparky' }));
      const swap = assertSuccess(await send('PUT', '/items/equipped', { accessory_id: null, slot: 'HEAD', pet_id: 'pet_kitsune' }));
      assert.deepEqual(swap.equipped_accessories, []);

      await tx.execute(`UPDATE accessories SET event_starts_at = now() - interval '1 day', event_ends_at = now() + interval '1 day' WHERE unlock_ref = 'tet_2027'`);
      await tx.execute(`UPDATE accessories SET event_starts_at = now() - interval '3 day', event_ends_at = now() - interval '1 day' WHERE unlock_ref = 'halloween_2026'`);
      const claimed = assertSuccess(await send('POST', '/collection/events/tet_2027/claim'));
      assert.deepEqual(claimed.claimed.sort(), ['aura_lixi', 'head_mai']);
      assert.deepEqual(assertSuccess(await send('POST', '/collection/events/tet_2027/claim')).claimed, []);
      assertRejected(await send('POST', '/collection/events/halloween_2026/claim'));
      assertRejected(await send('POST', '/collection/events/bad ref/claim'));
    });
  });
});
