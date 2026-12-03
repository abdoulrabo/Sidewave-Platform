import { createHash, randomBytes, scrypt } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import sharp from 'sharp';

const derive = promisify(scrypt);
const password = 'demo1234';
const passwordOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const accountCount = 120;
const photosPerAccount = 3;
const usernameFor = index => 'demo_' + String(index + 1).padStart(3, '0');
const idFor = value => {
  const bytes = createHash('sha256').update('picturegrame-demo:' + value).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
};

const firstNames = ['Avery', 'Jordan', 'Riley', 'Morgan', 'Casey', 'Quinn', 'Rowan', 'Jamie', 'Taylor', 'Reese', 'Cameron', 'Skyler', 'Drew', 'Parker', 'Emerson', 'Sage', 'Finley', 'Alex', 'Robin', 'Dakota'];
const lastNames = ['Brooks', 'Reed', 'Hayes', 'Morgan', 'Bennett', 'Rivera', 'Cole', 'Bailey', 'Foster', 'Gray', 'Perry', 'Ellis', 'Ross', 'Ward', 'Price', 'Kelly', 'Bell', 'Cook', 'Murphy', 'Turner'];
const bios = [
  'Collecting little moments and long walks.',
  'Usually outside, always looking for good light.',
  'A camera roll full of places worth remembering.',
  'Sharing the everyday bits I want to keep.',
  'Weekend wanderer, weekday coffee enthusiast.',
  'Finding color in familiar places.',
  'Slow mornings and the scenic route.',
  'Here for thoughtful photos and kind people.'
];
const captions = [
  'A quieter kind of morning.',
  'Found this view on the long way home.',
  'The light stayed for just a minute.',
  'A small pause in a busy week.',
  'One of those places that feels like a deep breath.',
  'Took the trail with no particular plan.',
  'Keeping this one for a rainy day.',
  'The best part was getting there.',
  'A little more sky than usual.',
  'A favorite corner of the neighborhood.',
  'Proof that the detour was worth it.',
  'A good day to leave the phone in my pocket.',
  'Somewhere between the clouds and the trees.',
  'An ordinary afternoon, looking extra lovely.',
  'Saving a little room for wonder.',
  'The view changed every few steps.'
];

function users() {
  return Array.from({ length: accountCount }, (_, index) => {
    const username = usernameFor(index);
    const name = firstNames[index % firstNames.length] + ' ' + lastNames[Math.floor(index / firstNames.length) % lastNames.length];
    return {
      _id: idFor('account:' + username),
      username,
      name,
      bio: bios[index % bios.length],
      visibility: index % 7 === 0 ? 'private' : 'public',
      favorites: [
        idFor('photo:' + username + ':1'),
        idFor('photo:' + usernameFor((index + 17) % accountCount) + ':2')
      ],
      demoSeed: true
    };
  });
}

async function passwordFields() {
  const salt = randomBytes(16).toString('hex');
  const hash = (await derive(password, salt, 64, passwordOptions)).toString('hex');
  return { salt, hash };
}

async function createDemoAccounts(accounts, people) {
  const usernames = people.map(person => person.username);
  const existing = await accounts.find({ username: { $in: usernames } }, { projection: { _id: 1, username: 1, demoSeed: 1 } }).toArray();
  const byUsername = new Map(existing.map(person => [person.username, person]));
  const conflict = existing.find(person => person.demoSeed !== true || person._id !== idFor('account:' + person.username));
  if (conflict) throw new Error('Cannot seed demo data: a demo username is already used by a non-demo account.');

  const missing = people.filter(person => !byUsername.has(person.username));
  for (let index = 0; index < missing.length; index += 2) {
    const batch = missing.slice(index, index + 2);
    const records = await Promise.all(batch.map(async person => ({ ...person, ...(await passwordFields()) })));
    if (records.length) await accounts.insertMany(records);
  }
  await Promise.all(people.map(person => accounts.updateOne(
    { _id: person._id },
    { $addToSet: { favorites: { $each: person.favorites } } }
  )));
}

async function createDemoPhotos(entries, people) {
  const sources = ['lake', 'shore', 'ridge'];
  const images = await Promise.all(sources.map(async source => {
    const bytes = await readFile(new URL('../dist/media/' + source + '.jpg', import.meta.url));
    const result = await sharp(bytes).resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 72 }).toBuffer({ resolveWithObject: true });
    return { data: result.data, width: result.info.width, height: result.info.height };
  }));
  const now = Date.now();
  const records = [];
  for (let index = 0; index < people.length; index++) {
    for (let photoNumber = 1; photoNumber <= photosPerAccount; photoNumber++) {
      const username = people[index].username;
      const image = images[(index + photoNumber - 1) % images.length];
      records.push({
        _id: idFor('photo:' + username + ':' + photoNumber),
        authorId: people[index]._id,
        kind: 'photo',
        text: captions[(index * 7 + photoNumber - 1) % captions.length],
        createdAt: new Date(now - (records.length + 1) * 2 * 60 * 60 * 1000),
        width: image.width,
        height: image.height,
        image: image.data,
        demoSeed: true
      });
    }
  }
  const ids = records.map(record => record._id);
  const existing = await entries.find({ _id: { $in: ids } }, { projection: { _id: 1, demoSeed: 1 } }).toArray();
  if (existing.some(record => record.demoSeed !== true)) throw new Error('Cannot seed demo data: a demo photo ID is already in use.');
  const found = new Set(existing.map(record => record._id));
  const missing = records.filter(record => !found.has(record._id));
  if (missing.length) await entries.insertMany(missing);
}

async function createDemoConnections(relations, people) {
  const now = Date.now();
  const records = [];
  for (let index = 0; index < people.length; index++) {
    for (const [offset, status] of [[1, 'approved'], [2, 'approved'], [3, 'pending']]) {
      records.push({
        ownerId: people[index]._id,
        viewerId: people[(index + offset) % people.length]._id,
        status,
        createdAt: new Date(now - (index + offset) * 60 * 60 * 1000)
      });
    }
  }
  for (const record of records) {
    await relations.updateOne(
      { ownerId: record.ownerId, viewerId: record.viewerId },
      { $setOnInsert: { ...record, demoSeed: true } },
      { upsert: true }
    );
  }
}

export async function seedDemoData(db) {
  const accounts = db.collection('accounts');
  const entries = db.collection('entries');
  const relations = db.collection('connections');
  await Promise.all([
    accounts.createIndex({ username: 1 }, { unique: true }),
    entries.createIndex({ kind: 1, createdAt: -1, _id: -1 }),
    entries.createIndex({ authorId: 1, kind: 1, createdAt: -1, _id: -1 }),
    relations.createIndex({ ownerId: 1, viewerId: 1 }, { unique: true }),
    relations.createIndex({ viewerId: 1, status: 1 })
  ]);
  const people = users();
  await createDemoAccounts(accounts, people);
  await createDemoPhotos(entries, people);
  await createDemoConnections(relations, people);
  return { accounts: people.length, photos: people.length * photosPerAccount, connections: people.length * 3 };
}

async function main() {
  const dataPath = fileURLToPath(new URL('../.sidewave-data/', import.meta.url));
  await mkdir(dataPath, { recursive: true, mode: 0o700 });
  let localMongo;
  let client;
  try {
    localMongo = await MongoMemoryServer.create({
      instance: { dbPath: dataPath, ip: '127.0.0.1', storageEngine: 'wiredTiger' }
    });
    client = new MongoClient(localMongo.getUri(), { serverSelectionTimeoutMS: 6000 });
    await client.connect();
    const totals = await seedDemoData(client.db('sidewave'));
    console.log(`Demo data ready: ${totals.accounts} users, ${totals.photos} photos, ${totals.connections} connections.`);
    console.log(`Sign in with any ${usernameFor(0)}–${usernameFor(accountCount - 1)} account and password: ${password}`);
  } finally {
    await client?.close();
    await localMongo?.stop({ doCleanup: false });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
