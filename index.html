<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>itzmrolas - Chatroom</title>
<link rel="icon" type="image/png" href="favicon.png">
<style>
:root{color-scheme:dark;--rail:#121318;--side:#1a1c23;--chat:#23252e;--field:#2f323d;--text:#dfe1e8;--muted:#969baa;--accent:#6c6cf5;--green:#23a55a}
*{box-sizing:border-box;margin:0}
body{height:100dvh;background:var(--chat);color:var(--text);font:15px/1.45 "Segoe UI",system-ui,sans-serif}
input,button{font:inherit;color:var(--text);border:0;border-radius:8px;padding:9px 14px;background:var(--field)}
button{cursor:pointer;background:var(--accent);color:#fff;transition:filter .15s}
button:hover{filter:brightness(1.15)}
[hidden]{display:none!important}
#auth{height:100%;display:grid;place-items:center;padding:16px;background:radial-gradient(circle at 30% 20%,#4a3fb0,#121318 65%)}
.card{width:100%;max-width:380px;padding:40px 28px;text-align:center;background:var(--chat);border-radius:16px;box-shadow:0 24px 60px #0009}
.card p{color:var(--muted);margin-top:8px}
#login{width:100%;margin-top:28px;padding:12px}
#app{display:grid;grid-template-columns:72px 230px minmax(0,1fr) 230px;grid-template-rows:100%;height:100%}
nav{background:var(--rail);padding-top:12px}
.server{width:48px;height:48px;margin:auto;display:grid;place-items:center;border-radius:16px;background:linear-gradient(135deg,var(--accent),#b15cf0);font-size:22px;font-weight:700}
.channels,aside{background:var(--side);min-height:0}
.channels{display:flex;flex-direction:column}
header{height:52px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 16px;font-weight:700;box-shadow:0 1px 3px #0006}
.channels p,aside p{padding:18px 16px 6px;font-size:13px;font-weight:600;color:var(--muted)}
.channel{margin:0 8px;padding:7px 10px;border-radius:6px;background:var(--field);font-weight:600}
#me{margin-top:auto;display:flex;align-items:center;gap:10px;padding:10px;background:var(--rail)}
aside{overflow:auto}
.member{display:flex;align-items:center;gap:12px;margin:0 8px;padding:6px 8px;border-radius:6px}
.member:hover{background:var(--field)}
.member span:last-child,#me>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.off{opacity:.4}
.avatar{width:32px;height:32px;flex:none;border-radius:50%;object-fit:cover;user-select:none;-webkit-user-select:none}
.letter{display:inline-grid;place-items:center;background:#000;color:#fff;font-weight:600}
.pfp{position:relative;display:flex;flex:none}
.pfp.online::after{content:"";position:absolute;right:-4px;bottom:-4px;width:10px;height:10px;border:3px solid var(--side);border-radius:50%;background:var(--green);box-sizing:content-box}
main{display:flex;flex-direction:column;min-width:0;min-height:0}
h2{font-size:16px}
h2::before{content:"# ";color:var(--muted)}
#logout{padding:5px 12px;font-size:13px;background:var(--field)}
#log{flex:1;overflow:auto;padding-bottom:16px;overflow-wrap:anywhere}
#log>div{position:relative;margin-top:12px;padding:2px 16px 2px 72px;min-height:44px;white-space:pre-wrap}
#log>div:hover{background:#0000002b}
.message-header{display:flex;align-items:center;gap:8px}
.message-header strong{font-weight:600}
.message-header .avatar{position:absolute;left:16px;top:3px;width:40px;height:40px}
small{font-size:12px;color:var(--muted)}
#log>div>img{display:block;max-width:min(360px,100%);margin-top:6px;border-radius:8px}
.menu{position:relative}
.menu summary{list-style:none;cursor:pointer;padding:0 7px;border-radius:6px;color:var(--muted);user-select:none}
.menu summary::-webkit-details-marker{display:none}
.menu summary:hover,.menu[open] summary{background:var(--field);color:var(--text)}
.menu div{position:absolute;top:100%;left:0;z-index:1;min-width:120px;padding:6px;background:var(--rail);border-radius:8px;box-shadow:0 8px 24px #0008}
.menu button{display:block;width:100%;text-align:left;background:none}
.menu button:hover{background:var(--accent)}
@media(hover:hover){.menu{opacity:0}#log>div:hover .menu,.menu[open],.menu:focus-within{opacity:1}}
#send{display:flex;align-items:center;gap:6px;margin:0 16px 20px;padding:6px 8px;border-radius:10px;background:var(--field)}
#send label{cursor:pointer;width:28px;height:28px;flex:none;display:grid;place-items:center;border-radius:50%;background:var(--muted);color:var(--field);font-size:20px;font-weight:700}
#text{flex:1;min-width:0;background:none;outline:none}
@media(max-width:1000px){#app{grid-template-columns:200px minmax(0,1fr) 180px}nav{display:none}}
@media(max-width:640px){#app{grid-template-columns:minmax(0,1fr) 60px}.channels,aside p,.member span:last-child{display:none}.member{padding:8px 6px;margin:0}}
</style>
<div id="auth"><div class="card">
  <h1>Welcome to itzmrolas chat</h1>
  <p>Sign in to start chatting.</p>
  <button id="login">Sign in with Google</button>
  <p id="err" role="alert"></p>
</div></div>
<div id="app" hidden>
  <nav><div class="server">i</div></nav>
  <div class="channels"><header>itzmrolas</header><p>Text channels</p><div class="channel"># general</div><div id="me"></div></div>
  <main><header><h2 id="title"></h2><button id="logout">Sign out</button></header><div id="log"></div><form id="send" onsubmit="return false"><label title="Send a picture">+<input id="file" type="file" accept="image/*" hidden></label><input id="text" maxlength="1000" autocomplete="off"><button>Send</button></form></main>
  <aside id="people"></aside>
</div>
<script>
const report = m => alert('Chat error: ' + m);
addEventListener('error', e => { if (e.target.tagName !== 'IMG') report(e.message || 'could not load ' + (e.target.src || 'a file')); }, true);
addEventListener('unhandledrejection', e => report(e.reason?.message || e.reason));
</script>
<script src="config.js"></script>
<script src="app.js" type="module"></script>
