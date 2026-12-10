import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { currentWeather, findCities } from './weather.mjs';
import { japaneseWords } from './public/japanese-words.js';
import { cityKey, cityPresets, dashboardCities } from './public/studio-cities.js';

const preview = process.argv.includes('--preview');
const people = ['Cait', 'Clark'];
const passwords = [process.env.STUDIO_CAIT_PASSWORD, process.env.STUDIO_CLARK_PASSWORD];
if (!preview && (passwords.some(password => !password || password.length < 16) || passwords[0] === passwords[1])) {
  throw new Error('Give Cait and Clark different Studio passwords of at least 16 characters each.');
}
const port = Number(process.env.STUDIO_PORT || (preview ? 4180 : 4181));
const directory = process.env.STUDIO_DATA_DIR || fileURLToPath(new URL('./data/', import.meta.url));
mkdirSync(directory, { recursive: true, mode: 0o700 });
const database = new DatabaseSync(join(directory, preview ? 'preview.sqlite' : 'studio.sqlite'));
database.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY, author TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL, link TEXT NOT NULL DEFAULT '', created TEXT NOT NULL,
    pinned INTEGER NOT NULL DEFAULT 0, sample INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    name TEXT NOT NULL, type TEXT NOT NULL, contents BLOB NOT NULL
  );
  CREATE TABLE IF NOT EXISTS replies (
    id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    author TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cities (person TEXT PRIMARY KEY, city TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS board (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY, author TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL,
    link TEXT NOT NULL, note TEXT NOT NULL, created TEXT NOT NULL, sample INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS track_listens (
    track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    person TEXT NOT NULL, PRIMARY KEY (track_id, person)
  );
  CREATE TABLE IF NOT EXISTS preview_seeds (name TEXT PRIMARY KEY);
`);
database.exec('BEGIN IMMEDIATE');
try {
  const earlier = hours => new Date(Date.now() - hours * 3600_000).toISOString();
  const fresh = database.prepare('INSERT OR IGNORE INTO board VALUES (1, 0)').run().changes;
  if (fresh) database.prepare('INSERT INTO cities VALUES (?, ?)').run('Cait', JSON.stringify(cityPresets[0]));
  if (fresh && preview) {
    const sample = database.prepare('INSERT INTO posts VALUES (?, ?, ?, ?, ?, ?, ?, 1)');
    sample.run('sample-trip', 'Cait', 'A Saturday by the water?', 'Coffee first, then a slow walk somewhere by the water. Saving this for a weekend with nothing on the calendar.', '', earlier(2), 0);
    sample.run('sample-list', 'Clark', 'Things we want to make', 'Let’s start a running list of little projects we’d actually be excited to do together.', '', earlier(4), 1);
    database.prepare('INSERT INTO replies VALUES (?, ?, ?, ?, ?)').run('sample-reply', 'sample-trip', 'Clark', 'I’m in. Let’s pick a weekend.', earlier(1));
  }
  if (preview && database.prepare("INSERT OR IGNORE INTO preview_seeds VALUES ('music')").run().changes) {
    const sampleTrack = database.prepare('INSERT INTO tracks VALUES (?, ?, ?, ?, ?, ?, ?, 1)');
    sampleTrack.run('sample-club-classics', 'Cait', 'Club classics', 'Charli xcx',
      'https://www.youtube.com/watch?v=bg9EmWTRt3Y', 'For when the night is just getting started.', earlier(1));
    sampleTrack.run('sample-baddy', 'Clark', 'Baddy On The Floor', 'Jamie xx feat. Honey Dijon',
      'https://jamiexx.bandcamp.com/track/baddy-on-the-floor-1', '', earlier(2));
    database.prepare('UPDATE board SET revision = revision + 1 WHERE id = 1').run();
  }
  database.exec('COMMIT');
} catch (error) {
  database.exec('ROLLBACK');
  throw error;
}

const selectPosts = database.prepare('SELECT id, author, title, body, link, created, pinned, sample FROM posts ORDER BY created DESC, rowid DESC');
const selectPhotos = database.prepare('SELECT id, post_id, name FROM photos ORDER BY rowid');
const selectReplies = database.prepare('SELECT id, post_id, author, body, created FROM replies ORDER BY rowid');
const selectCities = database.prepare('SELECT person, city FROM cities');
const selectTracks = database.prepare('SELECT * FROM tracks ORDER BY created DESC, rowid DESC');
const selectListens = database.prepare('SELECT track_id, person FROM track_listens');
const readRevision = database.prepare('SELECT revision FROM board WHERE id = 1');
const postById = database.prepare('SELECT author FROM posts WHERE id = ?');
const photoById = database.prepare('SELECT type, contents FROM photos WHERE id = ?');
const insertPost = database.prepare('INSERT INTO posts (id, author, body, link, created) VALUES (?, ?, ?, ?, ?)');
const insertPhoto = database.prepare('INSERT INTO photos VALUES (?, ?, ?, ?, ?)');
const insertReply = database.prepare('INSERT INTO replies VALUES (?, ?, ?, ?, ?)');
const pinPost = database.prepare('UPDATE posts SET pinned = ? WHERE id = ?');
const deletePost = database.prepare('DELETE FROM posts WHERE id = ?');
const trackById = database.prepare('SELECT author FROM tracks WHERE id = ?');
const insertTrack = database.prepare('INSERT INTO tracks (id, author, title, artist, link, note, created) VALUES (?, ?, ?, ?, ?, ?, ?)');
const deleteTrack = database.prepare('DELETE FROM tracks WHERE id = ?');
const markListened = database.prepare('INSERT OR IGNORE INTO track_listens VALUES (?, ?)');
const markUnheard = database.prepare('DELETE FROM track_listens WHERE track_id = ? AND person = ?');
const saveCity = database.prepare('INSERT INTO cities VALUES (?, ?) ON CONFLICT(person) DO UPDATE SET city = excluded.city');
const revise = database.prepare('UPDATE board SET revision = revision + 1 WHERE id = 1');

const publicFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/open-preview.js', ['open-preview.js', 'text/javascript; charset=utf-8']],
  ['/daily-quote.js', ['daily-quote.js', 'text/javascript; charset=utf-8']],
  ['/japanese-words.js', ['japanese-words.js', 'text/javascript; charset=utf-8']],
  ['/studio-calendar.js', ['studio-calendar.js', 'text/javascript; charset=utf-8']],
  ['/studio-cities.js', ['studio-cities.js', 'text/javascript; charset=utf-8']],
  ['/studio.svg', ['studio.svg', 'image/svg+xml']],
  ['/studio.png', ['studio.png', 'image/png']],
  ['/tokyo-night.jpg', ['tokyo-night.jpg', 'image/jpeg']],
  ['/instrument-serif.woff2', ['instrument-serif.woff2', 'font/woff2']],
  ['/instrument-serif-italic.woff2', ['instrument-serif-italic.woff2', 'font/woff2']],
  ['/inter.woff2', ['inter.woff2', 'font/woff2']],
  ...japaneseWords.map(({ audio }) => ['/pronunciation/' + audio, ['pronunciation/' + audio, 'audio/mp4']]),
  ...(preview ? [['/boardwalk.jpg', ['boardwalk.jpg', 'image/jpeg']]] : []),
].map(([path, [file, type]]) => [path, { type, content: readFileSync(new URL('./public/' + file, import.meta.url)) }]));

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function requireValue(condition, status, message) {
  if (!condition) throw new RequestError(status, message);
}

function sendAsset(req, res, asset) {
  const { type, content } = asset;
  const headers = { 'Content-Type': type, 'Content-Length': content.length };
  if (type === 'audio/mp4') {
    headers['Accept-Ranges'] = 'bytes';
    if (req.headers.range) {
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      const endOfFile = content.length - 1;
      const start = range?.[1] ? Number(range[1]) : Math.max(0, content.length - Number(range?.[2]));
      const end = range?.[1] && range[2] ? Math.min(endOfFile, Number(range[2])) : endOfFile;
      if (!Number.isSafeInteger(start) || start > end) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + content.length, 'Accept-Ranges': 'bytes' }).end();
        return;
      }
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + content.length;
      headers['Content-Length'] = end - start + 1;
      res.writeHead(206, headers).end(req.method === 'HEAD' ? undefined : content.subarray(start, end + 1));
      return;
    }
  }
  res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : content);
}

function cleanText(value, max, label) {
  requireValue(typeof value === 'string' && value.length <= max, 400, label + ' is too long or invalid.');
  return value.trim();
}
const digest = value => createHash('sha256').update(value).digest();
const passwordDigests = preview ? [] : passwords.map(digest);

function identify(req, res) {
  if (preview) {
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || '');
    requireValue(local && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'] &&
      !req.headers['tailscale-user-login'], 403, 'The preview is available on this Mac only.');
    return null;
  }
  const [form, token] = (req.headers.authorization || '').split(' ');
  if (form?.toLowerCase() === 'basic' && token) {
    const decoded = Buffer.from(token, 'base64').toString();
    const colon = decoded.indexOf(':');
    const index = people.findIndex(person => person.toLowerCase() === decoded.slice(0, colon).toLowerCase());
    if (colon >= 0 && index >= 0 && timingSafeEqual(digest(decoded.slice(colon + 1)), passwordDigests[index])) return people[index];
  }
  res.setHeader('WWW-Authenticate', 'Basic realm="CK Studio", charset="UTF-8"');
  throw new RequestError(401, 'Sign in using your Studio name and password.');
}

function cities() {
  return Object.fromEntries(selectCities.all().map(row => [row.person, JSON.parse(row.city)]));
}

function readBoard() {
  const posts = selectPosts.all().map(post => ({ ...post, photos: [], replies: [] }));
  const byId = new Map(posts.map(post => [post.id, post]));
  if (byId.has('sample-trip')) byId.get('sample-trip').photos.push({
    id: 'sample-boardwalk', name: 'A boardwalk through sea oats toward the Gulf', url: './boardwalk.jpg',
  });
  for (const { id, post_id, name } of selectPhotos.all()) {
    byId.get(post_id).photos.push({ id, name, url: './api/photos/' + id });
  }
  for (const { id, post_id, author, body, created } of selectReplies.all()) {
    byId.get(post_id).replies.push({ id, author, body, created });
  }
  const tracks = selectTracks.all().map(track => ({ ...track, heardBy: [] }));
  const byTrack = new Map(tracks.map(track => [track.id, track]));
  for (const { track_id, person } of selectListens.all()) byTrack.get(track_id).heardBy.push(person);
  return { posts, tracks, cities: cities(), preview, revision: readRevision.get().revision };
}

async function readPayload(req) {
  requireValue(req.headers['x-studio-request'] === '1' &&
    req.headers['content-type'] === 'application/json', 403, 'Studio could not verify this request.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    requireValue(size <= 33 * 1024 * 1024, 413, 'Choose up to four photos of 6 MB each.');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  throw new RequestError(400, 'Studio could not read the request.');
}

function parseLink(value) {
  const input = cleanText(value, 2000, 'The link');
  if (!input) return '';
  const link = URL.parse(input);
  requireValue(link && ['http:', 'https:'].includes(link.protocol), 400, 'Enter a full HTTP or HTTPS link.');
  return link.href;
}

function parsePhotos(images) {
  requireValue(Array.isArray(images) && images.length <= 4, 400, 'Choose up to four photos per post.');
  return images.map(image => {
    requireValue(image && typeof image === 'object', 400, 'Studio could not read the photo.');
    const name = cleanText(image.name, 255, 'The photo name');
    const encoded = cleanText(image.base64, 8 * 1024 * 1024, 'The photo');
    const contents = Buffer.from(encoded, 'base64');
    const signature = contents.subarray(0, 12).toString('hex');
    const type = [
      [/^89504e470d0a1a0a/, 'image/png'],
      [/^ffd8ff/, 'image/jpeg'],
      [/^474946383[79]61/, 'image/gif'],
      [/^52494646.{8}57454250/, 'image/webp'],
    ].find(([pattern]) => pattern.test(signature))?.[1];
    requireValue(type, 400, 'Choose a JPEG, PNG, GIF or WebP photo.');
    return { name: name || 'Photo', type, contents };
  });
}

function parseCity(value) {
  requireValue(value && typeof value === 'object', 400, 'Choose a city from the search results.');
  const city = {
    name: cleanText(value.name, 120, 'The city name'),
    region: cleanText(value.region, 250, 'The city region'),
    zone: cleanText(value.zone, 100, 'The time zone'),
    lat: value.lat, lon: value.lon, unit: value.unit,
  };
  requireValue(city.name && Number.isFinite(city.lat) && Math.abs(city.lat) <= 90 &&
    Number.isFinite(city.lon) && Math.abs(city.lon) <= 180 && ['F', 'C'].includes(city.unit), 400, 'The city details are invalid.');
  try { new Intl.DateTimeFormat('en', { timeZone: city.zone }); }
  catch { throw new RequestError(400, 'The time zone is invalid.'); }
  return city;
}

function changeBoard(payload, user) {
  const actor = user || payload.actor;
  requireValue(people.includes(actor), 400, 'Choose Cait or Clark.');
  const created = new Date().toISOString();
  if (payload.action === 'city') {
    saveCity.run(actor, JSON.stringify(parseCity(payload.city)));
    return;
  }
  if (payload.action === 'track') {
    const title = cleanText(payload.title, 180, 'The song title');
    const artist = cleanText(payload.artist, 180, 'The artist');
    const link = parseLink(payload.link);
    const note = cleanText(payload.note, 1000, 'The track note');
    requireValue(title && artist, 400, 'Enter the song title and artist.');
    insertTrack.run(randomUUID(), actor, title, artist, link, note, created);
    return;
  }
  if (payload.action === 'listen' || payload.action === 'remove-track') {
    const id = cleanText(payload.id, 70, 'The track ID');
    const track = trackById.get(id);
    requireValue(track, 404, 'This track is no longer on the music board.');
    if (payload.action === 'remove-track') {
      requireValue(track.author === actor, 403, 'Only the person who added a track can remove it.');
      deleteTrack.run(id);
    } else {
      requireValue(typeof payload.heard === 'boolean' && track.author !== actor, 400, 'Choose a listening status for a track shared with you.');
      const change = payload.heard ? markListened : markUnheard;
      change.run(id, actor);
    }
    return;
  }
  if (payload.action === 'post') {
    const body = cleanText(payload.body, 6000, 'The note');
    const link = parseLink(payload.link);
    const photos = parsePhotos(payload.photos);
    requireValue(body || link || photos.length, 400, 'Add a thought, link, or photo first.');
    const id = randomUUID();
    insertPost.run(id, actor, body, link, created);
    for (const photo of photos) insertPhoto.run(randomUUID(), id, photo.name, photo.type, photo.contents);
    return;
  }
  const id = cleanText(payload.id, 70, 'The post ID');
  const post = postById.get(id);
  requireValue(post, 404, 'This post is no longer on the board.');
  if (payload.action === 'reply') {
    const body = cleanText(payload.body, 2000, 'The reply');
    requireValue(body, 400, 'Write a reply first.');
    insertReply.run(randomUUID(), id, actor, body, created);
  } else if (payload.action === 'pin') {
    requireValue(typeof payload.pinned === 'boolean', 400, 'Choose a pin state.');
    pinPost.run(Number(payload.pinned), id);
  } else if (payload.action === 'delete') {
    requireValue(post.author === actor, 403, 'Only the author can delete this post.');
    deletePost.run(id);
  } else {
    throw new RequestError(400, 'Studio could not recognize the action.');
  }
}

const server = createServer(async (req, res) => {
  const json = (status, value) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(value));
  };
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const user = identify(req, res);
    const { pathname, searchParams } = new URL(req.url, 'http://127.0.0.1');
    if ((req.method === 'GET' || req.method === 'HEAD') && publicFiles.has(pathname)) {
      sendAsset(req, res, publicFiles.get(pathname));
      return;
    }
    if (req.method === 'GET' && pathname === '/api/board') {
      if (searchParams.get('revision') === String(readRevision.get().revision)) {
        res.writeHead(204).end();
        return;
      }
      json(200, { ...readBoard(), user });
      return;
    }
    if (req.method === 'POST' && pathname === '/api/board') {
      const payload = await readPayload(req);
      database.exec('BEGIN IMMEDIATE');
      try {
        changeBoard(payload, user);
        revise.run();
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
      json(200, { ...readBoard(), user });
      return;
    }
    if (req.method === 'GET' && pathname === '/api/cities') {
      const name = cleanText(searchParams.get('q'), 100, 'The city name');
      requireValue(name.length >= 3, 400, 'Enter at least three characters.');
      try { json(200, await findCities(name)); }
      catch { throw new RequestError(502, 'City search is unavailable. Try again in a moment.'); }
      return;
    }
    if (req.method === 'GET' && pathname === '/api/weather') {
      const saved = cities();
      const forecast = Object.fromEntries(await Promise.all(dashboardCities(saved).map(async ({ city }) => [
        cityKey(city), await currentWeather(city),
      ])));
      if (searchParams.get('view') === 'dashboard') {
        json(200, forecast);
        return;
      }
      const results = Object.entries(saved).map(([person, city]) => [
        person, { city, weather: forecast[cityKey(city)] },
      ]);
      json(200, Object.fromEntries(results));
      return;
    }
    if (req.method === 'GET' && /^\/api\/photos\/[0-9a-f-]{36}$/.test(pathname)) {
      const photo = photoById.get(pathname.split('/').at(-1));
      requireValue(photo, 404, 'Photo not found.');
      res.writeHead(200, { 'Content-Type': photo.type });
      res.end(photo.contents);
      return;
    }
    throw new RequestError(404, 'This page is unavailable.');
  } catch (error) {
    if (!(error instanceof RequestError)) console.error(error);
    if (!res.headersSent) json(error.status || 500, error.status ? { error: error.message } : { error: 'Studio could not finish the request.' });
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log('CK Studio ' + (preview ? 'preview' : 'shared board') + ' at http://127.0.0.1:' + port);
});
