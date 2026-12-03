import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import test, { after, before } from 'node:test';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import sharp from 'sharp';
import { seedDemoData } from '../scripts/seed-demo.mjs';
import { createApp } from '../server.mjs';

const externalUri = process.env.MONGODB_TEST_URI;
const password = 'fixture-passphrase-only-2026';
let testMongo;

before(async () => {
  if (!externalUri) testMongo = await MongoMemoryReplSet.create();
});
after(async () => { await testMongo?.stop(); });

async function serverFor(t) {
  const uri = externalUri || testMongo.getUri();
  const database = 'sidewave_test_' + randomUUID().replaceAll('-', '');
  const temporary = createServer().listen(0, '127.0.0.1');
  await once(temporary, 'listening');
  const port = temporary.address().port;
  await new Promise(resolve => temporary.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const app = await createApp({ mongoUri: uri, database, appOrigin: origin });
  const mongo = new MongoClient(uri);
  t.after(async () => {
    await app.close();
    try { await mongo.db(database).dropDatabase(); } finally { await mongo.close(); }
  });
  app.server.listen(port, '127.0.0.1');
  await once(app.server, 'listening');
  function browser(cookie = '') {
    return async (path, body, status = 200, headers = {}) => {
      const options = { headers: { ...(cookie ? { Cookie: cookie } : {}), ...headers } };
      if (body !== undefined) {
        options.method = 'POST';
        options.headers.Origin ??= origin;
        if (body instanceof FormData) options.body = body;
        else if (typeof body === 'string') options.body = body;
        else {
          options.body = JSON.stringify(body);
          options.headers['Content-Type'] = 'application/json';
        }
      }
      const response = await fetch(origin + path, options);
      assert.equal(response.status, status, path + ' returned ' + response.status + ' ' + (response.status >= 400 ? await response.clone().text() : ''));
      return response;
    };
  }
  return { browser, db: mongo.db(database) };
}

function asUser(browser, response) {
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/);
  return browser(cookie.split(';')[0]);
}

test('the website is branded picturegrame and only exposes photo-social controls', async t => {
  const { browser } = await serverFor(t);
  const guest = browser();
  const page = await (await guest('/')).text();
  const app = await (await guest('/app.js')).text();
  const content = await (await guest('/content.js')).text();
  const favicon = await (await guest('/favicon.svg')).text();
  assert.match(page, /<title>picturegrame/);
  assert.match(page, /rel="icon" href="\/favicon\.svg"/);
  assert.match(page, /Made by abdoul/);
  assert.doesNotMatch(page, /<audio|id="player"|Sidewave —/i);
  assert.doesNotMatch(app, /Lowline|membership|play track|audio|listening history|Sidewave/i);
  assert.doesNotMatch(content, /music|tracks|billing/i);
  assert.match(favicon, /#1769aa/);
  assert.match(favicon, /#ff765e/);
});

test('local demo seed creates reusable accounts, photos, and connections', async t => {
  const { browser, db } = await serverFor(t);
  const totals = await seedDemoData(db);
  assert.deepEqual(totals, { accounts: 120, photos: 360, connections: 360 });
  assert.equal(await db.collection('accounts').countDocuments({ demoSeed: true }), 120);
  assert.equal(await db.collection('entries').countDocuments({ demoSeed: true }), 360);
  assert.equal(await db.collection('connections').countDocuments({ demoSeed: true }), 360);
  assert.deepEqual(await seedDemoData(db), totals);
  assert.equal(await db.collection('accounts').countDocuments({ demoSeed: true }), 120);
  assert.equal(await db.collection('entries').countDocuments({ demoSeed: true }), 360);
  assert.equal(await db.collection('connections').countDocuments({ demoSeed: true }), 360);

  const demo = asUser(browser, await browser()('/api/login', { username: 'demo_001', password: 'demo1234' }));
  const feed = await (await demo('/api/feed?kind=photo')).json();
  assert.ok(feed.items.length > 0);
  assert.ok(feed.items.every(item => item.author.username.startsWith('demo_')));
  const image = await demo('/api/photo/' + feed.items[0].id);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  assert.ok((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).width > 0);
});

test('signed-in users share photos with approved connections', async t => {
  const { browser } = await serverFor(t);
  const guest = browser();
  const author = asUser(browser, await guest('/api/signup', { name: 'Test Author', username: 'test_author', password }));
  const viewer = asUser(browser, await guest('/api/signup', { name: 'Test Viewer', username: 'test_viewer', password }));
  await guest('/api/signup', { name: 'Duplicate', username: 'TEST_AUTHOR', password }, 409);
  await guest('/api/posts', {}, 401);
  await author('/api/posts', {}, 404);
  await author('/api/posts', {}, 403, { Origin: 'https://example.invalid' });
  const added = new FormData();
  added.append('photo', new Blob([await readFile(new URL('../dist/media/lake.jpg', import.meta.url))], { type: 'image/jpeg' }), 'lake.jpg');
  added.append('caption', 'Lakeside');
  const photo = await (await author('/api/photos', added, 201)).json();
  const original = await guest('/api/photo/' + photo.id);
  assert.equal(original.headers.get('content-type'), 'image/jpeg');
  assert.equal((await sharp(Buffer.from(await original.arrayBuffer())).metadata()).exif, undefined);
  await author('/api/settings', { name: 'Test Author', bio: 'A private profile bio.', visibility: 'private' });
  assert.equal((await (await viewer('/api/member/test_author')).json()).member.bio, null);
  assert.deepEqual((await (await viewer('/api/feed?kind=photo')).json()).items, []);
  await viewer('/api/photo/' + photo.id, undefined, 404);
  await viewer('/api/connect', { username: 'test_author', action: 'request' });
  await guest('/api/photo/' + photo.id, undefined, 404);
  await author('/api/connect', { username: 'test_viewer', action: 'approve' });
  assert.equal((await (await viewer('/api/member/test_author')).json()).member.bio, 'A private profile bio.');
  assert.equal((await (await viewer('/api/feed?kind=photo')).json()).items[0].text, 'Lakeside');
  await viewer('/api/photo/' + photo.id);
  await viewer('/api/favorites', { id: photo.id, saved: true });
  assert.equal((await (await viewer('/api/feed?kind=photo&saved=1')).json()).items[0].id, photo.id);
  await viewer('/api/remove', { id: photo.id }, 404);
  await author('/api/connect', { username: 'test_viewer', action: 'remove' });
  assert.deepEqual((await (await viewer('/api/feed?kind=photo&saved=1')).json()).items, []);
  await viewer('/api/photo/' + photo.id, undefined, 404);
  await author('/api/remove', { id: photo.id });
  await author('/api/photo/' + photo.id, undefined, 404);

  await author('/api/logout', {});
  assert.equal((await (await author('/api/session')).json()).account, null);
  const returned = asUser(browser, await guest('/api/login', { username: 'test_author', password }));
  assert.equal((await (await returned('/api/member/test_author')).json()).member.own, true);
  await returned('/api/audio/night-transit', undefined, 404);
  await returned('/api/checkout', { id: 'credits25' }, 404);
});
