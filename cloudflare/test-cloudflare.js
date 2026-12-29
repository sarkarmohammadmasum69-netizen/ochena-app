'use strict';
/* End-to-end test for the Cloudflare Workers + Durable Objects port.
   Spawns `wrangler dev` locally (no login needed) unless BASE_URL is set,
   then drives real WebSocket clients through the same checks as ../test.js. */
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = 8787;
const BASE = process.env.BASE_URL || `http://127.0.0.1:${PORT}`;
const URL = BASE.replace(/^http/, 'ws') + '/';
let passed = 0, failed = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
  if (ok) passed++; else failed++;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Client {
  constructor(name) {
    this.name = name;
    this.deviceId = 'test-device-' + name + '-' + Math.random().toString(16).slice(2);
    this.inbox = [];
    this.waiters = [];
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(URL);
      this.ws.on('open', resolve);
      this.ws.on('error', reject);
      this.ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        let consumed = false;
        this.waiters = this.waiters.filter((w) => {
          if (!consumed && w(msg)) { consumed = true; return false; }
          return true;
        });
        if (!consumed) this.inbox.push(msg);
      });
    });
  }
  send(obj) { this.ws.send(JSON.stringify(obj)); }
  waitFor(type, timeout = 4000) {
    const found = this.inbox.find((m) => m.type === type);
    if (found) { this.inbox.splice(this.inbox.indexOf(found), 1); return Promise.resolve(found); }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${this.name}: timeout waiting for ${type}`)), timeout);
      this.waiters.push((msg) => {
        if (msg.type === type) { clearTimeout(timer); resolve(msg); return true; }
        return false;
      });
    });
  }
  async identify(friends = [], blocks = [], sessionToken = null) {
    this.send({ type: 'identify', deviceId: this.deviceId, friends, blocks, sessionToken });
    const m = await this.waitFor('identified');
    this.publicId = m.publicId;
    return m;
  }
  join(country = 'BD', pref = 'world', blocks = []) {
    this.send({ type: 'join', country, pref, blocks });
  }
  close() { try { this.ws.close(); } catch { /* noop */ } }
}

async function main() {
  let server = null;
  let serverLog = '';
  if (!process.env.BASE_URL) {
    server = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--local', '--var', 'GROUP_GRACE_MS:2500'], {
      cwd: __dirname,
      env: { ...process.env, CI: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    server.stdout.on('data', (d) => { serverLog += d; });
    server.stderr.on('data', (d) => { serverLog += d; });
    // wait until wrangler dev answers /health (first run can be slow)
    let ready = false;
    for (let i = 0; i < 90 && !ready; i++) {
      try { const r = await fetch(`${BASE}/health`); ready = r.ok; } catch { /* not up yet */ }
      if (!ready) await sleep(1000);
    }
    if (!ready) throw new Error('wrangler dev did not become ready\n' + serverLog);
  }

  try {
    // homepage
    const res = await fetch(`${BASE}/`);
    const html = await res.text();
    check('GET / returns 200', res.status === 200, 'status=' + res.status);
    const bodyHtml = html.split('</head>')[1] || '';
    check('homepage has Ochena brand + mood/circle markers', html.includes('Ochena') && html.includes('Start chatting') && html.includes('mood-chip') && html.includes('My Circle') && html.includes('google-site-verification'));
    check('homepage SEO meta present', html.includes('rel="canonical"') && html.includes('name="robots" content="index, follow"') && html.includes('property="og:title"') && html.includes('application/ld+json'));
    check('security header X-Frame-Options present', res.headers.get('x-frame-options') === 'DENY');
    const robotsRes = await fetch(`${BASE}/robots.txt`);
    const robotsTxt = await robotsRes.text();
    check('/robots.txt allows all + sitemap line', robotsRes.status === 200 && robotsTxt.includes('Allow: /') && robotsTxt.includes('sitemap.xml'));
    const sitemapRes = await fetch(`${BASE}/sitemap.xml`);
    const sitemapXml = await sitemapRes.text();
    check('/sitemap.xml lists homepage', sitemapRes.status === 200 && sitemapXml.includes('ochena-chat.YOUR-SUBDOMAIN.workers.dev/'));

    // PWA: manifest + icons + service worker served
    const manifestRes = await fetch(`${BASE}/manifest.webmanifest`);
    const manifest = await manifestRes.json().catch(() => null);
    check('PWA manifest served + valid', manifestRes.status === 200 && !!manifest && manifest.short_name === 'Ochena' && manifest.display === 'standalone' && Array.isArray(manifest.icons) && manifest.icons.length >= 3);
    check('homepage links manifest + install button', html.includes('rel="manifest"') && html.includes('id="installBtn"') && html.includes('apple-touch-icon'));
    for (const iconPath of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png']) {
      const iconRes = await fetch(`${BASE}${iconPath}`);
      const iconBuf = Buffer.from(await iconRes.arrayBuffer());
      check(`PWA icon ${iconPath} is a PNG`, iconRes.status === 200 && iconBuf.length > 1000 && iconBuf[0] === 0x89 && iconBuf[1] === 0x50);
    }
    const swRes = await fetch(`${BASE}/sw.js`);
    const swText = await swRes.text();
    check('service worker served, shell-only cache', swRes.status === 200 && swText.includes('ochena-shell') && swText.includes("startsWith('/api/')"));
    const pwaAppJs = await (await fetch(`${BASE}/app.js`)).text();
    check('install button always shown + manual Chrome steps', pwaAppJs.includes('installHintChrome') && pwaAppJs.includes('btn.hidden = false; // always tappable'));
    const health = await (await fetch(`${BASE}/health`)).json();
    check('/health returns ok with online+waiting', health.ok === true && typeof health.online === 'number' && typeof health.waiting === 'number', JSON.stringify(health));
    const cfg = await (await fetch(`${BASE}/config`)).json();
    check('/config returns turnstileSiteKey field', 'turnstileSiteKey' in cfg);

    // --- two clients match and chat ---
    const a = new Client('A'); const b = new Client('B');
    await a.connect(); await b.connect();
    await a.identify(); await b.identify();
    a.join('BD', 'world');
    const searching = await a.waitFor('searching');
    check('first client enters searching queue', !!searching);
    b.join('MY', 'world');
    const [ma, mb] = await Promise.all([a.waitFor('matched'), b.waitFor('matched')]);
    check('two clients matched', !!ma && !!mb);
    check('partner country shown (A sees MY, B sees BD)', ma.partnerCountry === 'MY' && mb.partnerCountry === 'BD',
      `A sees ${ma.partnerCountry}, B sees ${mb.partnerCountry}`);
    check('icebreaker provided', !!(ma.icebreaker && ma.icebreaker.bn && ma.icebreaker.en));

    a.send({ type: 'msg', text: 'হাই! কেমন আছো?', clientId: 'a1' });
    const got = await b.waitFor('msg');
    check('message delivered A -> B', got.text === 'হাই! কেমন আছো?');
    const ack = await a.waitFor('msg_ack');
    check('sender gets ack with counts', ack.myCount === 1);

    a.send({ type: 'typing', on: true });
    const typing = await b.waitFor('typing');
    check('typing indicator passes through', typing.on === true);

    b.send({ type: 'seen' });
    await a.waitFor('seen');
    check('seen event passes through', true);

    b.send({ type: 'react', msgId: got.id, emoji: '❤️' });
    const react = await a.waitFor('react');
    check('emoji reaction passes through', react.emoji === '❤️' && react.msgId === got.id);

    // --- filter blocks personal info ---
    a.send({ type: 'msg', text: 'আমার নম্বর 01712345678, কল করো', clientId: 'a2' });
    const warn = await a.waitFor('warning');
    check('phone number blocked with warning', warn.code === 'phone', 'code=' + warn.code);
    await sleep(300);
    check('blocked message NOT delivered to partner', !b.inbox.some((m) => m.type === 'msg'));

    a.send({ type: 'msg', text: 'দেখো https://example.com এইটা', clientId: 'a3' });
    const warn2 = await a.waitFor('warning');
    check('link blocked with warning', warn2.code === 'link', 'code=' + warn2.code);

    // --- Next requeues and matches a third client ---
    const c = new Client('C');
    await c.connect(); await c.identify();
    a.send({ type: 'next' });
    const leftNote = await b.waitFor('partner_left');
    check('partner notified on Next', leftNote.reason === 'next');
    c.join('BD', 'world');
    const [ma2, mc] = await Promise.all([a.waitFor('matched'), c.waitFor('matched')]);
    check('Next requeues and matches third client', !!ma2 && !!mc);

    // --- report ends chat and requeues reporter ---
    const d = new Client('D');
    await d.connect(); await d.identify();
    a.send({ type: 'report', reason: 'spam' });
    const repLeft = await c.waitFor('partner_left');
    check('report ends chat for partner', repLeft.reason === 'reported');
    await a.waitFor('reported');
    d.join('BD', 'world');
    const ma3 = await a.waitFor('matched');
    check('reporter requeued and matched again', !!ma3);

    // --- block prevents rematch ---
    const blockedId = ma3.partnerId;
    a.send({ type: 'block' });
    const blockedMsg = await a.waitFor('blocked');
    check('block acknowledged with partner id', blockedMsg.partnerId === blockedId);
    await d.waitFor('partner_left');
    // D rejoins; A is already queued after block. They must NOT match each other.
    a.inbox.length = 0; d.inbox.length = 0;
    d.join('BD', 'world', []);
    await sleep(700);
    const rematched = a.inbox.some((m) => m.type === 'matched') || d.inbox.some((m) => m.type === 'matched');
    check('blocked pair is NOT rematched', !rematched);
    // A fresh client E should match one of them instead.
    const e = new Client('E');
    await e.connect(); await e.identify();
    e.join('BD', 'world');
    const me = await e.waitFor('matched');
    check('fresh client matches a waiting user', !!me);

    // --- friends: 10 messages each, request, accept, presence, direct chat ---
    [a, b, c, d, e].forEach((x) => x.close());
    await sleep(600);
    const h = new Client('H'); const x2 = new Client('I');
    await h.connect(); await x2.connect();
    await h.identify(); await x2.identify();
    h.join('BD', 'world'); x2.join('BD', 'world');
    await Promise.all([h.waitFor('matched'), x2.waitFor('matched')]);
    for (let n = 0; n < 10; n++) {
      h.send({ type: 'msg', text: 'বন্ধু মেসেজ ' + n, clientId: 'h' + n });
      x2.send({ type: 'msg', text: 'উত্তর ' + n, clientId: 'i' + n });
    }
    await sleep(800);
    h.send({ type: 'friend_request' });
    const freq = await x2.waitFor('friend_request');
    check('friend request delivered after 10+ messages each', freq.from === h.publicId);
    x2.send({ type: 'friend_accept' });
    const [faH, faI] = await Promise.all([h.waitFor('friend_accepted'), x2.waitFor('friend_accepted')]);
    check('friend acceptance delivered to both', faH.friendId === x2.publicId && faI.friendId === h.publicId);
    h.send({ type: 'leave' }); x2.send({ type: 'leave' });
    await sleep(300);
    const pres = await h.identify([x2.publicId]);
    check('friend presence shows online', pres.presence[x2.publicId] === true);
    h.send({ type: 'friend_invite', to: x2.publicId });
    await x2.waitFor('friend_invite');
    x2.send({ type: 'friend_invite_accept' });
    const [fmH, fmI] = await Promise.all([h.waitFor('matched'), x2.waitFor('matched')]);
    check('friends can start a direct chat', fmH.kind === 'friend' && fmI.kind === 'friend');
    h.close(); x2.close();
    await sleep(400);

    // --- preference: Only Bangladesh ---
    const f = new Client('F'); const g = new Client('G');
    await f.connect(); await g.connect();
    await f.identify(); await g.identify();
    f.join('BD', 'bd');            // wants only Bangladesh
    g.join('MY', 'world');         // Malaysia — must not match F
    await sleep(600);
    const wrongMatch = f.inbox.some((m) => m.type === 'matched' && m.partnerCountry === 'MY');
    check('"Only Bangladesh" preference respected', !wrongMatch);

    [f, g].forEach((x) => x.close());

    // --- anonymous groups ---
    const homeHtml = await (await fetch(`${BASE}/`)).text();
    check('homepage has Create anonymous group entry point', homeHtml.includes('Create anonymous group'));
    const groupPage = await fetch(`${BASE}/g/Ab3dEf7h`);
    const groupHtml = await groupPage.text();
    check('GET /g/<code> serves the app', groupPage.status === 200 && groupHtml.includes('Ochena'),
      'status=' + groupPage.status);
    // group link auto-opens the modal before /config returns — the human
    // check must still render once the site key arrives (phone bug 18 Dec)
    const appJs = await (await fetch(`${BASE}/app.js`)).text();
    check('turnstile renders when /config arrives with modal open',
      appJs.includes("if (!$('startOverlay').hidden) maybeRenderTurnstile();"));
    const styleCss = await (await fetch(`${BASE}/style.css`)).text();
    check('group modal has compact mobile styles', styleCss.includes('.modal.is-group .rules li'));
    check('ZIP premium dark theme applied', styleCss.includes('#090b16') && styleCss.includes('#9275ff') && styleCss.includes('.brand-star'));
    check('real-product UI: bottom nav + lang toggle, no dual labels', html.includes('bottom-nav') && html.includes('langBtn') && !html.includes('My Circle ·') && !html.includes('Stories ·'));
    check('premium messenger UI: greeting/search/Active/story viewer/profile', html.includes('greet-head') && html.includes('search-bar') && html.includes('storyViewer') && html.includes('profileBio') && html.includes('data-nav="search"') && html.includes('data-nav="chat"'));
    check('voice note playback + SVG icons + menu above bubbles', appJs.includes('dataUrlToBlobUrl') && appJs.includes("icon('play'") && !appJs.includes("'⏸'") && !html.includes('😊</button>') && !html.includes('①</button>') && styleCss.includes('.chat-head{position:relative;z-index:30}') && styleCss.includes('.menu{z-index:40'));
    check('modal above bottom nav + photo shrink + turnstile retry', styleCss.includes('.overlay{position:fixed;inset:0;z-index:85') && styleCss.includes('body:has(.overlay:not([hidden])) .bottom-nav') && appJs.includes('420000') && appJs.includes('error-callback') && appJs.includes('!humanToken'));
    check('cache-bust + native circle picker direct-send', homeHtml.includes('/app.js?v=20261229-pwa2') && homeHtml.includes('/style.css?v=20261229-pwa2') && appJs.includes('circleFileChanged') && appJs.includes('Photo received, sending') && !appJs.includes("bindFreshPicker('circleFileLabel'"));

    const p = new Client('P'); const q = new Client('Q'); const r = new Client('R');
    await p.connect(); await q.connect(); await r.connect();
    await p.identify(); await q.identify(); await r.identify();
    p.send({ type: 'group_create' });
    const created = await p.waitFor('group_joined');
    check('group created with unguessable code', created.created === true && /^[A-Za-z0-9]{8,16}$/.test(created.code) && created.count === 1,
      'code=' + created.code);
    q.send({ type: 'group_join', code: created.code });
    const qJoined = await q.waitFor('group_joined');
    check('second member joins via code, count=2', qJoined.count === 2 && qJoined.code === created.code);
    const pres1 = await p.waitFor('group_presence');
    check('join notice has count and no identity', pres1.event === 'joined' && pres1.count === 2 &&
      !JSON.stringify(pres1).includes(q.publicId));
    r.send({ type: 'group_join', code: created.code });
    const rJoined = await r.waitFor('group_joined');
    check('third member joins, count=3', rJoined.count === 3);
    await p.waitFor('group_presence'); await q.waitFor('group_presence');

    p.send({ type: 'group_msg', text: 'hello anonymous group', clientId: 'p1' });
    const [qMsg, rMsg] = await Promise.all([q.waitFor('group_msg'), r.waitFor('group_msg')]);
    check('group message broadcast to all other members', qMsg.text === 'hello anonymous group' && rMsg.text === 'hello anonymous group');
    const msgKeys = Object.keys(qMsg).sort().join(',');
    check('group message carries NO sender identity', msgKeys === 'id,text,ts,type' &&
      !JSON.stringify(qMsg).includes(p.publicId), 'keys=' + msgKeys);
    const pAck = await p.waitFor('group_msg_ack');
    check('group sender gets ack', pAck.clientId === 'p1' && pAck.id === qMsg.id);

    q.send({ type: 'group_msg', text: 'call me 01712345678', clientId: 'q1' });
    const qWarn = await q.waitFor('warning');
    check('phone filter applies in group', qWarn.code === 'phone', 'code=' + qWarn.code);
    await sleep(300);
    check('filtered group message NOT broadcast', !r.inbox.some((m) => m.type === 'group_msg'));

    q.send({ type: 'group_typing', on: true });
    const gTyping = await p.waitFor('group_typing');
    check('group typing is generic (no sender)', gTyping.on === true && !JSON.stringify(gTyping).includes(q.publicId));

    r.send({ type: 'group_react', msgId: qMsg.id, emoji: '😂' });
    const gReact = await p.waitFor('group_react');
    check('group reaction broadcast anonymously', gReact.emoji === '😂' && gReact.msgId === qMsg.id);

    const sClient = new Client('S');
    await sClient.connect(); await sClient.identify();
    sClient.send({ type: 'group_join', code: '!!bad!!' });
    const badCode = await sClient.waitFor('error');
    check('invalid group code rejected', badCode.code === 'group_invalid', 'code=' + badCode.code);
    sClient.close();

    q.send({ type: 'group_leave' });
    await q.waitFor('group_left');
    const presLeft = await p.waitFor('group_presence');
    check('leave notice has count and no identity', presLeft.event === 'left' && presLeft.count === 2 &&
      !JSON.stringify(presLeft).includes(q.publicId));
    await r.waitFor('group_presence'); // drain Q's leave notice on R
    p.close();
    const presDisc = await r.waitFor('group_presence');
    check('disconnect removes member, count drops', presDisc.event === 'left' && presDisc.count === 1);
    r.send({ type: 'group_report', reason: 'spam' });
    await r.waitFor('group_reported');
    check('group report acknowledged and leaves group', true);
    [q, r].forEach((x) => x.close());
    await sleep(300);


    // --- group history / resume / reconnect (screen-off fix) ---
    {
      const appJs2 = await (await fetch(BASE + '/app.js')).text();
      check('client auto-reconnects on visibility/online + queues offline msgs',
        appJs2.includes("addEventListener('visibilitychange'") &&
        appJs2.includes("window.addEventListener('online', reconnectNow)") &&
        appJs2.includes('outbox.push(obj)') &&
        appJs2.includes('Reconnecting…') &&
        appJs2.includes('ochena_group_'));

      const g1 = new Client('G1'); const g2 = new Client('G2');
      await g1.connect(); await g2.connect();
      await g1.identify(); await g2.identify();
      g1.send({ type: 'group_create' });
      const gc = await g1.waitFor('group_joined');
      check('group_joined issues resume token + history array',
        typeof gc.resumeToken === 'string' && gc.resumeToken.length >= 32 && Array.isArray(gc.history));
      g1.send({ type: 'group_msg', text: 'history message one', clientId: 'g1m1' });
      const gAck = await g1.waitFor('group_msg_ack');
      // late joiner sees history, sender-free
      g2.send({ type: 'group_join', code: gc.code });
      const g2j = await g2.waitFor('group_joined');
      const hist = (g2j.history || []).find((m) => m.text === 'history message one');
      check('late joiner receives group history', !!hist && hist.id === gAck.id);
      check('history entries carry NO sender identity',
        !!hist && Object.keys(hist).sort().join(',') === 'id,text,ts' &&
        !JSON.stringify(g2j.history).includes(g1.publicId));
      await g1.waitFor('group_presence');
      // dedupe: resending same clientId acks same id, no second broadcast
      g1.send({ type: 'group_msg', text: 'history message one', clientId: 'g1m1' });
      const dupAck = await g1.waitFor('group_msg_ack');
      await sleep(300);
      check('queued resend deduped by clientId (no duplicate broadcast)',
        dupAck.id === gAck.id && !g2.inbox.some((m) => m.type === 'group_msg'));
      // screen-off: socket dies, resume with token on a fresh socket
      const g1Token = gc.resumeToken;
      g1.close();
      await g2.waitFor('group_presence'); // disconnect notice
      const g1b = new Client('G1B');
      await g1b.connect(); await g1b.identify();
      g1b.send({ type: 'group_resume', code: gc.code, token: g1Token });
      const resumed = await g1b.waitFor('group_joined');
      check('resume token rejoins group with history (no human check)',
        resumed.resumed === true && resumed.count === 2 &&
        (resumed.history || []).some((m) => m.text === 'history message one'));
      await g2.waitFor('group_presence');
      // bad token rejected
      const gBad = new Client('GBAD');
      await gBad.connect(); await gBad.identify();
      gBad.send({ type: 'group_resume', code: gc.code, token: 'x'.repeat(64) });
      const badResume = await gBad.waitFor('error');
      check('bad resume token rejected', badResume.code === 'group_resume_failed');
      gBad.close();
      // grace period: everyone leaves, group+history survive briefly,
      // then expire (test servers run with GROUP_GRACE_MS=2500)
      g1b.close(); g2.close();
      await sleep(400);
      const g3 = new Client('G3');
      await g3.connect(); await g3.identify();
      g3.send({ type: 'group_resume', code: gc.code, token: g1Token });
      const graceResume = await g3.waitFor('group_joined');
      check('empty group survives grace period with history',
        (graceResume.history || []).some((m) => m.text === 'history message one'));
      g3.close();
      await sleep(3200);
      const g4 = new Client('G4');
      await g4.connect(); await g4.identify();
      g4.send({ type: 'group_resume', code: gc.code, token: g1Token });
      const expired = await g4.waitFor('error');
      check('group + history deleted after grace expiry', expired.code === 'group_resume_failed');
      g4.send({ type: 'group_join', code: gc.code });
      const freshJoin = await g4.waitFor('group_joined');
      check('rejoin after expiry starts with empty history',
        Array.isArray(freshJoin.history) && freshJoin.history.length === 0);
      g4.close();
      await sleep(300);
    }

    const aiHomeHtml = await (await fetch(BASE + '/')).text();
    check('homepage has AI friend entry', aiHomeHtml.includes('id="aiBtn"') && homeHtml.includes('Chat with AI friend'));
    // ---- AI friend ----
    const FEMALE_NAMES = ['নুসরাত','মিম','তানিয়া','রিয়া','সাদিয়া','ফারিয়া','নাবিলা','সুমাইয়া'];
    const MALE_NAMES = ['আরিফ','রাকিব','তানভীর','সাকিব','রাহাত','নাঈম','ফাহিম','ইমরান'];
    const aiClient = new Client('AI');
    await aiClient.connect(); await aiClient.identify();
    aiClient.send({ type: 'ai_start', persona: 'female' });
    const aiStarted = await aiClient.waitFor('ai_started');
    check('AI friend starts with a consistent female name',
      aiStarted.persona === 'female' && FEMALE_NAMES.includes(aiStarted.name), 'name=' + aiStarted.name);
    const greeting = await aiClient.waitFor('ai_reply');
    check('AI friend greets using its name', greeting.text.includes(aiStarted.name), greeting.text);
    aiClient.send({ type: 'ai_msg', text: 'hi, tumi kemon acho?', clientId: 'ai1' });
    const aiAck = await aiClient.waitFor('ai_msg_ack');
    check('AI message acknowledged', aiAck.clientId === 'ai1');
    const aiReply1 = await aiClient.waitFor('ai_reply', 30000);
    check('AI friend replies with non-empty text', typeof aiReply1.text === 'string' && aiReply1.text.length > 0,
      aiReply1.text.slice(0, 60));
    aiClient.send({ type: 'ai_msg', text: 'amar number 01712345678', clientId: 'ai2' });
    const aiWarn = await aiClient.waitFor('warning');
    check('phone filter applies in AI chat', aiWarn.code === 'phone', 'code=' + aiWarn.code);
    await sleep(400);
    check('filtered AI message gets no reply', !aiClient.inbox.some((m) => m.type === 'ai_reply'));
    aiClient.send({ type: 'ai_next', persona: 'female' });
    const aiNext = await aiClient.waitFor('ai_started');
    check('AI Next gives a new name', FEMALE_NAMES.includes(aiNext.name) && aiNext.name !== aiStarted.name,
      aiStarted.name + ' -> ' + aiNext.name);
    await aiClient.waitFor('ai_reply'); // new greeting
    aiClient.send({ type: 'leave' });
    await aiClient.waitFor('left');
    check('AI chat leaves cleanly', true);
    // male persona + homepage entry
    const aiMale = new Client('AIM');
    await aiMale.connect(); await aiMale.identify();
    aiMale.send({ type: 'ai_start', persona: 'male' });
    const maleStarted = await aiMale.waitFor('ai_started');
    check('AI male friend starts with a male name',
      maleStarted.persona === 'male' && MALE_NAMES.includes(maleStarted.name), 'name=' + maleStarted.name);
    check('AI started issues resume token', typeof aiStarted.resumeToken === 'string' && aiStarted.resumeToken.length >= 32);
    aiClient.close();
    const aiResumeClient = new Client('AIR');
    await aiResumeClient.connect(); await aiResumeClient.identify();
    aiResumeClient.send({ type: 'ai_resume', persona: 'female', name: aiNext.name, token: 'y'.repeat(64), history: [] });
    const aiBadResume = await aiResumeClient.waitFor('error');
    check('AI resume with bad token rejected', aiBadResume.code === 'ai_resume_failed');
    aiResumeClient.send({ type: 'ai_resume', persona: 'female', name: aiNext.name, token: aiNext.resumeToken,
      history: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }] });
    const aiResumed = await aiResumeClient.waitFor('ai_started');
    check('AI resume restores same name session', aiResumed.resumed === true && aiResumed.name === aiNext.name);
    aiResumeClient.send({ type: 'ai_msg', text: 'abar ashlam, kemon acho?', clientId: 'air1' });
    await aiResumeClient.waitFor('ai_msg_ack');
    const aiResumeReply = await aiResumeClient.waitFor('ai_reply', 30000);
    check('AI replies after resume', typeof aiResumeReply.text === 'string' && aiResumeReply.text.length > 0);
    aiResumeClient.close();
    aiMale.close();

    // --- merged: My Circle account, friends, stories, mood, question card, calls ---
    const suffix = Math.random().toString(16).slice(2, 8);
    const api = async (path, token, body) => {
      const r = await fetch(BASE + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: r.status, data: await r.json().catch(() => ({})) };
    };
    const reg1 = await api('/api/auth/register', null, { username: 'user_' + suffix, displayName: 'User One', password: 'password123' });
    check('circle register works', reg1.status === 200 && !!reg1.data.token, JSON.stringify(reg1.data));
    const reg2 = await api('/api/auth/register', null, { username: 'friend_' + suffix, displayName: 'Friend Two', password: 'password456' });
    check('second circle register works', reg2.status === 200 && !!reg2.data.token);
    const dup = await api('/api/auth/register', null, { username: 'user_' + suffix, password: 'password123' });
    check('duplicate username rejected', dup.status === 409);
    const badLogin = await api('/api/auth/login', null, { username: 'user_' + suffix, password: 'wrongpass' });
    check('wrong password rejected', badLogin.status === 401);
    const login = await api('/api/auth/login', null, { username: 'user_' + suffix, password: 'password123' });
    check('circle login works', login.status === 200 && !!login.data.token);
    const noAuth = await api('/api/me', null);
    check('circle API requires auth', noAuth.status === 401);
    await api('/api/friends/request', reg1.data.token, { username: 'friend_' + suffix });
    const me2 = await api('/api/me', reg2.data.token);
    check('friend request received', me2.data.requests.length === 1);
    await api('/api/friends/accept', reg2.data.token, { userId: reg1.data.user.id });
    const me1 = await api('/api/me', reg1.data.token);
    check('friends list has accepted friend', me1.data.friends.length === 1);
    const sent = await api('/api/messages/' + reg2.data.user.id, reg1.data.token, { text: 'hello circle' });
    check('circle message sent', sent.status === 200);
    const hist = await api('/api/messages/' + reg1.data.user.id, reg2.data.token);
    check('circle message persistent for friend', hist.data.messages.some((m) => m.text === 'hello circle'));
    const story = await api('/api/stories', reg1.data.token, { text: 'my story' });
    check('story posted', story.status === 200);
    const stories = await api('/api/stories', reg2.data.token);
    check('friend sees story', stories.data.stories.some((st) => st.text === 'my story'));
    const reg3 = await api('/api/auth/register', null, { username: 'outsider_' + suffix, password: 'password789' });
    const outStories = await api('/api/stories', reg3.data.token);
    check('non-friend cannot see story', !outStories.data.stories.some((st) => st.text === 'my story'));

    // premium messenger upgrade: profile, search, story viewers/react/reply, media, block/report
    const prof2 = await api('/api/profile', reg1.data.token, { displayName: 'User One', bio: 'hello bio', avatar: 'data:image/jpeg;base64,/9j/2Q==' });
    check('profile bio+photo saved', prof2.status === 200 && prof2.data.user.bio === 'hello bio' && !!prof2.data.user.avatar);
    const found = await api('/api/users/search?q=friend_' + suffix.slice(0, 3), reg1.data.token);
    check('search finds friend by username prefix', found.data.users.some((u) => u.username === 'friend_' + suffix));
    const storyId = story.data.story.id;
    const viewed = await api('/api/stories/' + storyId + '/view', reg2.data.token, {});
    check('story view recorded', viewed.status === 200);
    const reacted = await api('/api/stories/' + storyId + '/react', reg2.data.token, { emoji: '❤️' });
    check('story react works', reacted.status === 200);
    const ownStories = await api('/api/stories', reg1.data.token);
    const own = ownStories.data.stories.find((st) => st.id === storyId);
    check('story viewer list for owner', !!own && own.viewers.length === 1 && Object.values(own.reactions)[0].emoji === '❤️');
    const replied = await api('/api/stories/' + storyId + '/reply', reg2.data.token, { text: 'nice story' });
    check('story reply lands in chat', replied.status === 200 && replied.data.message.text.includes('nice story'));
    const outsiderView = await api('/api/stories/' + storyId + '/view', reg3.data.token, {});
    check('non-friend cannot view story', outsiderView.status === 403);
    const vidStory = await api('/api/stories', reg1.data.token, { media: 'data:video/mp4;base64,AAAA' });
    check('video story posted', vidStory.status === 200 && vidStory.data.story.kind === 'video');
    const imgMsg = await api('/api/messages/' + reg2.data.user.id, reg1.data.token, { kind: 'image', media: 'data:image/jpeg;base64,/9j/2Q==' });
    check('image message sent', imgMsg.status === 200 && imgMsg.data.message.kind === 'image');
    const voiceMsg = await api('/api/messages/' + reg2.data.user.id, reg1.data.token, { kind: 'voice', media: 'data:audio/webm;codecs=opus;base64,AAAA', duration: 3 });
    check('voice note sent', voiceMsg.status === 200 && voiceMsg.data.message.kind === 'voice');
    const me1b = await api('/api/me', reg1.data.token);
    check('chat list last message preview', !!me1b.data.friends[0].lastMessage);
    const reported = await api('/api/users/report', reg1.data.token, { userId: reg3.data.user.id, reason: 'spam' });
    check('account report works', reported.status === 200);
    const blockedRes = await api('/api/users/block', reg1.data.token, { userId: reg3.data.user.id });
    check('account block works', blockedRes.status === 200);
    const afterBlock = await api('/api/users/search?q=outsider_' + suffix.slice(0, 3), reg1.data.token);
    check('blocked user hidden from search', !afterBlock.data.users.some((u) => u.username === 'outsider_' + suffix));

    // view-once + private chat extras
    const once = await api('/api/messages/' + reg2.data.user.id, reg1.data.token, { kind: 'once', media: 'data:image/jpeg;base64,/9j/2Q==' });
    check('view-once sent without leaking media', once.status === 200 && once.data.message.kind === 'once' && !once.data.message.media);
    const histOnce = await api('/api/messages/' + reg1.data.user.id, reg2.data.token);
    const onceInHist = histOnce.data.messages.find((m) => m.id === once.data.message.id);
    check('view-once media hidden in history', !!onceInHist && !onceInHist.media);
    const onceView = await api('/api/messages/' + reg1.data.user.id + '/once-view', reg2.data.token, { messageId: once.data.message.id });
    check('view-once opens once', onceView.status === 200 && !!onceView.data.media);
    const onceAgain = await api('/api/messages/' + reg1.data.user.id + '/once-view', reg2.data.token, { messageId: once.data.message.id });
    check('view-once cannot reopen', onceAgain.status === 410);
    const shot = await api('/api/messages/' + reg1.data.user.id + '/once-screenshot', reg2.data.token, { messageId: once.data.message.id });
    check('screenshot signal accepted', shot.status === 200);
    const reply = await api('/api/messages/' + reg2.data.user.id, reg1.data.token, { text: 'replying', replyTo: sent.data.message.id });
    check('reply message linked', reply.status === 200 && reply.data.message.replyTo === sent.data.message.id);
    const edited = await api('/api/messages/' + reg2.data.user.id + '/edit', reg1.data.token, { messageId: reply.data.message.id, text: 'edited text' });
    check('edit own message', edited.status === 200 && edited.data.message.text === 'edited text');
    const reactedMsg = await api('/api/messages/' + reg1.data.user.id + '/react', reg2.data.token, { messageId: reply.data.message.id, emoji: '🔥' });
    check('react to message', reactedMsg.status === 200 && Object.values(reactedMsg.data.message.reactions).includes('🔥'));
    const deleted = await api('/api/messages/' + reg2.data.user.id + '/delete', reg1.data.token, { messageId: reply.data.message.id });
    check('delete own message', deleted.status === 200 && deleted.data.message.deleted === true && !deleted.data.message.text);
    const sticker = await api('/api/messages/' + reg2.data.user.id, reg1.data.token, { kind: 'sticker', text: '🥳' });
    check('sticker sent', sticker.status === 200 && sticker.data.message.kind === 'sticker');
    const seenHist = await api('/api/messages/' + reg2.data.user.id, reg1.data.token);
    check('seen/readBy returned', !!seenHist.data.readBy && !!seenHist.data.readBy[reg2.data.user.id]);

    // mood match: different moods do not match, same mood does
    const m1 = new Client('M1'); const m2 = new Client('M2'); const m3 = new Client('M3');
    await m1.connect(); await m2.connect(); await m3.connect();
    await m1.identify(); await m2.identify(); await m3.identify();
    m1.send({ type: 'join', country: 'BD', pref: 'world', blocks: [], mood: 'sad' });
    await m1.waitFor('searching');
    m2.send({ type: 'join', country: 'BD', pref: 'world', blocks: [], mood: 'fun' });
    await m2.waitFor('searching');
    await sleep(400);
    check('different moods do not match', !m1.inbox.some((m) => m.type === 'matched'));
    m3.send({ type: 'join', country: 'BD', pref: 'world', blocks: [], mood: 'sad' });
    const [mm1, mm3] = await Promise.all([m1.waitFor('matched'), m3.waitFor('matched')]);
    check('same mood matches', !!mm1 && !!mm3);
    m1.send({ type: 'question_card' });
    const [qc1, qc3] = await Promise.all([m1.waitFor('question_card'), m3.waitFor('question_card')]);
    check('question card sent to both', !!(qc1.card && qc1.card.bn && qc3.card.bn === qc1.card.bn));
    // call signaling relay
    m1.send({ type: 'call_invite', callId: 'testcall1', kind: 'voice' });
    const invite = await m3.waitFor('call_invite');
    check('call invite relayed', invite.kind === 'voice');
    m3.send({ type: 'call_accept', callId: 'testcall1' });
    await m1.waitFor('call_accepted');
    m1.send({ type: 'call_signal', callId: 'testcall1', signal: { sdp: { type: 'offer', sdp: 'v=0 test' } } });
    const sig = await m3.waitFor('call_signal');
    check('call signal relayed', sig.signal.sdp.type === 'offer');
    m3.send({ type: 'call_end', callId: 'testcall1' });
    await m1.waitFor('call_ended');
    check('call end relayed', true);
    m1.close(); m2.close(); m3.close();
    // interest preference: mismatched interests wait briefly for a shared one
    const z1 = new Client('I1'); const z2 = new Client('I2'); const z3 = new Client('I3');
    await z1.connect(); await z2.connect(); await z3.connect();
    await z1.identify(); await z2.identify(); await z3.identify();
    z1.send({ type: 'join', country: 'BD', pref: 'world', blocks: [], interests: ['music'] });
    await z1.waitFor('searching');
    z2.send({ type: 'join', country: 'BD', pref: 'world', blocks: [], interests: ['cricket'] });
    await sleep(600);
    check('mismatched interests do not match instantly', !z1.inbox.some((m) => m.type === 'matched'));
    z3.send({ type: 'join', country: 'BD', pref: 'world', blocks: [], interests: ['music'] });
    const [zm1, zm3] = await Promise.all([z1.waitFor('matched'), z3.waitFor('matched')]);
    check('shared interest matches first', !!zm1 && !!zm3 && (zm1.sharedInterests || []).includes('music'));
    z1.close(); z2.close(); z3.close();

    // --- friend call + pin/disappearing + interests/city ---
    const profX = await api('/api/profile', reg1.data.token, { displayName: 'User One', bio: 'hi there', city: 'Dhaka', interests: ['music', 'cricket', 'bogus'] });
    check('profile city+interests saved (invalid dropped)', profX.status === 200 && profX.data.user.city === 'Dhaka' && profX.data.user.interests.join(',') === 'music,cricket');
    const search = await api('/api/users/search?q=dhaka', reg2.data.token);
    check('search by city + mutual/shared fields', search.data.users.some((u) => u.id === reg1.data.user.id && 'mutualFriends' in u));
    const pinned = await api('/api/messages/' + reg2.data.user.id + '/pin', reg1.data.token, { messageId: sent.data.message.id });
    check('pin message', pinned.status === 200 && pinned.data.pinnedId === sent.data.message.id);
    const dset = await api('/api/messages/' + reg2.data.user.id + '/settings', reg1.data.token, { disappearMs: 86400000 });
    check('disappearing timer set', dset.status === 200 && dset.data.disappearMs === 86400000);
    const hist2 = await api('/api/messages/' + reg2.data.user.id, reg1.data.token);
    check('pinned+timer returned in history', hist2.data.pinnedId === sent.data.message.id && hist2.data.disappearMs === 86400000);
    const fc1 = new Client('FC1'); const fc2 = new Client('FC2');
    await fc1.connect(); await fc2.connect();
    await fc1.identify([], [], reg1.data.token);
    await fc2.identify([], [], reg2.data.token);
    fc1.send({ type: 'call_invite', callId: 'friendcall1', kind: 'video', to: reg2.data.user.id });
    const finvite = await fc2.waitFor('call_invite');
    check('friend video call invite with caller name', finvite.kind === 'video' && finvite.from && finvite.from.id === reg1.data.user.id);
    fc2.send({ type: 'call_accept', callId: 'friendcall1' });
    await fc1.waitFor('call_accepted');
    fc1.send({ type: 'call_signal', callId: 'friendcall1', signal: { sdp: { type: 'offer', sdp: 'v=0 friend' } } });
    const fsig = await fc2.waitFor('call_signal');
    check('friend call signal relayed', fsig.signal.sdp.sdp === 'v=0 friend');
    fc2.send({ type: 'call_end', callId: 'friendcall1' });
    await fc1.waitFor('call_ended');
    check('friend call end relayed', true);
    fc1.close(); fc2.close();

  } catch (err) {
    check('test run completed without exception', false, err.message);
    console.log('--- server log ---\n' + serverLog);
  } finally {
    if (server) { try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill('SIGTERM'); } }
    await sleep(300);
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
  }
}
main();
