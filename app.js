import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import { getFirestore, collection, doc, setDoc, addDoc, updateDoc, deleteDoc, getDoc, arrayUnion, arrayRemove, onSnapshot, query, orderBy, limitToLast, where, getDocs, limit, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js';

const ADMIN = 'aleksanderswigost@gmail.com';

const app = initializeApp(window.firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const fail = e => alert(e.code === 'permission-denied' ? 'Not allowed: the Firebase rules may be out of date' : e.message);
const badWord = text => /nigger|nigga/i.test(text); // keep in step with clean() in firestore.rules
const messages = collection(db, 'channels', 'general', 'messages');
const WEEK = 7 * 24 * 60 * 60 * 1000;
let me, stop = [], timers = [];
let myBan, bans = new Map(), people = [], msgs = [];
let stick = true, lastId; // stick: keep the chat scrolled to the newest message

// a ban has until: null, a timeout has an end time
const active = b => !!b && (b.until === null || b.until.toMillis() > Date.now());
const banText = b => b.until === null ? 'Banned' : 'Timed out until ' + b.until.toDate().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
const restrict = (uid, name, until) => setDoc(doc(db, 'bans', uid), { name, until }).catch(fail);
const unban = uid => deleteDoc(doc(db, 'bans', uid)).catch(fail);
const blocked = text => {
  if (active(myBan)) alert(banText(myBan));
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
function heartButton(d, m) {
  const hearts = m.hearts || [], mine = hearts.includes(me.uid);
  const b = el('button', (mine ? '♥' : '♡') + (hearts.length ? ' ' + hearts.length : ''), () => {
    if (active(myBan)) return alert(banText(myBan));
    updateDoc(d.ref, { hearts: mine ? arrayRemove(me.uid) : arrayUnion(me.uid) }).catch(fail);
  });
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
  if (m.uid === me.uid && m.text) item('Edit', () => {
    const text = prompt('Edit message', m.text)?.trim();
    if (text && !blocked(text)) updateDoc(d.ref, { text: text.slice(0, 1000), edited: true }).catch(fail);
  });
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
    r.append(`→ ${m.name} logged in `, el('small', when));
    if (isAdmin()) r.append(menuFor(d, m));
    return r;
  }
  const header = el('div', '');
  header.className = 'message-header';
  header.append(avatarFor(m.name, m.uid === me.uid ? myPhoto() : m.photoURL), el('strong', m.name));
  if (m.uid === me.uid || isAdmin()) header.append(menuFor(d, m));
  header.append(el('small', when + (m.edited ? ' (edited)' : '')));
  r.append(header);
  if (m.text) r.append(m.text);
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
  n.append(avatarFor(name, photo), label);
  if (isAdmin() && uid !== me.uid) {
    n.classList.add('clickable');
    n.tabIndex = 0;
    n.onclick = () => moderate(uid, name);
    n.onkeydown = e => { if (e.key === 'Enter') n.click(); };
  }
  return n;
}
function renderPeople() {
  const restricted = [...bans].filter(([, b]) => active(b));
  const listed = people.filter(u => !active(bans.get(u.uid))).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const isOnline = u => Date.now() - u.seen.toMillis() < 150000;
  const rowFor = u => member(u.uid, u.name, u.photoURL);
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
const post = extra => !blocked(extra.text || '') && addDoc(messages, {
  uid: me.uid,
  name: me.displayName,
  photoURL: myPhoto(),
  text: '',
  time: serverTimestamp(),
  ...extra
}).catch(fail);
async function cleanup() {
  const old = await getDocs(query(messages, where('time', '<', new Date(Date.now() - WEEK - 60000)), limit(200)));
  await Promise.all(old.docs.map(d => deleteDoc(d.ref)));
}

// clicking anywhere else closes the menu
addEventListener('click', e => document.querySelectorAll('.menu[open]').forEach(m => { if (!m.contains(e.target)) m.open = false; }));
$('login').onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).then(({ user }) => addDoc(messages, {
  uid: user.uid,
  name: user.displayName,
  text: '',
  join: true,
  time: serverTimestamp()
}).catch(console.error), e => $('err').textContent = e.message); // banned or muted users are not announced
$('help').onclick = () => alert(HELP);
$('logout').onclick = () => signOut(auth);
$('modClose').onclick = () => $('mod').close();
onAuthStateChanged(auth, user => {
  me = user;
  $('auth').hidden = !!user;
  $('app').hidden = !user;
  stop.forEach(f => f()); stop = [];
  timers.forEach(clearInterval); timers = [];
  myBan = null; bans = new Map(); people = []; msgs = []; stick = true; lastId = null;
  $('mod').close();
  $('log').replaceChildren();
  $('people').replaceChildren();
  if (!user) return;
  $('title').textContent = 'itzmrolas chat';
  $('text').placeholder = 'Message';
  const isBanned = () => myBan?.until === null;
  const ping = () => { if (!isBanned()) setDoc(doc(db, 'users', user.uid), { name: user.displayName, photoURL: myPhoto(), seen: serverTimestamp() }).catch(() => {}); };
  const tidy = () => cleanup().catch(console.error);
  // permission-denied here means we were just banned, which the ban listener handles
  const denied = e => { if (e.code !== 'permission-denied') fail(e); };
  let offMessages, offUsers;
  const disconnect = () => { offMessages?.(); offUsers?.(); offMessages = offUsers = null; };
  const listen = () => {
    offMessages?.();
    offMessages = onSnapshot(query(messages, where('time', '>', new Date(Date.now() - WEEK)), orderBy('time'), limitToLast(100)), snap => {
      const log = $('log'), last = snap.docs.at(-1);
      stick = !msgs.length || log.scrollHeight - log.scrollTop - log.clientHeight < 80 ||
        (last?.id !== lastId && last?.data().uid === me.uid);
      lastId = last?.id;
      msgs = snap.docs;
      render();
    }, denied);
  };
  const connect = () => {
    listen(); ping(); tidy();
    setDoc(doc(db, 'emails', user.uid), { email: user.email }).catch(console.error);
    offUsers = onSnapshot(collection(db, 'users'), s => {
      people = s.docs.map(d => ({ uid: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
      renderPeople();
    }, denied);
  };
  stop.push(disconnect, onSnapshot(doc(db, 'bans', user.uid), s => {
    myBan = s.exists() ? s.data() : null;
    $('send').hidden = isBanned();
    if (isBanned()) {
      disconnect();
      msgs = [];
      $('log').replaceChildren(el('div', 'You are banned from this chat.'));
      $('people').replaceChildren();
    } else if (!offMessages) connect();
  }, fail));
  if (isAdmin()) stop.push(onSnapshot(collection(db, 'bans'), s => {
    bans = new Map(s.docs.map(d => [d.id, d.data()]));
    render(); renderPeople();
  }, fail));
  timers = [
    setInterval(() => { ping(); if (!isBanned()) renderPeople(); }, 60000),
    setInterval(() => { if (!isBanned()) { tidy(); listen(); } }, 3600000)
  ];
});
$('send').onsubmit = e => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text) return;
  post({ text });
  $('text').value = '';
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
