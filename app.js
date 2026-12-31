import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import { getFirestore, collection, doc, setDoc, addDoc, updateDoc, deleteDoc, getDoc, arrayUnion, arrayRemove, onSnapshot, query, orderBy, limitToLast, where, getDocs, limit, serverTimestamp, writeBatch, increment } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js';

const ADMIN = 'aleksanderswigost@gmail.com';

const app = initializeApp(window.firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const fail = e => alert(e.code === 'permission-denied' ? 'Not allowed: the Firebase rules may be out of date' : e.message);
const badWord = text => /nigger|nigga/i.test(text); // keep in step with clean() in firestore.rules
const messages = collection(db, 'channels', 'general', 'messages');
const DAY = 24 * 60 * 60 * 1000, MONTH = 30 * DAY, YEAR = 365 * DAY;
const EMOJIS = '😀 😂 🤣 😊 😍 😘 😎 🤔 😴 😭 😡 🥳 😅 🙃 😉 😇 🤯 😱 🤡 💀 👍 👎 👏 🙏 💪 👀 🔥 ✨ 🎉 ❤️ 💔 💯 ✅ ❌ 🎮 🍕'.split(' ');
let recent = [], pinned = [], settings = {}, custom = new Map(), rate, sent = [], pausedUntil = 0, queue = Promise.resolve();
let me, stop = [], timers = [];
let myBan, given = new Map(), bans = new Map(), people = [], msgs = [];
let stick = true, lastId; // stick: keep the chat scrolled to the newest message

// a ban has until: null, a timeout has an end time
const active = b => !!b && (b.until === null || b.until.toMillis() > Date.now());
const banText = b => b.until === null ? 'Banned' : 'Timed out until ' + b.until.toDate().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
const restrict = (uid, name, until) => setDoc(doc(db, 'bans', uid), { name, until }).catch(fail);
const unban = uid => deleteDoc(doc(db, 'bans', uid)).catch(fail);
const blocked = (text, img) => {
  if (active(myBan)) alert(banText(myBan));
  else if (!isAdmin() && settings.break) alert('Technical break');
  else if (!isAdmin() && settings.noMessages) alert('Messages are paused');
  else if (!isAdmin() && img && settings.noImages) alert('Sending images is paused');
  else if (badWord(text)) alert('BANNED WORD');
  else return false;
  return true;
};
const HELP = 'If you have any questions, need help or want to report someone, please contact aleksanderswigost@gmail.com';
async function seeEmail(uid, name) {
  try {
    const s = await getDoc(doc(db, 'emails', uid));
    alert(s.exists() ? `${name}: ${s.data().email}` : `No email saved for ${name} yet. It is saved the next time they open the chat.`);
  } catch (e) { fail(e); }
}
// removes the profile, saved email and badges; the Firebase sign-in account stays
async function deleteProfile(uid, name) {
  try {
    const email = (await getDoc(doc(db, 'emails', uid))).data()?.email;
    if (!confirm(`Delete the profile of ${name}?\n\nEmail: ${email || 'not saved'}\nNote it down to disable the account in Firebase. Unless they are banned, the profile can come back.`)) return;
    const b = writeBatch(db);
    for (const c of ['users', 'emails', 'badges']) b.delete(doc(db, c, uid));
    await b.commit();
  } catch (e) { fail(e); }
}
function toggleHeart(d, m) {
  if (active(myBan)) return alert(banText(myBan));
  const mine = (m.hearts || []).includes(me.uid);
  updateDoc(d.ref, { hearts: mine ? arrayRemove(me.uid) : arrayUnion(me.uid) }).catch(fail);
}
function editMessage(d, m) {
  const text = prompt('Edit message', m.text)?.trim();
  if (text && !blocked(text)) updateDoc(d.ref, { text: text.slice(0, 1000), edited: true }).catch(fail);
}
function openContext(e, d, m) {
  if (String(getSelection())) return; // keep the browser menu for copying selected text
  e.preventDefault();
  const box = $('context'), own = m.uid === me.uid;
  const item = (label, run) => el('button', label, () => { box.hidden = true; run(); });
  const items = [item((m.hearts || []).includes(me.uid) ? 'Remove heart' : 'Heart message', () => toggleHeart(d, m))];
  if ((own || isAdmin()) && m.text) items.push(item('Edit message', () => editMessage(d, m)));
  if (isAdmin()) {
    items.push(item(m.pinned ? 'Unpin message' : 'Pin message', () => updateDoc(d.ref, { pinned: !m.pinned }).catch(fail)));
    if (!own) items.push(
      active(bans.get(m.uid)) ? item('Unban user', () => unban(m.uid)) : item('Ban user', () => restrict(m.uid, m.name, null)),
      item('Timeout user…', () => moderate(m.uid, m.name)),
      item("See user's email", () => seeEmail(m.uid, m.name)));
  }
  box.replaceChildren(...items);
  box.hidden = false;
  place(box, e);
}
// next to the pointer (or the element, when opened with the keyboard), inside the window
function place(box, e) {
  const r = e.currentTarget.getBoundingClientRect();
  const x = e.clientX || r.left, y = e.clientY || r.bottom;
  box.style.left = Math.max(8, Math.min(x, innerWidth - box.offsetWidth - 8)) + 'px';
  box.style.top = Math.max(8, Math.min(y, innerHeight - box.offsetHeight - 8)) + 'px';
}
const person = uid => people.find(p => p.uid === uid);
const nameOf = (uid, fallback) => person(uid)?.nick || fallback;
const picOf = (uid, fallback) => person(uid)?.pic || (uid === me.uid ? myPhoto() : person(uid)?.photoURL || fallback);
const isOnline = u => !!u && u.mode !== 'offline' && Date.now() - u.seen.toMillis() < 150000;
const dot = u => isOnline(u) ? (u.mode === 'dnd' ? ' dnd' : ' online') : '';
const svg = body => `<svg viewBox="0 0 24 24">${body}</svg>`;
const SHIELD = color => `<path fill="${color}" d="M12 1l9 4v6c0 6-4 10-9 12-5-2-9-6-9-12V5z"/>`;
const ICONS = {
  admin: svg('<path fill="#f5b731" d="M2 7l5 4 5-8 5 8 5-4-2 13H4z"/>'),
  supporter: svg('<path fill="#ff5c9a" d="M12 21S2 15 2 8.5A5 5 0 0 1 12 6a5 5 0 0 1 10 2.5C22 15 12 21 12 21z"/>'),
  verified: svg('<path fill="#3b9dff" d="M12 1l3 3h5v5l3 3-3 3v5h-5l-3 3-3-3H4v-5l-3-3 3-3V4h5z"/><path fill="none" stroke="#fff" stroke-width="2.5" d="M7 12l3.5 3.5L17 9"/>')
};
['#cd7f32', '#9aa4b2', '#d4a017', '#1fae8e', '#8b5cf6'].forEach((color, i) =>
  ICONS[i + 1] = svg(SHIELD(color) + `<text x="12" y="16" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${i + 1}</text>`));
function badgesFor(uid) {
  const u = person(uid), b = given.get(uid) || {}, box = el('div', '');
  const years = u?.since ? Math.min(5, Math.floor((Date.now() - u.since.toMillis()) / YEAR)) : 0;
  box.className = 'badges';
  for (const [key, title] of [['admin', 'Admin'], ['verified', 'Verified'], ['supporter', 'Supporter'], [years, years + (years > 1 ? ' years' : ' year')]]) {
    if (key === years ? !years : key === 'admin' ? !u?.admin : !b[key]) continue;
    const icon = el('span', '');
    icon.innerHTML = ICONS[key];
    icon.title = title;
    box.append(icon);
  }
  return box;
}
// pictures are cropped square and shrunk to 256px, so any file size fits in the database
async function shrink(file) {
  const pic = await createImageBitmap(file), side = Math.min(pic.width, pic.height);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 256);
  g.drawImage(pic, (pic.width - side) / 2, (pic.height - side) / 2, side, side, 0, 0, 256, 256);
  return c.toDataURL('image/jpeg', 0.85);
}
const askNotify = () => { if (window.Notification?.permission === 'default') Notification.requestPermission(); };
function notify(m) {
  const mode = person(me.uid)?.mode;
  if (mode === 'offline' || !document.hidden || window.Notification?.permission !== 'granted') return;
  try {
    const n = new Notification(nameOf(m.uid, m.name), { body: m.text || 'Sent an image', icon: 'favicon.png', silent: mode === 'dnd' });
    n.onclick = () => { focus(); n.close(); };
  } catch (e) { console.error(e); } // some phone browsers do not allow this
}
let draft; // new picture: undefined = unchanged, '' = back to the Google one
function editProfile() {
  const u = person(me.uid) || {};
  draft = undefined;
  $('editName').value = u.nick || me.displayName;
  $('editBio').value = u.bio || '';
  $('editBanner').value = u.banner || '#000000';
  $('editMode').value = u.mode || 'online';
  $('editPic').value = '';
  $('editPreview').replaceChildren(avatarFor(nameOf(me.uid, me.displayName), picOf(me.uid)));
  $('edit').showModal();
}
async function saveProfile() {
  askNotify();
  const nick = $('editName').value.trim(), bio = $('editBio').value.trim();
  if (!nick) return alert('Enter a display name');
  if (badWord(nick) || badWord(bio)) return alert('BANNED WORD');
  const data = { nick, bio, banner: $('editBanner').value, mode: $('editMode').value, seen: serverTimestamp(), ...(draft !== undefined && { pic: draft }) };
  if (!person(me.uid)?.since) data.since = serverTimestamp();
  try { await setDoc(doc(db, 'users', me.uid), data, { merge: true }); $('edit').close(); } catch (e) { fail(e); }
}
function showProfile(e, uid, name, photo) {
  const box = $('profile'), u = person(uid);
  const state = active(bans.get(uid)) ? '' : dot(u);
  const banner = el('div', ''), pic = el('div', ''), status = el('p', state === ' dnd' ? 'Do not disturb' : state ? 'Online' : 'Offline');
  banner.className = 'banner';
  banner.style.background = u?.banner || '#000000';
  pic.className = 'pic' + state;
  pic.append(avatarFor(nameOf(uid, name), picOf(uid, photo)));
  status.className = 'status';
  const bio = el('p', u?.bio || '');
  bio.className = 'bio';
  box.replaceChildren(banner, pic, el('h2', nameOf(uid, name)), status, badgesFor(uid), bio);
  if (uid === me.uid) box.append(el('button', 'Edit profile', () => { box.hidden = true; editProfile(); }));
  if (isAdmin()) for (const key of ['supporter', 'verified']) {
    const has = given.get(uid)?.[key];
    box.append(el('button', (has ? 'Remove ' : 'Give ') + key, () => {
      box.hidden = true;
      setDoc(doc(db, 'badges', uid), { [key]: !has }, { merge: true }).catch(fail);
    }));
  }
  if (isAdmin() && u && uid !== me.uid) box.append(el('button', 'Delete profile', () => { box.hidden = true; deleteProfile(uid, nameOf(uid, name)); }));
  box.hidden = false;
  place(box, e);
}
function heartButton(d, m) {
  const hearts = m.hearts || [], mine = hearts.includes(me.uid);
  const b = el('button', (mine ? '♥' : '♡') + (hearts.length ? ' ' + hearts.length : ''), () => toggleHeart(d, m));
  b.className = 'heart' + (hearts.length ? ' has' : '') + (mine ? ' mine' : '');
  b.title = mine ? 'Remove heart' : 'Heart';
  b.setAttribute('aria-pressed', mine);
  return b;
}
function moderate(uid, name) {
  const b = bans.get(uid), on = active(b);
  $('modName').textContent = name;
  $('modEmail').onclick = () => seeEmail(uid, name);
  $('modState').textContent = on ? banText(b) : '';
  $('modUnban').hidden = !on;
  $('modBan').hidden = on && b.until === null;
  $('modBan').onclick = () => { restrict(uid, name, null); $('mod').close(); };
  $('modUnban').onclick = () => { unban(uid); $('mod').close(); };
  $('modMute').onclick = () => {
    const ms = Number($('modTime').value) * Number($('modUnit').value);
    if (!(ms > 0 && ms <= 365 * 86400000)) return alert('Enter a time between 1 minute and 365 days');
    restrict(uid, name, new Date(Date.now() + ms));
    $('mod').close();
  };
  $('mod').showModal();
}

const isAdmin = () => me.email === ADMIN;
const el = (tag, text, click) => {
  const n = document.createElement(tag);
  n.textContent = text;
  if (click) { n.type = 'button'; n.onclick = click; }
  return n;
};
// me.photoURL can stay stuck on the first sign-in's picture, so prefer Google's own copy
const myPhoto = () => me.providerData.find(p => p.providerId === 'google.com')?.photoURL || me.photoURL || '';
function avatarFor(name, url) {
  const letter = el('span', [...(name?.trim() || '?')][0].toUpperCase());
  letter.className = 'avatar letter';
  if (!url) return letter;
  const img = el('img', '');
  img.className = 'avatar';
  img.alt = '';
  img.draggable = false;
  img.referrerPolicy = 'no-referrer'; // Google often refuses photos requested with a referrer
  img.onerror = () => img.replaceWith(letter);
  img.src = url;
  return img;
}
function menuFor(d, m) {
  const menu = el('details', ''), items = el('div', ''), dots = el('summary', '⋯');
  menu.className = 'menu';
  menu.dataset.id = d.id;
  dots.title = 'Message options';
  const item = (label, run) => items.append(el('button', label, () => { menu.open = false; run(); }));
  if (m.uid === me.uid && m.text) item('Edit', () => editMessage(d, m));
  item('Delete', () => deleteDoc(d.ref).catch(fail));
  if (isAdmin() && m.uid !== me.uid) {
    if (active(bans.get(m.uid))) item('Unban', () => unban(m.uid));
    else item('Ban', () => restrict(m.uid, m.name, null));
    item('Timeout…', () => moderate(m.uid, m.name));
    item('See Email', () => seeEmail(m.uid, m.name));
  }
  menu.append(dots, items);
  menu.ontoggle = () => { if (menu.open) items.scrollIntoView({ block: 'nearest' }); };
  return menu;
}
function row(d) {
  const m = d.data({ serverTimestamps: 'estimate' });
  const r = el('div', ''), when = m.time.toDate().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  if (m.join) {
    r.className = 'join';
    r.append(`→ ${nameOf(m.uid, m.name)} logged in `, el('small', when));
    if (isAdmin()) r.append(menuFor(d, m));
    return r;
  }
  r.oncontextmenu = e => openContext(e, d, m);
  const header = el('div', '');
  header.className = 'message-header';
  const face = avatarFor(nameOf(m.uid, m.name), picOf(m.uid, m.photoURL)), author = el('strong', nameOf(m.uid, m.name));
  face.onclick = author.onclick = e => showProfile(e, m.uid, m.name, m.photoURL);
  face.classList.add('clickable');
  author.className = 'clickable';
  header.append(face, author);
  if (m.uid === me.uid || isAdmin()) header.append(menuFor(d, m));
  header.append(el('small', when + (m.edited ? ' (edited)' : '') + (m.pinned ? ' 📌 pinned' : '')));
  r.append(header);
  if (m.text) r.append(...withEmojis(m.text));
  if (m.img?.startsWith('data:image/jpeg;base64,')) {
    const img = el('img', '');
    img.src = m.img;
    img.onload = () => { if (stick) $('log').scrollTop = $('log').scrollHeight; };
    r.append(img);
  }
  r.append(heartButton(d, m));
  return r;
}
function render() {
  const top = $('log').scrollTop;
  const open = $('log').querySelector('.menu[open]')?.dataset.id;
  $('log').replaceChildren(...msgs.map(row));
  // keep the menu open when the list is redrawn
  $('log').querySelector(`.menu[data-id="${open}"]`)?.setAttribute('open', '');
  $('log').scrollTop = stick ? $('log').scrollHeight : top;
}
function member(uid, name, photo, note) {
  const n = el('div', ''), label = el('span', note ? `${name} (${note})` : name);
  n.className = 'member';
  n.title = note || name;
  const face = el('span', '');
  face.className = 'pfp' + (active(bans.get(uid)) ? '' : dot(person(uid)));
  face.append(avatarFor(name, picOf(uid, photo)));
  n.append(face, label);
  n.classList.add('clickable');
  n.tabIndex = 0;
  n.onclick = e => showProfile(e, uid, name, photo);
  n.onkeydown = e => { if (e.key === 'Enter') n.click(); };
  if (isAdmin() && uid !== me.uid) n.oncontextmenu = e => {
    e.preventDefault();
    $('profile').hidden = true;
    moderate(uid, name);
  };
  return n;
}
function renderPeople() {
  const restricted = [...bans].filter(([, b]) => active(b));
  const listed = people.filter(u => !active(bans.get(u.uid))).sort((a, b) => (a.nick || a.name || '').localeCompare(b.nick || b.name || ''));
  const rowFor = u => member(u.uid, u.nick || u.name, u.photoURL);
  $('people').replaceChildren(el('p', 'Online'), ...listed.filter(isOnline).map(rowFor));
  const offline = listed.filter(u => !isOnline(u));
  if (offline.length) $('people').append(el('p', 'Offline'), ...offline.map(u => {
    const n = rowFor(u);
    n.classList.add('off');
    return n;
  }));
  if (restricted.length) $('people').append(el('p', 'Banned / timed out'),
    ...restricted.map(([uid, b]) => member(uid, b.name, people.find(u => u.uid === uid)?.photoURL, banText(b))));
}
const emojiImg = name => {
  const img = el('img', '');
  img.className = 'emoji';
  img.src = custom.get(name);
  img.alt = img.title = `:${name}:`;
  return img;
};
// odd parts of the split are the names between colons
const withEmojis = text => text.split(/:([a-z0-9_]{2,32}):/).map((part, i) =>
  i % 2 ? (custom.has(part) ? emojiImg(part) : `:${part}:`) : part);

// every non-admin message is saved together with a counter that the rules check (max 20 per 10 s)
async function write(uid, admin, data) {
  const ref = doc(messages);
  if (admin) return setDoc(ref, data);
  const go = reset => {
    const b = writeBatch(db);
    b.set(ref, data);
    b.set(doc(db, 'rate', uid), { msg: ref.id, count: reset ? 1 : increment(1), ...(reset && { start: serverTimestamp() }) }, { merge: true });
    return b.commit();
  };
  const reset = !rate?.start || Date.now() - rate.start.toMillis() > 10500;
  // if this PC's clock is off, the other kind of write is the right one
  try { await go(reset); } catch (e) {
    if (e.code !== 'permission-denied') throw e;
    await go(!reset);
  }
}
function spamming() {
  if (isAdmin()) return false;
  const now = Date.now();
  sent = sent.filter(t => now - t < 10000);
  if (now >= pausedUntil && sent.length >= 20) {
    pausedUntil = now + 60000;
    sent = [];
    setDoc(doc(db, 'rate', me.uid), { pausedAt: serverTimestamp() }, { merge: true }).catch(console.error);
  }
  if (now < pausedUntil) {
    alert(`Slow down! You can send again in ${Math.ceil((pausedUntil - now) / 1000)} s`);
    return true;
  }
  sent.push(now);
  return false;
}
function post(extra) {
  if (blocked(extra.text || '', extra.img) || spamming()) return false;
  const uid = me.uid, admin = isAdmin();
  const data = { uid, name: me.displayName, photoURL: myPhoto(), text: '', time: serverTimestamp(), ...extra };
  queue = queue.then(() => write(uid, admin, data)).catch(fail);
  return true;
}

function applySettings() {
  const admin = isAdmin(), onBreak = !admin && !!settings.break;
  $('loading').hidden = true;
  $('app').hidden = onBreak;
  $('break').hidden = !onBreak;
  const paused = !admin && !!settings.noMessages;
  $('text').disabled = $('plus').disabled = paused;
  $('text').placeholder = paused ? 'Messages are paused' : 'Send a message';
  $('pickImage').disabled = !admin && !!settings.noImages;
  if (paused) $('picker').hidden = true;
  $('setBreak').textContent = settings.break ? 'Stop technical break' : 'Start technical break';
  $('setMessages').textContent = settings.noMessages ? 'Unpause messages' : 'Pause messages';
  $('setImages').textContent = settings.noImages ? 'Unpause images' : 'Pause images';
}
const toggle = key => setDoc(doc(db, 'settings', 'app'), { [key]: !settings[key] }, { merge: true }).catch(fail);
function insert(s) {
  const t = $('text');
  if (t.value.length + s.length <= 1000) t.setRangeText(s, t.selectionStart, t.selectionEnd, 'end');
  $('picker').hidden = true;
  t.focus();
}
function showGrid(buttons) {
  $('grid').replaceChildren(...buttons);
  if (!buttons.length) $('grid').textContent = 'No custom emojis yet';
  $('grid').hidden = false;
}
const pressed = id => ['pickEmoji', 'pickCustom'].forEach(b => $(b).setAttribute('aria-pressed', b === id));
function renderEmojis() {
  $('emojiList').replaceChildren(...[...custom.keys()].map(name => {
    const row = el('div', '');
    row.append(emojiImg(name), `:${name}:`, el('button', 'Remove', () => deleteDoc(doc(db, 'emojis', name)).catch(fail)));
    return row;
  }));
}
async function addEmoji() {
  const name = $('emojiName').value.trim().toLowerCase(), file = $('emojiFile').files[0];
  if (!/^[a-z0-9_]{2,32}$/.test(name) || !file) return alert('Pick a picture and a name (2-32 letters, numbers or _)');
  try {
    const pic = await createImageBitmap(file), scale = 64 / Math.max(pic.width, pic.height);
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const w = pic.width * scale, h = pic.height * scale;
    c.getContext('2d').drawImage(pic, (64 - w) / 2, (64 - h) / 2, w, h);
    await setDoc(doc(db, 'emojis', name), { data: c.toDataURL('image/png') });
    $('emojiName').value = $('emojiFile').value = '';
  } catch (e) { fail(e); }
}

const bytes = d => new Blob([d.id, JSON.stringify(d.data())]).size + 32;
const size = n => n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
async function showStats() {
  $('stats').textContent = 'Loading…';
  try {
    const [all, users, ...rest] = await Promise.all(
      [messages, ...['users', 'emails', 'emojis', 'bans'].map(n => collection(db, n))].map(c => getDocs(c)));
    const used = [all, users, ...rest].flatMap(s => s.docs).reduce((sum, d) => sum + bytes(d), 0);
    const chat = all.docs.map(d => d.data({ serverTimestamps: 'estimate' })).filter(m => !m.join);
    const since = ms => chat.filter(m => m.time.toMillis() >= ms).length;
    $('stats').replaceChildren(...[
      `Database storage (estimate): ${size(used)} / 1024 MB`,
      `Registered users: ${users.size}`,
      `Total messages: ${chat.length}`,
      `Total images: ${chat.filter(m => m.img).length}`,
      `Sent today: ${since(new Date().setHours(0, 0, 0, 0))}`,
      `Sent this week: ${since(Date.now() - 7 * DAY)}`,
      `Sent this month: ${since(Date.now() - MONTH)}`
    ].map(line => el('p', line)));
  } catch (e) { $('stats').textContent = e.message; }
}
async function exportChat() {
  try {
    const all = await getDocs(query(messages, orderBy('time')));
    const page = document.implementation.createHTMLDocument('itzmrolas chat export');
    const charset = page.createElement('meta');
    charset.setAttribute('charset', 'utf-8');
    page.head.prepend(charset);
    for (const d of all.docs) {
      const m = d.data({ serverTimestamps: 'estimate' });
      const p = page.createElement('p');
      p.style.whiteSpace = 'pre-wrap';
      p.append(`[${m.time.toDate().toLocaleString()}] ${m.name}: ${m.join ? 'logged in' : m.text}`);
      if (m.img?.startsWith('data:image/jpeg;base64,')) {
        const img = page.createElement('img');
        img.setAttribute('src', m.img);
        img.style.cssText = 'display:block;max-width:100%';
        p.append(img);
      }
      page.body.append(p);
    }
    const a = el('a', '');
    a.href = URL.createObjectURL(new Blob(['<!doctype html>' + page.documentElement.outerHTML], { type: 'text/html' }));
    a.download = `chat-export-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch (e) { fail(e); }
}
async function cleanup() {
  const old = await getDocs(query(messages, where('time', '<', new Date(Date.now() - MONTH - 60000)), limit(200)));
  await Promise.all(old.docs.filter(d => !d.data().pinned).map(d => deleteDoc(d.ref)));
  const gone = await getDocs(query(collection(db, 'users'), where('seen', '<', new Date(Date.now() - YEAR - 60000)), limit(100)));
  const badges = await getDocs(collection(db, 'badges'));
  const verified = new Set(badges.docs.filter(d => d.data().verified).map(d => d.id));
  // the admin and verified people are never removed
  for (const u of gone.docs.filter(d => !d.data().admin && !verified.has(d.id))) {
    const b = writeBatch(db);
    b.delete(u.ref);
    b.delete(doc(db, 'emails', u.id));
    b.delete(doc(db, 'badges', u.id));
    await b.commit();
  }
}

$('login').onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).then(async ({ user }) => (await getDoc(doc(db, 'users', user.uid))).data()?.mode === 'offline' || write(user.uid, user.email === ADMIN, {
  uid: user.uid,
  name: user.displayName,
  text: '',
  join: true,
  time: serverTimestamp()
}).catch(console.error), e => $('err').textContent = e.message); // banned or muted users are not announced
$('plus').onclick = () => { $('picker').hidden = !$('picker').hidden; $('grid').hidden = true; pressed(); };
$('pickImage').onclick = () => { $('picker').hidden = true; $('file').click(); };
$('pickEmoji').onclick = () => { pressed('pickEmoji'); showGrid(EMOJIS.map(e => el('button', e, () => insert(e)))); };
$('pickCustom').onclick = () => { pressed('pickCustom'); showGrid([...custom.keys()].map(name => {
  const b = el('button', '', () => insert(`:${name}:`));
  b.append(emojiImg(name));
  return b;
})); };
$('settings').onclick = () => { $('config').showModal(); showStats(); };
$('setClose').onclick = () => $('config').close();
$('setBreak').onclick = () => toggle('break');
$('setMessages').onclick = () => toggle('noMessages');
$('setImages').onclick = () => toggle('noImages');
$('export').onclick = exportChat;
$('emojiAdd').onclick = addEmoji;
$('breakLogout').onclick = () => signOut(auth);
// pressing anywhere outside a menu closes it, with either mouse button
addEventListener('pointerdown', e => {
  for (const id of ['context', 'profile']) if (!$(id).contains(e.target)) $(id).hidden = true;
  if (!$('picker').contains(e.target) && !$('plus').contains(e.target)) $('picker').hidden = true;
  document.querySelectorAll('.menu[open]').forEach(m => { if (!m.contains(e.target)) m.open = false; });
});
// pop-up windows close when the dark area around them is clicked
for (const d of document.querySelectorAll('dialog')) d.onclick = e => {
  const r = d.getBoundingClientRect();
  if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
};
addEventListener('keydown', e => { if (e.key === 'Escape') $('context').hidden = $('profile').hidden = $('picker').hidden = true; });
addEventListener('resize', () => $('context').hidden = $('profile').hidden = true);
$('editBtn').onclick = editProfile;
addEventListener('click', () => { if (me) askNotify(); });
$('editSave').onclick = saveProfile;
$('editClose').onclick = () => $('edit').close();
$('editReset').onclick = () => { draft = ''; $('editPreview').replaceChildren(avatarFor(me.displayName, myPhoto())); };
$('editPic').onchange = async () => {
  const file = $('editPic').files[0];
  if (!file) return;
  try {
    draft = await shrink(file);
    $('editPreview').replaceChildren(avatarFor('', draft));
  } catch { alert('Could not read that picture'); }
};
$('help').onclick = () => alert(HELP);
$('logout').onclick = () => signOut(auth);
$('modClose').onclick = () => $('mod').close();
onAuthStateChanged(auth, user => {
  me = user;
  $('auth').hidden = !!user;
  $('loading').hidden = !user; // signed in: keep spinning until the settings are loaded
  $('app').hidden = true; // shown once the settings are loaded
  $('break').hidden = $('picker').hidden = true;
  $('config').close();
  $('context').hidden = $('profile').hidden = true;
  recent = []; pinned = [];
  settings = {}; custom = new Map(); rate = null; sent = []; pausedUntil = 0;
  stop.forEach(f => f()); stop = [];
  timers.forEach(clearInterval); timers = [];
  myBan = null; bans = new Map(); people = []; msgs = []; stick = true; lastId = null;
  $('mod').close();
  $('edit').close();
  given = new Map();
  $('log').replaceChildren();
  $('people').replaceChildren();
  if (!user) return;
  $('title').textContent = 'itzmrolas chat';
  $('settings').hidden = !isAdmin();
  stop.push(
    onSnapshot(doc(db, 'settings', 'app'), s => { settings = s.data() || {}; applySettings(); }, e => { applySettings(); fail(e); }),
    onSnapshot(collection(db, 'emojis'), s => {
      custom = new Map(s.docs.filter(d => d.data().data?.startsWith('data:image/png;base64,')).map(d => [d.id, d.data().data]));
      renderEmojis();
      if (msgs.length) render();
    }, fail),
    onSnapshot(doc(db, 'rate', user.uid), s => {
      rate = s.data({ serverTimestamps: 'estimate' });
      if (rate?.pausedAt) pausedUntil = Math.max(pausedUntil, Math.min(rate.pausedAt.toMillis(), Date.now()) + 60000);
    }, fail));
  const isBanned = () => myBan?.until === null;
  const ping = async () => {
    if (isBanned()) return;
    const ref = doc(db, 'users', user.uid);
    const old = (await getDoc(ref)).data();
    await setDoc(ref, { name: user.displayName, photoURL: myPhoto(), seen: serverTimestamp(), admin: user.email === ADMIN, ...(!old?.since && { since: serverTimestamp() }) }, { merge: true });
  };
  const beat = () => ping().catch(console.error);
  const tidy = () => cleanup().catch(console.error);
  // permission-denied here means we were just banned, which the ban listener handles
  const denied = e => { if (e.code !== 'permission-denied') fail(e); };
  let offMessages, offUsers, offPinned, offBadges;
  const disconnect = () => { offMessages?.(); offUsers?.(); offPinned?.(); offBadges?.(); offMessages = offUsers = offPinned = offBadges = null; };
  // pinned messages stay visible even when they are older than a month
  const merge = () => {
    const all = new Map([...pinned, ...recent].map(d => [d.id, d]));
    const time = d => d.data({ serverTimestamps: 'estimate' }).time.toMillis();
    msgs = [...all.values()].sort((a, b) => time(a) - time(b));
    render();
  };
  const listen = () => {
    offMessages?.();
    let first = true;
    offMessages = onSnapshot(query(messages, where('time', '>', new Date(Date.now() - MONTH)), orderBy('time'), limitToLast(100)), snap => {
      const log = $('log'), last = snap.docs.at(-1);
      stick = !msgs.length || log.scrollHeight - log.scrollTop - log.clientHeight < 80 ||
        (last?.id !== lastId && last?.data().uid === me.uid);
      lastId = last?.id;
      if (!first) for (const c of snap.docChanges()) {
        const m = c.doc.data();
        if (c.type === 'added' && !m.join && m.uid !== me.uid && m.time && c.newIndex === snap.size - 1) notify(m);
      }
      first = false;
      recent = snap.docs;
      merge();
    }, denied);
  };
  const connect = () => {
    listen(); beat(); tidy();
    offBadges = onSnapshot(collection(db, 'badges'), s => { given = new Map(s.docs.map(d => [d.id, d.data()])); }, denied);
    offPinned = onSnapshot(query(messages, where('pinned', '==', true)), s => { pinned = s.docs; merge(); }, denied);
    setDoc(doc(db, 'emails', user.uid), { email: user.email }).catch(console.error);
    offUsers = onSnapshot(collection(db, 'users'), s => {
      people = s.docs.map(d => ({ uid: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
      renderPeople();
      render();
    }, denied);
  };
  stop.push(disconnect, onSnapshot(doc(db, 'bans', user.uid), s => {
    myBan = s.exists() ? s.data() : null;
    $('send').hidden = isBanned();
    if (isBanned()) {
      disconnect();
      msgs = []; recent = []; pinned = [];
      $('context').hidden = $('profile').hidden = true;
      $('log').replaceChildren(el('div', 'You are banned from this chat.'));
      $('people').replaceChildren();
    } else if (!offMessages) connect();
  }, fail));
  if (isAdmin()) stop.push(onSnapshot(collection(db, 'bans'), s => {
    bans = new Map(s.docs.map(d => [d.id, d.data()]));
    render(); renderPeople();
  }, fail));
  timers = [
    setInterval(() => { beat(); if (!isBanned()) renderPeople(); }, 60000),
    setInterval(() => { if (!isBanned()) { tidy(); listen(); } }, 3600000)
  ];
});
$('send').onsubmit = e => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text) return;
  if (post({ text })) $('text').value = '';
};
$('file').onchange = async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  try {
    const pic = await createImageBitmap(file), scale = Math.min(1, 900 / Math.max(pic.width, pic.height));
    const c = document.createElement('canvas');
    c.width = pic.width * scale; c.height = pic.height * scale;
    c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height);
    const img = c.toDataURL('image/jpeg', 0.7);
    if (img.length > 700000) return alert('That picture is too big');
    post({ img });
  } catch { alert('Could not read that picture'); }
};
