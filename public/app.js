import { dailyQuote } from './daily-quote.js';
import { japaneseWordOfTheDay } from './japanese-words.js';
import { cityKey, cityPresets, dashboardCities } from './studio-cities.js';

const $ = selector => document.querySelector(selector);
const escapeText = (value = '') => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const avatar = person => '<span class="avatar ' + person.toLowerCase() + '" aria-hidden="true">' + (person === 'Cait' ? 'CA' : 'CL') + '</span>';
const people = ['Cait', 'Clark'];
const feed = $('#feed');
const composer = $('#compose-form');
const trackForm = $('#track-form');
const trackList = $('#track-list');
const photoPicker = $('#photo-input');
const cityDialog = $('#city-dialog');
const cityResults = $('#city-results');
const wordAudio = $('#word-audio');
const wordPlay = $('#word-play');
const openReplies = new Set();
const replyDrafts = new Map();
let board = null;
let weather = {};
let weatherRequest = 0;
let identity = 'Cait';
let view = '';
let files = [];
let noticeTimer;
let deletion;
let citySearchRequest = 0;
let savingCity = false;
let pendingItemFocus = '';
let trackFilter = 'all';
let currentWord;

try {
  const actor = localStorage.getItem('ck-preview-actor');
  if (people.includes(actor)) identity = actor;
} catch {}

async function api(path, values) {
  const options = values ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Studio-Request': '1' },
    body: JSON.stringify(values),
  } : undefined;
  const response = await fetch('./api/' + path, options);
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Studio could not finish the request.');
  return data;
}
function notify(message) {
  const notice = $('#notice');
  clearTimeout(noticeTimer);
  notice.textContent = message;
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 4500);
}
async function refreshBoard() {
  const revision = board ? '?revision=' + board.revision : '';
  try {
    const update = await api('board' + revision);
    if (update) applyBoard(update);
  } catch {
    if (!board) {
      feed.innerHTML = '<p class="empty">Studio is unavailable. Reconnecting…</p>';
      feed.setAttribute('aria-busy', 'false');
    }
  }
}
function applyBoard(update) {
  if (board && update.revision < board.revision) return;
  const newCities = JSON.stringify(update.cities) !== JSON.stringify(board?.cities);
  const firstLoad = !board;
  const cityChanged = firstLoad || newCities;
  board = update;
  if (board.user) identity = board.user;
  if (firstLoad) {
    $('#preview-tag').hidden = !board.preview;
    $('#mac-preview').hidden = !board.preview;
    renderIdentity();
  }
  if (cityChanged) {
    renderCities();
    refreshWeather();
  }
  renderFeed();
  renderPinned();
  renderTracks();
  renderLatestTracks();
}
async function mutate(action) {
  const update = await api('board', { ...action, actor: identity });
  applyBoard(update);
}

function renderIdentity() {
  const switcher = board.preview
    ? '<label class="sr-only" for="actor">Preview as</label><select id="actor">' +
      people.map(person => '<option' + (person === identity ? ' selected' : '') + '>' + person + '</option>').join('') + '</select>'
    : '<strong>' + identity + '</strong>';
  $('#identity').innerHTML = '<div class="identity-row">' + avatar(identity) +
    '<div>' + switcher + (board.preview ? '<small>Preview as</small>' : '<small>Studio member</small>') + '</div></div>';
  $('#compose-avatar').innerHTML = avatar(identity);
}
$('#identity').addEventListener('change', event => {
  if (event.target.id !== 'actor') return;
  identity = event.target.value;
  try { localStorage.setItem('ck-preview-actor', identity); } catch {}
  $('#compose-avatar').innerHTML = avatar(identity);
  $('#identity .avatar').outerHTML = avatar(identity);
  renderCities();
  renderFeed();
  renderTracks();
});

function readRoute() {
  const hash = location.hash.slice(1);
  if (hash.startsWith('post-') || hash.startsWith('track-')) {
    pendingItemFocus = hash;
    if (hash.startsWith('track-')) {
      trackFilter = 'all';
      return 'music';
    }
    return 'board';
  }
  pendingItemFocus = '';
  return ['music', 'photos', 'pinned'].includes(hash) ? hash : 'board';
}
function setView() {
  const next = readRoute();
  const changed = view !== next;
  view = next;
  const music = view === 'music';
  for (const nav of document.querySelectorAll('[data-view]')) {
    if (nav.dataset.view === view) nav.setAttribute('aria-current', 'page');
    else nav.removeAttribute('aria-current');
  }
  $('#board-area').hidden = music;
  $('#music-area').hidden = !music;
  $('#music-widget').hidden = music;
  $('#new-post-label').textContent = music ? 'Add a track' : 'New post';
  $('#welcome-title').innerHTML = music ? 'Music <em>board.</em>' : 'Cait &amp; Clark’s <em>studio.</em>';
  $('#welcome-description').textContent = music ? 'Leave a song for the other person to hear later.' : 'A shared space for notes, photos, and new music.';
  $('.composer').hidden = view !== 'board';
  if (changed || pendingItemFocus) {
    if (music) renderTracks();
    else renderFeed();
  }
  focusPendingItem();
}
function focusPendingItem() {
  const item = pendingItemFocus && document.getElementById(pendingItemFocus);
  if (item) {
    pendingItemFocus = '';
    item.focus({ preventScroll: true });
    item.scrollIntoView({ block: 'start' });
  }
}
window.addEventListener('hashchange', () => {
  setView();
  if (!/^#(?:post|track)-/.test(location.hash)) window.scrollTo({ top: 0, behavior: 'instant' });
});

function timeLabel(value) {
  const date = new Date(value);
  const today = new Date();
  const time = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(date);
  if (date.toDateString() === today.toDateString()) return 'Today, ' + time;
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
}
function visiblePosts() {
  if (view === 'photos') return board.posts.filter(post => post.photos.length);
  if (view === 'pinned') return board.posts.filter(post => post.pinned);
  return board.posts;
}
function renderFeed({ preserveFocus = true } = {}) {
  if (!board || view === 'music') return;
  const posts = visiblePosts();
  const active = document.activeElement;
  const target = preserveFocus && feed.contains(active) && active.closest('.post');
  const targetId = target ? target.id : '';
  const action = target ? active.dataset.action : '';
  const isReply = target && active.matches('.reply-form input');
  const selection = isReply ? [active.selectionStart, active.selectionEnd] : [];

  $('#feed-title').textContent = { board: 'On the board', photos: 'Photos', pinned: 'Pinned ideas' }[view];
  $('#feed-count').textContent = posts.length ? posts.length + (posts.length === 1 ? ' post' : ' posts') : '';
  const empty = { board: 'Add the first note, link, or photo.', photos: 'Photos from your posts will appear here.', pinned: 'Pin a post to keep it handy.' }[view];
  feed.innerHTML = posts.length ? posts.map(postMarkup).join('') : '<p class="empty">' + empty + '</p>';
  feed.setAttribute('aria-busy', 'false');

  const replacement = targetId && document.getElementById(targetId);
  if (replacement && isReply) {
    const input = replacement.querySelector('.reply-form input');
    input?.focus({ preventScroll: true });
    if (input) input.setSelectionRange(...selection);
  } else if (replacement && action) {
    replacement.querySelector('[data-action="' + action + '"]')?.focus({ preventScroll: true });
  }
  focusPendingItem();
}
function postMarkup(post) {
  const safeId = escapeText(post.id);
  const count = post.replies.length;
  const replyLabel = count ? count + (count === 1 ? ' reply' : ' replies') : 'Reply';
  const threadOpen = openReplies.has(post.id);
  const when = escapeText(timeLabel(post.created));
  const sampleLabel = post.sample ? '<small class="sample-label"> · Sample</small>' : '';
  const byline = '<div class="post-author">' + avatar(post.author) + '<div><span class="author-name">' + post.author +
    '</span><time datetime="' + escapeText(post.created) + '">' + when + '</time>' + sampleLabel + '</div></div>';
  const pinLabel = post.pinned ? 'Unpin post' : 'Pin post';
  const remove = post.author === identity
    ? '<button type="button" class="icon-button" data-action="delete" aria-label="Delete post" title="Delete post">' + icon('trash') + '</button>'
    : '';
  const controls = '<div class="post-tools"><button type="button" class="icon-button ' + (post.pinned ? 'is-pinned' : '') +
    '" data-action="pin" aria-pressed="' + Boolean(post.pinned) + '" aria-label="' + pinLabel + '" title="' + pinLabel + '">' + icon('pin') + '</button>' + remove + '</div>';
  const heading = post.title ? '<h3>' + escapeText(post.title) + '</h3>' : '';
  const body = post.body ? '<p>' + escapeText(post.body) + '</p>' : '';
  const link = post.link ? '<a class="post-link" target="_blank" rel="noopener" href="' + escapeText(post.link) + '">' +
    icon('external') + '<span>' + escapeText(post.link) + '</span></a>' : '';
  const photos = post.photos.map(photo =>
    '<button class="photo-button" type="button" data-action="photo" aria-label="Open photo ' + escapeText(photo.name) +
    '"><img src="' + escapeText(photo.url) + '" alt="' + escapeText(photo.name) + '"></button>').join('');
  const replies = threadOpen ? threadMarkup(post) : '';
  return '<article class="post" id="post-' + safeId + '" data-id="' + safeId + '" tabindex="-1"><div class="post-header">' + byline + controls + '</div>' +
    (heading || body || link ? '<div class="post-copy">' + heading + body + link + '</div>' : '') +
    (photos ? '<div class="post-photos">' + photos + '</div>' : '') +
    '<div class="post-footer"><button type="button" class="plain-button" data-action="replies" aria-expanded="' + threadOpen + '">' +
    icon('reply') + ' ' + replyLabel + '</button></div>' + replies + '</article>';
}
function threadMarkup(post) {
  const replies = post.replies.map(reply =>
    '<div class="reply">' + avatar(reply.author) + '<div><strong>' + reply.author +
    '</strong> <time datetime="' + escapeText(reply.created) + '">' + escapeText(timeLabel(reply.created)) +
    '</time><p>' + escapeText(reply.body) + '</p></div></div>').join('');
  return '<div class="reply-thread">' + replies + '<form class="reply-form"><label class="sr-only" for="reply-' +
    escapeText(post.id) + '">Reply to ' + post.author + '</label><input id="reply-' + escapeText(post.id) +
    '" placeholder="Write a reply…" maxlength="2000" required value="' + escapeText(replyDrafts.get(post.id)) +
    '"><button class="button secondary" type="submit">Reply</button></form></div>';
}
function renderPinned() {
  const pins = board.posts.filter(post => post.pinned);
  $('#pinned-widget').innerHTML = pins.length
    ? pins.slice(0, 3).map(post => {
      const content = post.title || post.body.split('\n')[0] || post.photos[0]?.name || post.link;
      const label = content.length > 54 ? content.slice(0, 51) + '…' : content;
      return '<a class="pinned-item" href="#post-' + escapeText(post.id) + '">' + escapeText(label) + icon('arrow') + '</a>';
    }).join('') + (pins.length > 3 ? '<a class="pinned-item" href="#pinned">View all pinned ideas ' + icon('arrow') + '</a>' : '')
    : '<p>Pin an idea from the board to see it here.</p>';
}
$('.widgets').addEventListener('click', event => {
  const link = event.target.closest('a');
  if (link?.hash && link.hash === location.hash) {
    pendingItemFocus = link.hash.slice(1);
    focusPendingItem();
  }
});

function recordArt(author) {
  return '<span class="track-art ' + author.toLowerCase() + '" aria-hidden="true"></span>';
}
function renderLatestTracks() {
  const latest = board.tracks.slice(0, 2);
  $('#latest-tracks').innerHTML = latest.length ? latest.map(track =>
    '<a class="mini-track" href="#track-' + escapeText(track.id) + '">' + recordArt(track.author) +
    '<span><strong>' + escapeText(track.title) + '</strong><small>' + escapeText(track.artist) + '</small></span></a>'
  ).join('') : '<p>Add a song for the other person to find later.</p>';
}
function trackMarkup(track) {
  const own = track.author === identity;
  const heard = track.heardBy.includes(identity);
  const heardBy = track.heardBy[0];
  const id = escapeText(track.id);
  const lookup = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(track.title + ' ' + track.artist);
  const play = '<a class="button secondary" data-track-action="open" href="' + escapeText(track.link || lookup) +
    '" target="_blank" rel="noopener">' + (track.link ? 'Open track' : 'Look up song') + ' ' + icon('external') + '</a>';
  const status = own
    ? '<button type="button" class="icon-button" data-track-action="remove" aria-label="Remove track" title="Remove track">' + icon('trash') + '</button>'
    : '<button type="button" class="plain-button" data-track-action="listen" aria-pressed="' + heard + '" title="' +
      (heard ? 'Mark as unheard' : 'Mark as listened') + '">' + icon(heard ? 'check' : 'headphones') +
      (heard ? 'Listened' : 'Mark listened') + '</button>';
  const note = track.note ? '<p class="track-note">' + escapeText(track.note) + '</p>' : '';
  const receipt = own && heardBy ? ' <span class="heard-credit">· Heard by ' + escapeText(heardBy) + '</span>' : '';
  return '<article class="track" id="track-' + id + '" data-id="' + id + '" tabindex="-1">' + recordArt(track.author) +
    '<div class="track-info"><h3>' + escapeText(track.title) + '</h3><p class="artist">' + escapeText(track.artist) +
    '</p><p class="track-credit">From ' + track.author + ' · <time datetime="' + escapeText(track.created) + '">' +
    escapeText(timeLabel(track.created)) + '</time>' + (track.sample ? ' · Sample' : '') + receipt + '</p>' + note +
    '</div><div class="track-item-actions">' + play + status + '</div></article>';
}
function renderTracks() {
  if (!board || view !== 'music') return;
  const active = document.activeElement;
  const activeTrack = active.closest('.track');
  const unheard = board.tracks.filter(track => track.author !== identity && !track.heardBy.includes(identity));
  const tracks = trackFilter === 'unheard' ? unheard : board.tracks;
  $('#unheard-count').textContent = unheard.length || '';
  for (const button of document.querySelectorAll('[data-track-filter]')) {
    button.setAttribute('aria-pressed', String(button.dataset.trackFilter === trackFilter));
  }
  const empty = trackFilter === 'unheard' ? 'You’re caught up on tracks shared with you.' : 'Drop the first song on your music board.';
  trackList.innerHTML = tracks.length ? tracks.map(trackMarkup).join('') : '<p class="empty">' + empty + '</p>';
  trackList.setAttribute('aria-busy', 'false');
  if (activeTrack) {
    const replacement = document.getElementById(activeTrack.id);
    const action = active.dataset.trackAction;
    const target = action ? replacement?.querySelector('[data-track-action="' + action + '"]') : replacement;
    (target || $('[data-track-filter="' + trackFilter + '"]')).focus({ preventScroll: true });
  }
  focusPendingItem();
}
$('.track-filters').addEventListener('click', event => {
  const button = event.target.closest('[data-track-filter]');
  if (!button) return;
  trackFilter = button.dataset.trackFilter;
  renderTracks();
});
trackList.addEventListener('click', async event => {
  const button = event.target.closest('button[data-track-action]');
  if (!button) return;
  const { id } = button.closest('.track').dataset;
  if (button.dataset.trackAction === 'remove') {
    confirmDeletion('remove-track', id);
    return;
  }
  button.disabled = true;
  const heard = button.getAttribute('aria-pressed') !== 'true';
  try {
    await mutate({ action: 'listen', id, heard });
    notify(heard ? 'Marked as listened.' : 'Moved back to To hear.');
  } catch (error) { notify(error.message); }
  finally { button.disabled = false; }
});
trackForm.addEventListener('submit', async event => {
  event.preventDefault();
  const title = $('#track-title').value.trim();
  const artist = $('#track-artist').value.trim();
  if (!title || !artist) {
    notify('Enter the song title and artist.');
    return;
  }
  const fields = [...trackForm.querySelectorAll('button, input, textarea')];
  fields.forEach(field => { field.disabled = true; });
  try {
    trackFilter = 'all';
    await mutate({ action: 'track', title, artist, link: $('#track-link').value, note: $('#track-note').value });
    trackForm.reset();
    trackForm.querySelector('details').open = false;
    notify('Added to the music board.');
  } catch (error) { notify(error.message); }
  finally { fields.forEach(field => { field.disabled = false; }); }
});

feed.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const card = button.closest('.post');
  const { id } = card.dataset;
  if (button.dataset.action === 'replies') {
    if (openReplies.has(id)) openReplies.delete(id);
    else openReplies.add(id);
    renderFeed();
    if (openReplies.has(id)) document.getElementById('reply-' + id)?.focus();
  } else if (button.dataset.action === 'photo') {
    const thumb = button.querySelector('img');
    const full = $('#full-photo');
    full.src = thumb.src;
    full.alt = thumb.alt;
    $('#photo-dialog').showModal();
  } else if (button.dataset.action === 'delete') {
    confirmDeletion('delete', id);
  } else {
    button.disabled = true;
    const pinned = button.getAttribute('aria-pressed') !== 'true';
    try {
      await mutate({ action: 'pin', id, pinned });
      notify(pinned ? 'Pinned to the board.' : 'Unpinned.');
    } catch (error) { notify(error.message); }
    finally { button.disabled = false; }
  }
});
feed.addEventListener('input', event => {
  if (event.target.matches('.reply-form input')) replyDrafts.set(event.target.closest('.post').dataset.id, event.target.value);
});
feed.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  const id = form.closest('.post').dataset.id;
  const input = form.querySelector('input');
  const button = form.querySelector('button');
  const body = input.value.trim();
  if (!body || button.disabled) return;
  button.disabled = true;
  try {
    const update = await api('board', { action: 'reply', id, body, actor: identity });
    if (replyDrafts.get(id)?.trim() === body) replyDrafts.delete(id);
    applyBoard(update);
    notify('Reply posted.');
  } catch (error) { notify(error.message); }
  finally { button.disabled = false; }
});

function focusComposer() {
  if (view === 'music') {
    $('#track-title').focus();
    return;
  }
  if (view !== 'board') {
    history.pushState(null, '', '#board');
    setView();
  }
  $('#post-body').focus();
}
$('#new-post').addEventListener('click', focusComposer);
$('#choose-photos').addEventListener('click', () => photoPicker.click());
photoPicker.addEventListener('change', () => {
  const chosen = [...photoPicker.files];
  photoPicker.value = '';
  if (chosen.length + files.length > 4) {
    notify('Choose up to four photos per post.');
    return;
  }
  if (chosen.some(file => !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type) || !file.size || file.size > 6 * 1024 * 1024)) {
    notify('Choose JPEG, PNG, GIF or WebP photos up to 6 MB each.');
    return;
  }
  files.push(...chosen.map(file => ({ file, url: URL.createObjectURL(file) })));
  renderAttachments();
});
function renderAttachments() {
  const list = $('#attachments');
  list.hidden = !files.length;
  list.innerHTML = files.map(({ file, url }, index) =>
    '<span class="attachment"><img src="' + escapeText(url) + '" alt=""><span>' + escapeText(file.name) +
    '</span><button type="button" class="icon-button" data-remove="' + index + '" aria-label="Remove ' + escapeText(file.name) + '">' +
    icon('x') + '</button></span>').join('');
}
$('#attachments').addEventListener('click', event => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  const [removed] = files.splice(Number(button.dataset.remove), 1);
  URL.revokeObjectURL(removed.url);
  renderAttachments();
  $('#choose-photos').focus();
});
function showLink(visible) {
  $('#link-wrap').hidden = !visible;
  $('#choose-link').setAttribute('aria-expanded', String(visible));
  if (visible) $('#post-link').focus();
  else $('#post-link').value = '';
}
$('#choose-link').addEventListener('click', () => showLink(true));
$('#remove-link').addEventListener('click', () => {
  showLink(false);
  $('#choose-link').focus();
});
function readPhoto({ file }) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, base64: reader.result.split(',', 2)[1] });
    reader.onerror = () => reject(new Error('One of the photos could not be read.'));
    reader.readAsDataURL(file);
  });
}
composer.addEventListener('submit', async event => {
  event.preventDefault();
  const body = $('#post-body').value.trim();
  const link = $('#post-link').value.trim();
  if (!body && !link && !files.length) {
    notify('Add a thought, link, or photo first.');
    $('#post-body').focus();
    return;
  }
  const actor = identity;
  const controls = [...composer.querySelectorAll('button, input, textarea')];
  controls.forEach(control => { control.disabled = true; });
  try {
    const photos = await Promise.all(files.map(readPhoto));
    const update = await api('board', { action: 'post', body, link, photos, actor });
    applyBoard(update);
    composer.reset();
    showLink(false);
    for (const file of files) URL.revokeObjectURL(file.url);
    files = [];
    renderAttachments();
    notify('Posted to the board.');
  } catch (error) { notify(error.message); }
  finally { controls.forEach(control => { control.disabled = false; }); }
});

function weatherInfo(value) {
  const { code, daylight } = value;
  if (code === 0) return [daylight ? 'sun' : 'moon', 'Clear'];
  if (code <= 2) return ['cloud', 'Partly cloudy'];
  if (code === 3) return ['cloud', 'Overcast'];
  if (code < 50) return ['cloud', 'Fog'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['cloud', 'Snow'];
  if (code >= 95) return ['rain', 'Thunderstorms'];
  return ['rain', 'Rain'];
}
const formatClock = (date, zone) => new Intl.DateTimeFormat('en-US', {
  timeZone: zone, hour: 'numeric', minute: '2-digit',
}).format(date);
function updateClocks() {
  const date = new Date();
  $('#today').textContent = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(date);
  for (const clock of document.querySelectorAll('.clock')) clock.textContent = formatClock(date, clock.dataset.zone);
  const quote = $('#daily-quote');
  const todayQuote = dailyQuote(date);
  if (quote.textContent !== todayQuote) {
    quote.textContent = todayQuote;
    quote.closest('.quote-widget').hidden = false;
  }
  renderDailyWord(japaneseWordOfTheDay(date));
}

function renderDailyWord(word) {
  if (word === currentWord) return;
  currentWord = word;
  wordAudio.pause();
  wordAudio.src = './pronunciation/' + word.audio;
  $('#word-text').textContent = word.text;
  $('#word-reading').textContent = word.reading;
  $('#word-romaji').textContent = word.romaji;
  $('#word-meaning').textContent = word.meaning;
  $('#word-source').href = 'https://commons.wikimedia.org/wiki/Special:Redirect/page/' + word.recording;
  $('#word-status').textContent = '';
  updateWordPlay();
  $('#word-widget').hidden = false;
}

function updateWordPlay() {
  const playing = !wordAudio.paused && !wordAudio.ended;
  const label = playing ? 'Pause' : 'Play';
  wordPlay.querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
  wordPlay.querySelector('span').textContent = label;
  wordPlay.setAttribute('aria-label', label + ' pronunciation');
}

wordPlay.addEventListener('click', async () => {
  if (!wordAudio.paused && !wordAudio.ended) {
    wordAudio.pause();
    return;
  }
  const word = currentWord;
  $('#word-status').textContent = '';
  if (wordAudio.error) wordAudio.load();
  try { await wordAudio.play(); }
  catch {
    if (word === currentWord) $('#word-status').textContent = 'The audio could not play. Try again.';
  }
  updateWordPlay();
});
for (const event of ['playing', 'pause', 'ended', 'error']) wordAudio.addEventListener(event, updateWordPlay);

function renderCities() {
  if (!board) return;
  $('#set-city').hidden = Boolean(board.cities[identity]);
  $('#cities').innerHTML = dashboardCities(board.cities).map(({ city, members }) => {
    const key = cityKey(city);
    const value = weather[key];
    const local = members.includes(identity);
    const region = city.region.split(',')[0];
    const place = '<div class="city-person"><span class="city-marker">' + icon('location') +
      '</span><div><span class="city-name">' + escapeText(city.name) + '</span><span class="city-detail">' +
      escapeText(members.join(' & ') || region) + '</span></div></div>';
    const [symbol, condition] = value ? weatherInfo(value) : ['cloud', ''];
    const conditions = value ? icon(symbol) + ' ' + value.temperature + '°' + city.unit + (value.stale ? ' · Last reading' : '')
      : (Object.hasOwn(weather, key) ? 'Weather unavailable' : 'Loading weather…');
    return '<div class="city' + (local ? ' local-city' : '') + '">' + place + '<div class="city-time"><time class="clock" data-zone="' +
      escapeText(city.zone) + '"></time><span class="city-weather" title="' + condition + '">' + conditions + '</span></div></div>';
  }).join('');
  updateClocks();
}
async function refreshWeather() {
  const request = ++weatherRequest;
  try {
    const update = await api('weather?view=dashboard');
    if (request !== weatherRequest) return;
    weather = update;
  } catch {
    if (request !== weatherRequest) return;
    weather = Object.fromEntries(dashboardCities(board.cities).map(({ city }) => [cityKey(city), null]));
  }
  renderCities();
}
function openCitySettings() {
  if (!board) return;
  $('#city-title').textContent = 'Choose ' + (identity === 'Cait' ? 'Cait’s' : 'Clark’s') + ' city';
  $('#city-query').value = '';
  $('#city-save-status').textContent = '';
  cityResults.replaceChildren();
  const saved = board.cities[identity];
  const selected = saved ? cityKey(saved) : '';
  $('#city-presets').replaceChildren(...cityPresets.map(city => cityOption(city, cityKey(city) === selected)));
  cityDialog.showModal();
  $('#city-presets button').focus();
}
function cityOption(city, selected = false) {
  const option = document.createElement('button');
  option.type = 'button';
  option.className = 'city-result';
  if (selected) option.setAttribute('aria-current', 'true');
  option.innerHTML = '<strong>' + escapeText(city.name) + '</strong> <span>' + escapeText(city.region) + '</span>';
  option.addEventListener('click', async () => {
    if (savingCity) return;
    savingCity = true;
    $('#city-save-status').textContent = 'Saving your city…';
    option.setAttribute('aria-busy', 'true');
    try {
      await mutate({ action: 'city', city });
      cityDialog.close();
      notify('City updated.');
    } catch (error) {
      $('#city-save-status').textContent = error.message;
    } finally {
      savingCity = false;
      option.removeAttribute('aria-busy');
    }
  });
  return option;
}
$('#weather-settings').addEventListener('click', openCitySettings);
$('#set-city').addEventListener('click', openCitySettings);
cityDialog.addEventListener('close', () => { citySearchRequest += 1; });
$('#city-search').addEventListener('submit', async event => {
  event.preventDefault();
  const query = $('#city-query').value.trim();
  if (query.length < 3) {
    cityResults.textContent = 'Enter at least three characters.';
    return;
  }
  const request = ++citySearchRequest;
  cityResults.textContent = 'Searching…';
  try {
    const results = await api('cities?q=' + encodeURIComponent(query));
    if (request !== citySearchRequest) return;
    cityResults.replaceChildren();
    if (!results.length) cityResults.textContent = 'No matching cities. Try a nearby city.';
    for (const city of results) cityResults.append(cityOption(city));
  } catch (error) {
    if (request === citySearchRequest) cityResults.textContent = error.message;
  }
});

$('#mac-help').addEventListener('click', () => $('#mac-dialog').showModal());
for (const close of document.querySelectorAll('[data-close]')) {
  close.addEventListener('click', () => close.closest('dialog').close());
}
$('#photo-dialog').addEventListener('close', () => $('#full-photo').removeAttribute('src'));
function confirmDeletion(action, id) {
  deletion = { action, id };
  const track = action === 'remove-track';
  $('#delete-title').textContent = track ? 'Remove this track?' : 'Delete this post?';
  $('#delete-description').textContent = track ? 'This removes the song from both people’s music board.' :
    'This removes the post and its replies from the shared board.';
  $('#confirm-delete').textContent = track ? 'Remove track' : 'Delete post';
  $('#delete-dialog').showModal();
}
$('#confirm-delete').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const { action, id } = deletion;
    await mutate({ action, id });
    $('#delete-dialog').close();
    notify(action === 'remove-track' ? 'Track removed.' : 'Post deleted.');
  } catch (error) { notify(error.message); }
  finally { button.disabled = false; }
});
setView();
updateClocks();
refreshBoard();
setInterval(refreshBoard, 4000);
setInterval(updateClocks, 10000);
setInterval(() => { if (board) refreshWeather(); }, 15 * 60_000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    refreshBoard();
    updateClocks();
  }
});
