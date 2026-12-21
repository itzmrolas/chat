import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import { getFirestore, collection, doc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limitToLast, where, getDocs, limit, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js';

const ADMIN = 'aleksanderswigost@gmail.com';

const app = initializeApp(window.firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const fail = e => alert(e.code === 'permission-denied' ? 'Not allowed: banned word, or the Firebase rules are out of date' : e.message);
const messages = collection(db, 'channels', 'general', 'messages');
const WEEK = 7 * 24 * 60 * 60 * 1000;
let me, stop = [], timers = [];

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
function person(name, url, online) {
  const box = el('span', '');
  box.className = online ? 'pfp online' : 'pfp';
  box.append(avatarFor(name, url));
  return box;
}
// browsers only allow sound after a click or key press
let audio;
['pointerdown', 'keydown'].forEach(type => addEventListener(type, () => { audio ||= new AudioContext(); audio.resume(); }));
function ding() {
  if (audio?.state !== 'running') return;
  [660, 990].forEach((pitch, i) => {
    const osc = audio.createOscillator(), vol = audio.createGain(), t = audio.currentTime + i * 0.09;
    osc.frequency.value = pitch;
    vol.gain.setValueAtTime(0.0001, t);
    vol.gain.exponentialRampToValueAtTime(0.15, t + 0.01);
    vol.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(vol).connect(audio.destination);
    osc.start(t); osc.stop(t + 0.25);
  });
}
function menuFor(d, m) {
  const menu = el('details', ''), items = el('div', ''), dots = el('summary', '⋯');
  menu.className = 'menu';
  menu.dataset.id = d.id;
  dots.title = 'Message options';
  const item = (label, run) => items.append(el('button', label, () => { menu.open = false; run(); }));
  if (m.uid === me.uid && m.text) item('Edit', () => {
    const text = prompt('Edit message', m.text)?.trim();
    if (text) updateDoc(d.ref, { text: text.slice(0, 1000), edited: true }).catch(fail);
  });
  item('Delete', () => { if (confirm('Delete this message?')) deleteDoc(d.ref).catch(fail); });
  menu.append(dots, items);
  menu.ontoggle = () => { if (menu.open) items.scrollIntoView({ block: 'nearest' }); };
  return menu;
}
function row(d) {
  const m = d.data({ serverTimestamps: 'estimate' });
  const r = el('div', ''), when = m.time.toDate().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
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
    img.onload = () => $('log').scrollTop = $('log').scrollHeight;
    r.append(img);
  }
  return r;
}
const post = extra => addDoc(messages, {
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
$('login').onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(e => $('err').textContent = e.message);
$('logout').onclick = () => signOut(auth);
onAuthStateChanged(auth, user => {
  me = user;
  $('auth').hidden = !!user;
  $('app').hidden = !user;
  stop.forEach(f => f()); stop = [];
  timers.forEach(clearInterval); timers = [];
  $('log').replaceChildren();
  if (!user) return;
  $('title').textContent = 'general';
  $('me').replaceChildren(person(user.displayName, myPhoto(), true), el('span', user.displayName));
  $('text').placeholder = 'Message #general';
  const ping = () => setDoc(doc(db, 'users', user.uid), { name: user.displayName, photoURL: myPhoto(), seen: serverTimestamp() }).catch(() => {});
  const tidy = () => cleanup().catch(console.error);
  const listen = () => {
    stop[0]?.();
    let last; // time of the newest message already shown
    stop[0] = onSnapshot(query(messages, where('time', '>', new Date(Date.now() - WEEK)), orderBy('time'), limitToLast(100)), snap => {
      const time = d => d.data({ serverTimestamps: 'estimate' }).time.toMillis();
      if (last !== undefined && snap.docChanges().some(c => c.type === 'added' && c.doc.data().uid !== me.uid && time(c.doc) > last)) ding();
      last = Math.max(last || 0, ...snap.docs.map(time));
      const open = $('log').querySelector('.menu[open]')?.dataset.id;
      $('log').replaceChildren(...snap.docs.map(row));
      $('log').scrollTop = $('log').scrollHeight;
      // keep the menu open when new messages arrive
      $('log').querySelector(`.menu[data-id="${open}"]`)?.setAttribute('open', '');
    }, fail);
  };
  listen(); ping(); tidy();
  timers = [setInterval(ping, 60000), setInterval(() => { tidy(); listen(); }, 3600000)];
  stop.push(onSnapshot(collection(db, 'users'), snap => {
    const all = snap.docs.map(d => d.data({ serverTimestamps: 'estimate' }));
    const isOnline = u => Date.now() - u.seen.toMillis() < 150000;
    const group = (label, list, on) => list.length ? [el('p', `${label}: ${list.length}`), ...list.map(u => {
      const member = el('div', '');
      member.className = on ? 'member' : 'member off';
      member.title = u.name;
      member.append(person(u.name, u.photoURL, on), el('span', u.name));
      return member;
    })] : [];
    $('people').replaceChildren(...group('Online', all.filter(isOnline), true), ...group('Offline', all.filter(u => !isOnline(u)), false));
  }, fail));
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
