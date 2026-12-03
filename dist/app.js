import { collection } from './content.js';

const icons = {
  logo: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="18" cy="6" r="1" fill="currentColor"/>',
  home: '<path d="m3 10 9-7 9 7v10H3zm6 10v-7h6v7"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-2c0-3 2-5 5-5h2c3 0 5 2 5 5v2m2-16a3 3 0 0 1 0 6m1 3c2 0 3 2 3 5"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 17-6-6-8 9"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="currentColor"/><circle cx="15" cy="17" r="2.5" fill="currentColor"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
  heart: '<path d="M20.5 5.8a5 5 0 0 0-7.1 0L12 7.2l-1.4-1.4a5 5 0 1 0-7.1 7.1L12 21l8.5-8.1a5 5 0 0 0 0-7.1Z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>'
};

const icon = id => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[id] + '</svg>';
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const layout = document.querySelector('#layout');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const dateLabel = input => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(input));
const names = { home: 'Home', community: 'Feed', photos: 'Photos', account: 'Settings', member: 'Profile', search: 'Search' };
const userRoute = username => 'member/' + esc(username);

const state = { account: null, connecting: true, failure: '', data: null, error: '', search: '', photoMode: 'all' };
let epoch = 0;
let busy = false;
let hideToast;
let photoObjectUrl;
const currentRoute = () => location.hash.slice(1) || 'home';
const page = () => currentRoute().split('/')[0];

function flash(message) {
  clearTimeout(hideToast);
  toast.textContent = message;
  toast.hidden = false;
  hideToast = setTimeout(() => { toast.hidden = true; }, 4300);
}

async function api(path, body) {
  const multipart = body instanceof FormData;
  const response = await fetch('/api/' + path, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', ...(multipart ? {} : { headers: { 'Content-Type': 'application/json' } }),
    body: multipart ? body : JSON.stringify(body)
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || 'Please try again.');
  return value;
}

function button(label, action, type = '', glyph = '', attrs = '') {
  return `<button type="button" class="button ${type}" data-action="${action}" ${attrs}>${glyph ? icon(glyph) : ''}${label}</button>`;
}

function link(label, route, type = '', glyph = '') {
  return `<a class="button ${type}" href="#${route}">${glyph ? icon(glyph) : ''}${label}</a>`;
}

function initials(name) {
  return String(name).trim().split(/\s+/).slice(0, 2).map(word => esc(word[0]?.toUpperCase())).join('');
}

function avatar(name, size = '') {
  return '<span class="avatar ' + size + '" aria-hidden="true">' + initials(name) + '</span>';
}

function heading(title, description, action = '') {
  return `<header class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>${action}</header>`;
}

function nav(label, route, glyph) {
  return `<a class="nav-link" href="#${route}"${page() === route ? ' aria-current="page"' : ''}>${icon(glyph)}<span>${label}</span></a>`;
}

function render() {
  const focusedAction = layout.contains(document.activeElement) && document.activeElement.dataset.action;
  const route = page();
  const pages = { home, community, photos, account, member, search };
  const body = state.connecting ? '<section class="panel"><p role="status">Connecting to picturegrame…</p></section>'
    : state.failure ? '<section class="panel"><h1>Connection unavailable</h1><p>' + esc(state.failure) + '</p>' + button('Retry', 'retry', 'primary') + '</section>'
    : state.error ? '<section class="panel"><h1>' + (names[route] || 'picturegrame') + '</h1><p>' + esc(state.error) + '</p>' + button('Retry', 'refresh') + '</section>'
    : Object.hasOwn(pages, route) ? pages[route]() : home();
  layout.innerHTML = `<div class="shell">
    <aside class="sidebar">
      <a class="logo" href="#home"><span>${icon('logo')}</span>picturegrame</a>
      <nav aria-label="Main navigation">
        ${nav('Home', 'home', 'home')}
        <div class="nav-label">Discover</div>
        ${nav('Feed', 'community', 'home')}${nav('Photos', 'photos', 'photo')}
        <div class="nav-label">Account</div>
        ${nav('Settings', 'account', 'settings')}
      </nav>
      <div class="sidebar-bottom">${state.account
        ? '<a href="#' + userRoute(state.account.username) + '" class="profile-link">' + avatar(state.account.name) + '<span><strong>' + esc(state.account.name) + '</strong><small>@' + esc(state.account.username) + '</small></span></a>'
        : '<p>Join picturegrame to share photos and connect with members.</p>' + button('Create account', 'signup', 'primary wide')}</div>
    </aside>
    <div class="main-shell">
      <header class="topbar">
        <span class="breadcrumb">${names[route] || 'Home'}</span>
        <form class="search-form" data-form="search">${icon('search')}<input type="search" name="query" aria-label="Search members by username" placeholder="Search members" value="${esc(state.search)}" required></form>
        <div class="top-actions">${state.account
          ? '<a class="profile-mini" href="#' + userRoute(state.account.username) + '" aria-label="My profile">' + avatar(state.account.name) + '</a>'
          : button('Sign in', 'login', 'plain') + button('Join picturegrame', 'signup', 'primary compact')}</div>
      </header>
      <main id="content" tabindex="-1">${body}</main>
    </div></div>`;
  if (focusedAction) [...layout.querySelectorAll('[data-action]')].find(element => element.dataset.action === focusedAction)?.focus({ preventScroll: true });
}

function titleRow(title, action = '') {
  return '<div class="section-title"><h2>' + title + '</h2>' + action + '</div>';
}

function home() {
  return `<div class="dashboard">
    <div class="stack gap">
      <section class="hero"><div class="hero-copy"><span class="hero-label">A place for your moments</span>
        <h1>Share life as it happens.</h1><p>Post a photo, discover your community, and save the moments you love.</p>
        <div class="actions">${button('Share a photo', 'upload', 'primary')}${link('Explore photos', 'photos', 'hero-link')}</div>
      </div></section>
      <section>${titleRow('Your community', link('Open feed', 'community', 'text'))}
        ${state.data?.feed?.items.length ? '<div class="photo-grid">' + state.data.feed.items.slice(0, 3).map(item => photoCard(item)).join('') + '</div>' :
          `<article class="panel empty"><div class="feature-icon lilac">${icon('photo')}</div><div><h3>Your photo feed starts here</h3><p>Share a photo or connect with members to see their moments.</p></div>${link('Open feed', 'community', 'secondary')}</article>`}
      </section>
      <section>${titleRow('Field Notes', link('Open photos', 'photos', 'text'))}<div class="photo-grid small-grid">${collection.map(photo => photoCard(photo, true)).join('')}</div></section>
    </div>
    <aside class="stack gap right-rail">
      <section class="panel explorer">
        <h2>Explore picturegrame</h2>
        <a href="#community"><span class="feature-icon lilac">${icon('home')}</span><span><strong>Feed</strong><small>Photos shared by members</small></span></a>
        <a href="#photos"><span class="feature-icon sage">${icon('photo')}</span><span><strong>Photos</strong><small>Discover and save moments</small></span></a>
        <a href="#search"><span class="feature-icon peach">${icon('people')}</span><span><strong>Find people</strong><small>Connect with the community</small></span></a>
      </section>
    </aside></div>`;
}

function community() {
  const items = state.data?.feed?.items ?? [];
  return heading('Feed', 'Photos from people in your community.', button('Share a photo', 'upload', 'primary', 'plus'))
    + (items.length ? '<div class="photo-grid">' + items.map(item => photoCard(item)).join('') + '</div>' : '<p class="empty-note">No photos yet. Share a photo or connect with members to get started.</p>')
    + (state.data?.feed?.next ? button('Load more photos', 'more', 'secondary') : '');
}

function photoCard(item, editorial = false) {
  const id = editorial ? 'field-' + item.id : item.id;
  const src = editorial ? '/media/' + item.id + '.jpg' : '/api/photo/' + id;
  const saved = state.account?.favorites.includes(id);
  const caption = editorial ? item.title : item.text;
  return `<article class="photo-card">
    <button type="button" class="photo-open" data-action="photo/${id}" aria-label="Open ${esc(caption || 'photo')}"><img src="${src}" loading="lazy" alt="${esc(editorial ? item.alt : caption || 'Member photo')}"></button>
    <div class="photo-meta"><div><strong>${esc(caption || 'Untitled')}</strong><small>${editorial ? 'Field Notes' : '<a href="#' + userRoute(item.author.username) + '">@' + esc(item.author.username) + '</a>'}</small></div>
    <div class="photo-actions">${button(icon('heart'), 'favorite/' + id, 'icon quiet' + (saved ? ' saved' : ''), '', 'aria-label="' + (saved ? 'Remove favorite' : 'Save photo') + '" aria-pressed="' + Boolean(saved) + '"')}${item.own ? button(icon('more'), 'remove/' + id, 'icon quiet', '', 'aria-label="Manage photo"') : ''}</div></div></article>`;
}

function photos() {
  const saved = state.photoMode === 'saved';
  const items = state.data?.feed?.items ?? [];
  const field = saved ? collection.filter(photo => state.account?.favorites.includes('field-' + photo.id)) : collection;
  return heading('Photos', 'Discover photo collections and moments from the community.', button('Share a photo', 'upload', 'primary', 'plus'))
    + `<div class="tabs">${button('Discover', 'photos/all', saved ? 'plain' : 'selected')}${button('Saved photos', 'photos/saved', saved ? 'selected' : 'plain')}</div>
    ${field.length ? '<section class="stack"><h2>' + (saved ? 'Saved from Field Notes' : 'Field Notes') + '</h2><div class="photo-grid">' + field.map(photo => photoCard(photo, true)).join('') + '</div></section>' : ''}
    <section class="section stack"><h2>${saved ? 'Saved from the community' : 'Community photos'}</h2>
    ${items.length ? '<div class="photo-grid">' + items.map(item => photoCard(item)).join('') + '</div>' : '<p class="empty-note">' + (saved ? 'Save a photo to find it here.' : 'Be the first to share a photo.') + '</p>'}
    ${state.data?.feed?.next ? button('Load more photos', 'more', 'secondary') : ''}</section>`;
}


function account() {
  const me = state.account;
  if (!me) return heading('Your account', 'Set up your profile and choose who can see your updates.') + '<div class="panel actions">' + button('Create account', 'signup', 'primary') + button('Sign in', 'login', 'secondary') + '</div>';
  const connections = state.data?.connections ?? [];
  return heading('Settings', 'Manage your profile, connections, and preferences.', button('Sign out', 'logout', 'secondary'))
    + `<div class="settings-grid"><section class="panel"><h2>Profile</h2>
      <form class="stack" data-form="settings">
        <label class="field">Display name<input name="name" value="${esc(me.name)}" minlength="2" maxlength="45" required></label>
        <label class="field">Bio<textarea name="bio" rows="2" maxlength="160">${esc(me.bio)}</textarea></label>
        <label class="field">Profile visibility<select name="visibility"><option value="public"${me.visibility === 'public' ? ' selected' : ''}>Public</option><option value="private"${me.visibility === 'private' ? ' selected' : ''}>Approved connections only</option></select></label>
        <p class="muted">Your username and display name appear in search. The visibility setting applies to your bio and photos.</p>
        <button class="button primary">Save profile</button>
      </form></section>
      <div class="stack"><section class="panel"><h2>Connections</h2>
        ${connections.length ? connections.map(item => `<div class="list-row"><a href="#${userRoute(item.username)}">${esc(item.name)}<small>@${esc(item.username)}</small></a><div class="actions">
          ${item.status === 'pending' ? button('Approve', 'approve/' + esc(item.username), 'primary compact') : '<span class="pill">Approved</span>'}
          ${button(item.status === 'pending' ? 'Decline' : 'Remove', 'drop/' + esc(item.username), 'secondary compact')}</div></div>`).join('') : '<p class="muted">Connection requests appear here.</p>'}
      </section></div></div>`;
}

function member() {
  const profile = state.data?.member;
  if (!profile) return heading('Member profile', 'Loading profile…');
  const action = profile.own ? link('Edit profile', 'account', 'secondary')
    : profile.connection ? button(profile.connection === 'approved' ? 'Disconnect' : 'Cancel request', 'withdraw/' + esc(profile.username), 'secondary')
      : button('Request connection', 'connect/' + esc(profile.username), 'primary', 'plus');
  const pictures = state.data.photos?.items ?? [];
  return `<section class="panel member-header">${avatar(profile.name, 'large')}
    <div><h1>${esc(profile.name)}</h1><p>@${esc(profile.username)} ${profile.visibility === 'private' ? ' · Private profile' : ''}</p>
    ${profile.bio ? '<p>' + esc(profile.bio) + '</p>' : ''}</div>${action}</section>
    ${profile.visible ? '<section class="section stack"><h2>Photos</h2>' +
      (pictures.length ? '<div class="photo-grid">' + pictures.map(item => photoCard(item)).join('') + '</div>' : '<p class="muted">No photos yet.</p>') +
      (state.data.photos.next ? button('Load more photos', 'profile-photos', 'secondary') : '') + '</section>'
      : '<section class="panel section empty">' + icon('lock') + '<div><h2>Private profile</h2><p>Request a connection to see this member’s photos.</p></div></section>'}`;
}

function search() {
  const results = state.data?.members;
  return heading('Find members', state.search ? 'Usernames starting with “' + esc(state.search) + '”' : 'Enter a username in the search bar.')
    + (results?.length ? '<div class="panel">' + results.map(person => '<a class="list-row identity" href="#' + userRoute(person.username) + '">' + avatar(person.name) + '<span><strong>' + esc(person.name) + '</strong><small>@' + esc(person.username) + '</small></span></a>').join('') + '</div>'
    : '<p class="empty-note">' + (results ? 'No members found.' : 'Search results appear here.') + '</p>');
}

async function refresh() {
  const version = ++epoch;
  state.error = '';
  const route = page();
  let data = {};
  try {
    if (['home', 'community'].includes(route)) data.feed = await api('feed?kind=photo');
    if (route === 'photos') data.feed = await api('feed?kind=photo' + (state.photoMode === 'saved' ? '&saved=1' : ''));
    if (route === 'account' && state.account) data = await api('connections');
    if (route === 'search' && state.search) data = await api('members?q=' + encodeURIComponent(state.search));
    if (route === 'member') {
      const username = encodeURIComponent(currentRoute().split('/')[1] ?? '');
      ({ member: data.member } = await api('member/' + username));
      if (data.member.visible) data.photos = await api('feed?kind=photo&member=' + username);
    }
  } catch (error) {
    if (version === epoch) state.error = error.message;
  }
  if (version !== epoch) return;
  state.data = data;
  render();
}

function modal(title, body) {
  dialog.innerHTML = '<div class="dialog-title"><h2 id="dialog-title">' + title + '</h2>' + button(icon('close'), 'close', 'icon quiet', '', 'aria-label="Close dialog"') + '</div>' + body;
  if (!dialog.open) dialog.showModal();
}

function auth(mode = 'login') {
  const create = mode === 'signup';
  modal(create ? 'Create your account' : 'Welcome back', `<form class="stack" data-form="${mode}">
    ${create ? '<label class="field">Display name<input name="name" required minlength="2" maxlength="45" autocomplete="name"></label>' : ''}
    <label class="field">Username<input name="username" required minlength="3" maxlength="24" pattern="[a-zA-Z0-9][a-zA-Z0-9_\\-]{2,23}" autocomplete="username" autocapitalize="off"></label>
    <label class="field">Password<input name="password" type="password" maxlength="128" ${create ? 'minlength="12" autocomplete="new-password" placeholder="At least 12 characters"' : 'autocomplete="current-password"'} required></label>
    <p class="error" data-error role="alert" hidden></p><button class="button primary wide">${create ? 'Create account' : 'Sign in'}</button>
    </form><div class="form-end">${create ? button('Already a member? Sign in', 'login', 'text') : button('New to picturegrame? Create an account', 'signup', 'text')}</div>`);
}

function openPhoto(id) {
  const editorial = collection.find(item => 'field-' + item.id === id);
  const photo = editorial ?? [...(state.data?.feed?.items ?? []), ...(state.data?.photos?.items ?? [])].find(item => item.id === id);
  if (!photo) return;
  modal(esc(editorial ? photo.title : photo.text || 'Photo'), '<img class="full-photo" src="' + (editorial ? '/media/' + photo.id + '.jpg' : '/api/photo/' + id) + '" alt="' + esc(editorial ? photo.alt : photo.text || 'Member photo') + '">');
}

function uploadDialog() {
  modal('Share a photo', `<form class="stack" data-form="upload">
    <label class="field">Photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required></label>
    <p class="muted">JPEG, PNG, or WebP, up to 5 MB.</p>
    <img id="upload-preview" alt="Selected photo" hidden>
    <label class="field">Caption<textarea name="caption" maxlength="280" rows="2"></textarea></label>
    <p class="muted">${state.account.visibility === 'private' ? 'Visible to approved connections.' : 'This photo will appear on your public profile.'}</p>
    <p class="error" data-error role="alert" hidden></p>
    <button class="button primary">Publish photo</button></form>`);
}

async function loadMore(field = 'feed') {
  const previous = state.data?.[field];
  if (!previous?.next) return;
  const start = epoch;
  const params = new URLSearchParams({ kind: 'photo', before: previous.next });
  if (page() === 'photos' && state.photoMode === 'saved') params.set('saved', '1');
  if (page() === 'member') params.set('member', state.data.member.username);
  const next = await api('feed?' + params);
  if (start === epoch) {
    state.data[field] = { items: [...previous.items, ...next.items], next: next.next };
    render();
  }
}

async function action(name) {
  const [key, id] = name.split('/');
  if (key === 'close') return dialog.close();
  if (key === 'refresh') return refresh();
  if (key === 'retry') return init();
  if (key === 'login' || key === 'signup') return auth(key);
  if (key === 'photo') return openPhoto(id);
  if (key === 'more' || key === 'profile-photos') return loadMore(key === 'profile-photos' ? 'photos' : 'feed');
  if (key === 'photos') { state.photoMode = id; state.data = null; return refresh(); }
  if (!state.account) return auth();
  if (key === 'upload') return uploadDialog();
  if (key === 'logout') {
    await api('logout', {});
    state.account = null;
    flash('Signed out.');
    return refresh();
  }
  if (key === 'favorite') {
    const saved = !state.account.favorites.includes(id);
    ({ account: state.account } = await api('favorites', { id, saved }));
    flash(saved ? 'Photo saved.' : 'Photo removed from favorites.');
    if (page() !== 'photos' || state.photoMode !== 'saved') return render();
  }
  if (['connect', 'withdraw', 'approve', 'drop'].includes(key)) {
    await api('connect', { username: id, action: ({ connect: 'request', drop: 'remove' })[key] ?? key });
    flash(({ connect: 'Connection request sent.', withdraw: 'Connection canceled.', approve: 'Connection approved.', drop: 'Connection removed.' })[key]);
  }
  if (key === 'remove') {
    return modal('Remove this item?', '<p>It will be removed from your profile and the feed.</p><div class="actions">' + button('Remove item', 'confirm-remove/' + id, 'danger') + button('Cancel', 'close', 'secondary') + '</div>');
  }
  if (key === 'confirm-remove') {
    await api('remove', { id });
    dialog.close();
    flash('Item removed.');
  }
  return refresh();
}

async function submit(form) {
  const data = new FormData(form);
  const kind = form.dataset.form;
  if (kind === 'search') {
    state.search = data.get('query').trim();
    if (page() === 'search') return refresh();
    location.hash = 'search';
    return;
  }
  if (kind === 'login' || kind === 'signup') {
    ({ account: state.account } = await api(kind, Object.fromEntries(data)));
    dialog.close();
    flash(kind === 'signup' ? 'Welcome to picturegrame.' : 'Signed in.');
  }
  if (kind === 'settings') { ({ account: state.account } = await api('settings', Object.fromEntries(data))); flash('Profile saved.'); }
  if (kind === 'upload') { await api('photos', data); dialog.close(); state.photoMode = 'all'; flash('Photo published.'); }
  return refresh();
}

document.addEventListener('click', async event => {
  if (event.target.closest('.skip')) { event.preventDefault(); document.querySelector('#content').focus(); return; }
  const target = event.target.closest('[data-action]');
  if (!target) return;
  if (target.dataset.action === 'close-link') return dialog.close();
  if (busy) return;
  busy = true;
  try { await action(target.dataset.action); } catch (error) { flash(error.message); }
  finally { busy = false; }
});

document.addEventListener('submit', async event => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  if (busy) return;
  busy = true;
  const submitButton = form.querySelector('button[type="submit"], button:not([type])');
  if (submitButton) submitButton.disabled = true;
  try { await submit(form); } catch (error) {
    const message = form.querySelector('[data-error]');
    if (message) { message.textContent = error.message; message.hidden = false; } else flash(error.message);
  } finally { busy = false; if (submitButton) submitButton.disabled = false; }
});

dialog.addEventListener('change', event => {
  if (event.target.name !== 'photo') return;
  const preview = dialog.querySelector('#upload-preview');
  if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
  const file = event.target.files[0];
  photoObjectUrl = file && file.size <= 5 * 1024 * 1024 ? URL.createObjectURL(file) : null;
  preview.hidden = !photoObjectUrl;
  if (photoObjectUrl) preview.src = photoObjectUrl;
});

dialog.addEventListener('close', () => {
  if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
  photoObjectUrl = null;
});
window.addEventListener('hashchange', () => {
  if (currentRoute() === 'content') { document.querySelector('#content')?.focus(); return; }
  state.data = null;
  state.error = '';
  render();
  refresh();
  window.scrollTo(0, 0);
  document.querySelector('#content')?.focus({ preventScroll: true });
});

async function init() {
  state.failure = '';
  state.connecting = true;
  render();
  try {
    const session = await api('session');
    state.account = session.account;
  } catch { state.failure = 'picturegrame could not connect to its server.'; }
  state.connecting = false;
  if (state.failure) render();
  else await refresh();
}

init();
