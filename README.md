# picturegrame

picturegrame is a Node.js and MongoDB photo-sharing app.

| Area | Features |
| --- | --- |
| Feed and photos | Upload and caption photos, browse the community feed, and save favorites. |
| Profiles | Search for members, manage connections, and choose public or private visibility. Profile visibility applies to uploaded images and gallery listings. |

## Run locally

Use Node.js 22.9 or newer. From the repository root:

```sh
npm ci
npm start
```

Open [http://localhost:3000](http://localhost:3000) and create an account. picturegrame starts a local MongoDB instance automatically. The first start needs internet access to download MongoDB. Accounts, photos, and settings are stored in `.sidewave-data/` and survive restarts. Press Ctrl+C to stop picturegrame.

For an existing MongoDB instance, copy `.env.example` to `.env` and set `MONGODB_URI`. The default database name is `sidewave`.

## Local demo data

Stop picturegrame if it is already running, then run:

```sh
npm run seed:demo
npm start
```

The seed command creates 120 fictional accounts, 360 photos, and sample connections in the local `.sidewave-data/` database. It intentionally ignores `.env` and cannot seed a configured or remote MongoDB instance. If `.env` configures `MONGODB_URI`, the running app uses that database instead of the local demo data. All demo accounts use the simple password `demo1234` (usernames `demo_001` through `demo_120`); these credentials are only for local demonstrations and must not be used in production.

## Deploy

On a Node.js 22.9 or newer host, install with `npm ci --omit=dev` and run `npm start`. Configure `MONGODB_URI` for a dedicated, authenticated MongoDB deployment and use TLS for the connection. Set `APP_ORIGIN` to the exact public HTTPS origin, and set `BIND_HOST` to the address your host expects. Terminate HTTPS at the host's reverse proxy and route it to the app port. Database credentials belong to an account with access to the picturegrame database.

The software includes username and password sign-in. Email-based account recovery and public content moderation workflows are outside this initial release.

## Classroom fork exchange

[CLASSROOM.md](CLASSROOM.md) contains the instructor setup, team assignments, handoff form, and scoring rubric. Each team works from the same runnable Sidewave baseline, then reviews a peer's changes at a specific commit.

## Verify

```sh
npm run check
npm test
```

The suite starts a temporary MongoDB replica set and exercises photo sharing, account boundaries, and privacy controls. Set `MONGODB_TEST_URI` to use an existing test replica set.

## Media

The Field Notes photos are from Unsplash. [License and source photos](https://unsplash.com/license).

- [Lake cabin](https://images.unsplash.com/photo-1470770841072-f978cf4d019e)
- [Shoreline](https://images.unsplash.com/photo-1501785888041-af3ef285b470)
