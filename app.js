import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import { getFirestore, collection, doc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limitToLast, where, getDocs, limit, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js';

const ADMIN = 'aleksanderswigost@gmail.com';

const app = initializeApp(window.firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const fail = e => alert(e.message);
const messages = collection(db, 'channels', 'general', 'messages');
const WEEK = 7 * 24 * 60 * 60 * 1000;
let me, words = [], stop = [], timers = [];

const isAdmin = () => me.email === ADMIN;
const el = (tag, text, click) => {
  const n = document.createElement(tag);
  n.textContent = text;
  if (click) { n.type = 'button'; n.onclick = click; }
  return n;
};
const blocked = text => {
  const hit = words.some(w => text.toLowerCase().includes(w));
  if (hit) alert('Your message has a banned word');
  return hit;
};
function row(d) {
  const m = d.data({ serverTimestamps: 'estimate' });
  const r = el('div', ''), when = m.time.toDate().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  r.append(m.name, el('small', when + (m.edited ? ' (edited)' : '')));
  if (m.uid === me.uid || isAdmin()) {
    const tools = el('span', '');
    if (m.uid === me.uid && m.text) tools.append(el('button', 'edit', () => {
      const text = prompt('Edit message', m.text)?.trim();
      if (text && !blocked(text)) updateDoc(d.ref, { text: text.slice(0, 1000), edited: true }).catch(fail);
    }));
    tools.append(el('button', 'delete', () => { if (confirm('Delete this message?')) deleteDoc(d.ref).catch(fail); }));
    r.append(tools);
  }
  if (m.text) r.append('\n' + m.text);
  if (m.img?.startsWith('data:image/jpeg;base64,')) {
    const img = el('img', '');
    img.src = m.img;
    img.onload = () => $('log').scrollTop = $('log').scrollHeight;
    r.append(img);
  }
  return r;
}
const post = extra => addDoc(messages, { uid: me.uid, name: me.displayName, text: '', time: serverTimestamp(), ...extra }).catch(fail);
async function cleanup() {
  const old = await getDocs(query(messages, where('time', '<', new Date(Date.now() - WEEK - 60000)), limit(200)));
  await Promise.all(old.docs.map(d => deleteDoc(d.ref)));
}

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
  $('title').textContent = 'itzmrolas chat';
  $('text').placeholder = 'Message';
  $('ban').hidden = !isAdmin();
  const ping = () => setDoc(doc(db, 'users', user.uid), { name: user.displayName, seen: serverTimestamp() }).catch(() => {});
  const tidy = () => cleanup().catch(console.error);
  const listen = () => {
    stop[0]?.();
    stop[0] = onSnapshot(query(messages, where('time', '>', new Date(Date.now() - WEEK)), orderBy('time'), limitToLast(100)), snap => {
      $('log').replaceChildren(...snap.docs.map(row));
      $('log').scrollTop = $('log').scrollHeight;
    }, fail);
  };
  listen(); ping(); tidy();
  timers = [setInterval(ping, 60000), setInterval(() => { tidy(); listen(); }, 3600000)];
  stop.push(onSnapshot(doc(db, 'settings', 'banned'), s => words = s.data()?.words ?? [], fail));
  stop.push(onSnapshot(collection(db, 'users'), s => {
    $('people').textContent = s.docs.map(d => d.data({ serverTimestamps: 'estimate' }))
      .filter(u => Date.now() - u.seen.toMillis() < 150000).map(u => u.name).join('\n');
  }, fail));
});
$('ban').onclick = () => {
  const input = prompt('Banned words, separated by commas', words.join(', '));
  if (input === null) return;
  const list = input.toLowerCase().split(',').map(w => w.replace(/[^\p{L}\p{N} ]/gu, '').trim()).filter(Boolean);
  setDoc(doc(db, 'settings', 'banned'), { words: list }).catch(fail);
};
$('send').onsubmit = e => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text || blocked(text)) return;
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
