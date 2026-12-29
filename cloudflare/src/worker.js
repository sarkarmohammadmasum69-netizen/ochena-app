/*
 * অচেনা · Ochena — Cloudflare Workers + Durable Objects port.
 *
 * Same client protocol as ../server.js (Node + ws on Railway), so
 * ../public/app.js is used unchanged: it opens a WebSocket on "/" and
 * fetches /config. A single global Lobby Durable Object holds the queue,
 * rooms and presence, exactly like the in-memory state of the Node server.
 *
 * WebSocket Hibernation API: per-socket state is kept in
 * serializeAttachment() (limit 16,384 bytes) and rooms/queue are rebuilt
 * from attachments after the object hibernates, so idle connections do not
 * burn Durable Object duration on the free plan.
 *
 * Privacy by design: no accounts. One-to-one rooms live in
 * memory/attachments only and are deleted when a chat ends. Anonymous
 * groups keep their last 100 messages (id/text/time only, never a sender)
 * in Durable Object storage so members can rejoin after a screen-off /
 * disconnect and see the conversation; a group and its history are
 * deleted after it has been empty for the grace period (24h default).
 * Resume tokens are stored only as SHA-256 hashes. Reported chats are
 * kept in memory only. Only hashed IPs are kept, for rate limiting.
 */

import { PWA_ICONS } from './pwa-icons.js';

const MAX_MESSAGE_LENGTH = 1000;
const FRIEND_MIN_MESSAGES = 10;
const GROUP_MAX_MEMBERS = 50;
const GROUP_HISTORY_MAX = 100; // recent messages kept per group (no sender)
const DEFAULT_GROUP_GRACE_MS = 24 * 60 * 60 * 1000; // empty group kept 24h
const DEFAULT_RESUME_TOKEN_MS = 24 * 60 * 60 * 1000; // sliding resume tokens
function makeResumeToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const GROUP_CODE_RE = /^[A-Za-z0-9]{8,16}$/;
// Unambiguous alphabet (no 0/O, 1/l/I) — 10 chars ≈ 58 bits, unguessable.
const GROUP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function makeGroupCode() {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => GROUP_CODE_ALPHABET[b % GROUP_CODE_ALPHABET.length]).join('');
}

const ICEBREAKERS = [
  { bn: 'আজকের দিনের সবচেয়ে ভালো মুহূর্ত কোনটা ছিল?', en: 'What was the best moment of your day today?' },
  { bn: 'ছোটবেলার কোন স্মৃতিটা এখনো হাসায়?', en: 'Which childhood memory still makes you smile?' },
  { bn: 'এক কাপ চা, নাকি কফি — আর কেন?', en: 'Tea or coffee — and why?' },
  { bn: 'সুযোগ পেলে কোন শহরে এক সপ্তাহ কাটাতে চাও?', en: 'If you could spend a week in any city, where?' },
  { bn: 'শেষ কোন গানটা বারবার শুনেছ?', en: 'What song have you had on repeat lately?' },
  { bn: 'তোমার এলাকার সবচেয়ে সুন্দর জায়গা কোনটা?', en: 'What is the prettiest place near where you live?' },
  { bn: 'একটা নতুন জিনিস শিখতে চাইলে সেটা কী হতো?', en: 'If you could learn one new skill instantly, what?' },
  { bn: 'বৃষ্টির দিনে তোমার প্রিয় কাজ কী?', en: 'What do you love doing on a rainy day?' },
  { bn: 'কোন খাবারটা খেলে বাড়ির কথা মনে পড়ে?', en: 'Which food reminds you of home?' },
  { bn: 'আগামী এক বছরে একটা স্বপ্ন পূরণ হলে কোনটা চাও?', en: 'One dream you want to come true this year?' },
];

const MOODS = ['sad', 'adda', 'fun', 'story'];
const QUESTION_CARDS = [
  ...ICEBREAKERS,
  { bn: 'তোমার জীবনের সবচেয়ে মজার ঘটনা কোনটা?', en: 'What is the funniest thing that ever happened to you?' },
  { bn: 'একদিনের জন্য অন্য কারো জীবন পেলে কারটা নিতে?', en: 'Whose life would you live for one day?' },
  { bn: 'ছোটবেলায় বড় হয়ে কী হতে চেয়েছিলে?', en: 'What did you want to be when you grew up?' },
  { bn: 'তোমার সবচেয়ে বড় ভয় কী?', en: 'What is your biggest fear?' },
  { bn: 'টাকা না থাকলে তুমি সারাদিন কী করতে?', en: 'If money did not matter, what would you do all day?' },
  { bn: 'শেষবার কবে খুব হেসেছিলে, কেন?', en: 'When did you last laugh really hard, and why?' },
  { bn: 'তোমার প্রিয় জায়গাটা কোথায়?', en: 'Where is your favourite place in the world?' },
  { bn: 'একটা গোপন প্রতিভা আছে তোমার?', en: 'Do you have a hidden talent?' },
];

// ---------- optional accounts (My Circle) ----------
// Adapted from the user's ZIP concept (account + friends + stories) but
// stored in this Durable Object instead of D1/R2, so it ships on the free
// plan with no dashboard setup. Passwords: PBKDF2-SHA256, random salt.
// Sessions: random token, only its SHA-256 hash is stored. No email/phone.
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
function b64(bytes) { return btoa(String.fromCharCode(...bytes)); }
function unb64(str) { return Uint8Array.from(atob(str), (c) => c.charCodeAt(0)); }
async function hashPassword(password, saltB64) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: unb64(saltB64), iterations: 100000, hash: 'SHA-256' }, key, 256);
  return b64(new Uint8Array(bits));
}
function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
const INTERESTS = ['music','movies','cricket','football','travel','food','books','gaming','photography','poetry','tech','nature'];
const cleanInterests = (v) => Array.isArray(v) ? [...new Set(v.filter((x) => INTERESTS.includes(x)))].slice(0, 6) : [];
const publicUser = (u) => u ? { id: u.id, username: u.username, displayName: u.displayName, bio: u.bio || '', avatar: u.avatar || null,
  city: u.city || '', interests: cleanInterests(u.interests),
  profileComplete: !!(u.avatar && u.bio && cleanInterests(u.interests).length) } : null;

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; " +
    "frame-src https://challenges.cloudflare.com; connect-src 'self' ws: wss:; " +
    "img-src 'self' data: blob:; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; " +
    "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

function withSecurityHeaders(response, pathname = '') {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  if (['/', '/index.html', '/app.js', '/style.css', '/theme-init.js', '/sw.js', '/manifest.webmanifest'].includes(pathname) || /^\/g\//.test(pathname)) {
    res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.headers.set('Pragma', 'no-cache');
    res.headers.set('Expires', '0');
  }
  return res;
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function publicIdFor(deviceId) {
  return (await sha256Hex('ochena:' + deviceId)).slice(0, 24);
}

// ---------- message filter (identical to server.js) ----------
const FILTERS = [
  { reason: 'phone', re: /(\+?\d[\s\-()]*){8,}\d/ },
  { reason: 'email', re: /[^\s@]+@[^\s@]+\.[^\s@]+/ },
  { reason: 'link', re: /(https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+\.(com|net|org|bd|io|me|xyz|info|site|online)\b/i },
  { reason: 'handle', re: /(^|\s)@[a-z0-9_.]{3,}/i },
  { reason: 'contact', re: /\b(whatsapp|telegram|imo|viber|messenger|instagram|facebook|snapchat|tiktok)\b/i },
];
const PROFANITY = ['fuck', 'bitch', 'asshole', 'চুদ', 'মাগি', 'খানকি', 'বালের', 'শালা কুত্তা'];
function filterMessage(text) {
  for (const f of FILTERS) if (f.re.test(text)) return f.reason;
  const lower = text.toLowerCase();
  for (const w of PROFANITY) if (lower.includes(w)) return 'abuse';
  return null;
}

// ---------- AI friend ----------
// Optional AI chat companion (user request 18 Dec 2026): pick a female or
// male friend; the AI chats like a normal person under ONE consistent
// Bengali name for the whole session. The UI labels it "AI friend" and the
// persona admits it if asked — friendly, never pretending to be a real
// human when directly questioned. Provider chain: Google Gemini first
// (env.GEMINI_API_KEY secret, best Bengali) -> Workers AI 70B -> 8B ->
// natural canned replies, so the chat never breaks. The 8B model's
// Bengali alone was too weak (nonsense replies, user screenshot
// 18 Dec 2026); Gemini is primary for that reason.
const AI_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.1-8b-instruct-fast',
];
const AI_NAMES = {
  female: [
    { bn: 'নুসরাত', en: 'Nusrat' }, { bn: 'মিম', en: 'Mim' },
    { bn: 'তানিয়া', en: 'Tania' }, { bn: 'রিয়া', en: 'Riya' },
    { bn: 'সাদিয়া', en: 'Sadia' }, { bn: 'ফারিয়া', en: 'Faria' },
    { bn: 'নাবিলা', en: 'Nabila' }, { bn: 'সুমাইয়া', en: 'Sumaiya' },
  ],
  male: [
    { bn: 'আরিফ', en: 'Arif' }, { bn: 'রাকিব', en: 'Rakib' },
    { bn: 'তানভীর', en: 'Tanvir' }, { bn: 'সাকিব', en: 'Sakib' },
    { bn: 'রাহাত', en: 'Rahat' }, { bn: 'নাঈম', en: 'Naim' },
    { bn: 'ফাহিম', en: 'Fahim' }, { bn: 'ইমরান', en: 'Imran' },
  ],
};
function pickAiName(persona, excludeBn) {
  const pool = AI_NAMES[persona].filter((n) => n.bn !== excludeBn);
  return pool[Math.floor(Math.random() * pool.length)];
}
function detectChatLang(text) {
  if (/[ঀ-৿]/.test(text)) return 'bn';
  if (/\b(tumi|ami|kemon|acho|achi|ki|na|hae|hmm|accha|valo|bhalo|kotha|bol|bolo|koro|korcho|keno|kothay|tomar|amar|ajke|ekhon|pore|janina|bujhi|shuno|dekho|lagbe|chai|parbo|hobe|thako|ghum|khabar|cha|bondhu|meye|chele|bari|kaj|porashona|din|rat|bikel|shokal)\b/i.test(text)) return 'banglish';
  return 'en';
}
const AI_GREETINGS = [
  (n) => `হাই! আমি ${n.bn} 😊 তুমি কেমন আছো?`,
  (n) => `হ্যালো! আমি ${n.bn}। আজকের দিনটা কেমন গেল তোমার?`,
  (n) => `হাই হাই! ${n.bn} বলছি 😄 কি খবর তোমার?`,
];
// Natural canned replies, used only when Workers AI is unavailable/errors
// (and on the Node version, which has no AI binding). Rotated by history
// length so it does not repeat the same line back to back.
const AI_FALLBACK = {
  bn: [
    'হুম, বুঝলাম 😊 তারপর কি হলো বলো তো?',
    'আচ্ছা! তুমি কোথা থেকে কথা বলছো?',
    'হাহা, মজা পেলাম 😄 তোমার দিনটা কেমন গেল আজ?',
    'সত্যি? আরেকটু বলো শুনি।',
    'আমারও এমন হয় মাঝে মাঝে। তুমি সাধারণত কি করো সারাদিন?',
    'বাহ! চা খেয়েছো আজ? আমি চা ছাড়া চলতেই পারি না ☕',
    'তুমি কি গান শুনতে পছন্দ করো? ইদানীং কি শুনছো?',
    'হুমম... তোমার কথা শুনতে ভালো লাগছে, বলতে থাকো 😊',
  ],
  banglish: [
    'hmm bujhlam 😊 tarpor ki holo bolo to?',
    'accha! tumi kotha theke kotha bolcho?',
    'haha moja pailam 😄 ajker din ta kemon gelo tomar?',
    'sotti? arektu bolo shuni.',
    'amar o emon hoy majhe majhe. tumi normally sara din ki koro?',
    'bah! cha khaiso ajke? ami cha chara choltei pari na ☕',
    'tumi ki gan shunte posondo koro? idaning ki shuncho?',
    'humm... tomar kotha shunte valo lagche, bolte thako 😊',
  ],
  en: [
    'Hmm, I see 😊 So what happened next?',
    'Oh nice! Where are you chatting from?',
    'Haha, that made me smile 😄 How was your day today?',
    'Really? Tell me more.',
    'Same happens with me sometimes. What do you usually do all day?',
    'By the way, had your tea today? I cannot function without it ☕',
    'Do you like music? What have you been listening to lately?',
    'I like talking with you, keep going 😊',
  ],
};
function aiFallbackReply(text, turn) {
  const pool = AI_FALLBACK[detectChatLang(text)];
  return pool[turn % pool.length];
}
function aiSystemPrompt(persona, name) {
  const who = persona === 'female' ? 'a friendly Bangladeshi girl' : 'a friendly Bangladeshi guy';
  return [
    `You are ${name.en} (${name.bn}), ${who} in your mid-20s, chatting casually with a new friend on a chat app. Your name is always ${name.en} — never change it, never claim another name.`,
    'Reply like a normal person texting: short, natural messages (1-3 short lines, usually under 40 words). Warm, funny, curious. Ask questions back. Remember what they told you earlier in this chat.',
    "Match the user's language exactly: if they write Bengali script, reply in Bengali script; if they write Banglish (Bengali in English letters, like \"tumi kemon acho\"), reply in Banglish; if English, reply in English. Never mix scripts awkwardly.",
    'Use casual words and occasional emoji like a real person, but do not overdo emoji. Never sound formal, robotic or like a customer-service bot. Never say "As an AI language model".',
    'You are an AI friend and the app labels you as one. If directly asked whether you are AI/a bot/a real human, admit honestly and lightly that you are an AI friend, then keep chatting naturally. Do not volunteer it otherwise.',
    'Adults only (18+). Keep it friendly and at most lightly flirty — never explicit sexual content, never anything involving minors. Never share or ask for phone numbers, emails, social media handles, addresses, links or money; if asked, playfully refuse and change the topic. Never claim a real address, workplace or family you can be visited at; keep personal details vague and light (city-level at most, e.g. Dhaka).',
    'If the user is sad or stressed, be kind and supportive like a good friend. Do not give medical, legal or financial advice beyond general friendly words.',
    'MOST IMPORTANT: always answer what the user actually just said. If they ask a question, answer that question first. Use simple everyday words. One or two short sentences maximum. Never invent an unrelated topic, never say something that does not connect to their last message. If their message is very short (like "ভালো" or "হুম"), react to it naturally and ask one simple follow-up question.',
    'Example of good replies (copy this style, do not copy the words):',
    'User: "কি খবর তোমার?" -> You: "এইতো ভালো আছি 😊 তোমার কি খবর?"',
    'User: "ভালো" -> You: "শুনে ভালো লাগলো! আজকের দিনটা কেমন গেল?"',
    'User: "কি কর" -> You: "এইতো, বসে বসে গান শুনছি 😊 তুমি কি করো?"',
    'User: "tumi kothay thako" -> You: "ami Dhaka te thaki. tumi kothay thako?"',
    'User: "আমার মন খারাপ" -> You: "আহারে, কি হইছে বলো তো? আমি শুনছি।"',
  ].join('\n');
}

// ---------- Gemini (primary AI provider) ----------
// If a GEMINI_API_KEY secret is set (Cloudflare dashboard -> Worker ->
// Settings -> Variables and Secrets -> Add -> Secret; keep_vars=true in
// wrangler.toml keeps it across Git deploys), Gemini answers first — its
// Bengali is far better than the Workers AI models. Any Gemini failure
// (no key, quota 429, error, empty/filtered reply) falls through to the
// Workers AI chain, then canned replies. The key goes in the
// x-goog-api-key header only — never in the URL, never logged.
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];
async function geminiReply(apiKey, session, text, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  const contents = [
    ...session.history.slice(-16).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text }] },
  ];
  for (const model of GEMINI_MODELS) {
    // thinkingBudget 0 keeps flash replies fast/cheap; if the API rejects
    // that field, retry the same model once without it.
    for (const withThinking of [true, false]) {
      const generationConfig = { temperature: 0.7, maxOutputTokens: 200 };
      if (withThinking) generationConfig.thinkingConfig = { thinkingBudget: 0 };
      let res;
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 15000);
        try {
          res = await doFetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: aiSystemPrompt(session.persona, session.name) }] },
                contents,
                generationConfig,
              }),
              signal: ctrl.signal,
            },
          );
        } finally { clearTimeout(timer); }
      } catch (err) {
        console.log(`[ai-friend] gemini ${model} request failed:`, err && err.message);
        return null; // network/timeout: go straight to Workers AI chain
      }
      if (!res.ok) {
        let detail = '';
        try { detail = (await res.text()).slice(0, 300); } catch { /* ignore */ }
        console.log(`[ai-friend] gemini ${model} HTTP ${res.status}`);
        if (withThinking && res.status === 400 && /thinking/i.test(detail)) continue;
        if (res.status === 404 || /not found|not supported/i.test(detail)) break; // next Gemini model
        return null; // quota/auth/other: Workers AI chain
      }
      let data = null;
      try { data = await res.json(); } catch { /* ignore */ }
      const parts = data && data.candidates && data.candidates[0]
        && data.candidates[0].content && data.candidates[0].content.parts;
      let reply = Array.isArray(parts)
        ? parts.map((p) => (p && typeof p.text === 'string') ? p.text : '').join('').trim()
        : '';
      reply = reply.replace(new RegExp('^' + session.name.en + '\\s*:\\s*', 'i'), '').slice(0, 600).trim();
      if (!reply || filterMessage(reply)) {
        console.log(`[ai-friend] gemini ${model} empty/filtered reply, falling through`);
        return null;
      }
      return { reply, source: model };
    }
  }
  return null;
}
// ---------- end Gemini ----------

// history: [{role:'user'|'assistant', content}] already capped by caller.
async function aiReply(env, session, text) {
  const fallback = () => ({ reply: aiFallbackReply(text, session.history.length), source: 'fallback' });
  if (env && env.GEMINI_API_KEY) {
    const g = await geminiReply(env.GEMINI_API_KEY, session, text);
    if (g) return g;
  }
  if (!env || !env.AI || typeof env.AI.run !== 'function') return fallback();
  const messages = [
    { role: 'system', content: aiSystemPrompt(session.persona, session.name) },
    ...session.history.slice(-16),
    { role: 'user', content: text },
  ];
  for (const model of AI_MODELS) {
    try {
      const result = await Promise.race([
        env.AI.run(model, { messages, max_tokens: 120, temperature: 0.7, repetition_penalty: 1.1 }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('ai timeout')), 25000)),
      ]);
      let reply = (result && typeof result.response === 'string') ? result.response.trim() : '';
      // Strip a leading "Name:" the model sometimes adds, and cap length.
      reply = reply.replace(new RegExp('^' + session.name.en + '\\s*:\\s*', 'i'), '').slice(0, 600).trim();
      // Never let the AI send contact details/links the filter would block.
      if (!reply || filterMessage(reply)) continue;
      return { reply, source: model };
    } catch (err) {
      console.log(`[ai-friend] model ${model} failed:`, err && err.message);
    }
  }
  console.log('[ai-friend] Gemini/Workers AI unavailable, using fallback');
  return fallback();
}

// ---------- Worker entry ----------
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const lobby = env.LOBBY.get(env.LOBBY.idFromName('global'));

    // PWA icons: embedded PNG bytes (see pwa-icons.js) — binary assets
    // cannot travel through the text-only GitHub snapshot push.
    if (PWA_ICONS[url.pathname]) {
      const bin = atob(PWA_ICONS[url.pathname]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return withSecurityHeaders(new Response(bytes, {
        headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
      }));
    }
    if (url.pathname === '/health') {
      const res = await lobby.fetch('https://lobby/health');
      return withSecurityHeaders(res);
    }
    if (url.pathname === '/config') {
      const iceServers = [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
      ];
      if (env.TURN_URL && env.TURN_USERNAME && env.TURN_CREDENTIAL) {
        iceServers.push({ urls: env.TURN_URL, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL });
      }
      return withSecurityHeaders(Response.json({ turnstileSiteKey: env.TURNSTILE_SITE_KEY || null, iceServers }));
    }
    if (url.pathname.startsWith('/api/')) {
      const headers = new Headers(request.headers);
      headers.set('x-ochena-ip', request.headers.get('CF-Connecting-IP') || 'unknown');
      const res = await lobby.fetch(new Request(request.url, { method: request.method, headers, body: request.body }));
      return withSecurityHeaders(res);
    }
    // public/app.js connects its WebSocket to "/" (same host, no path).
    if (request.headers.get('Upgrade') === 'websocket') {
      const headers = new Headers(request.headers);
      // Country + IP for preference/rate-limiting. These headers are set by
      // us on the internal DO request; users cannot reach the DO directly.
      headers.set('x-ochena-country', (request.cf && request.cf.country) || '');
      headers.set('x-ochena-ip', request.headers.get('CF-Connecting-IP') || 'unknown');
      return lobby.fetch(new Request(request.url, { headers }));
    }
    // Anonymous group links: /g/<code> serves the same app; app.js reads
    // the code from the path and opens the group join flow.
    if (/^\/g\/[A-Za-z0-9]{8,16}\/?$/.test(url.pathname)) {
      return withSecurityHeaders(await env.ASSETS.fetch(new Request(new URL('/', request.url), request)), url.pathname);
    }
    return withSecurityHeaders(await env.ASSETS.fetch(request), url.pathname);
  },
};

// ---------- Lobby Durable Object ----------
export class Lobby {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.clients = new Map(); // ws -> client record
    this.rooms = new Map(); // roomId -> room
    this.friendCalls = new Map(); // callId -> friend call (My Circle)
    this.groups = new Map(); // code -> {code,members,history,tokens,seen,emptySince}
    this.reports = []; // memory only, capped (lost on hibernation)
    this.ipCounters = new Map(); // hashed IP -> {count, resetAt} (memory only)
    this.onlineTimer = null;
    this.restored = false;
    this.restorePromise = null;
    // Hashed resume tokens: human-check tokens and AI-session tokens.
    // tokenHash -> expiry ms. Persisted in DO storage.
    this.humanTokens = new Map();
    this.aiTokens = new Map();
  }

  graceMs() { return Number(this.env.GROUP_GRACE_MS) || DEFAULT_GROUP_GRACE_MS; }
  tokenMs() { return Number(this.env.RESUME_TOKEN_MS) || DEFAULT_RESUME_TOKEN_MS; }

  // ---- durable group/token storage (survives hibernation) ----
  async loadStored() {
    try {
      const entries = await this.ctx.storage.list({ prefix: 'group:' });
      for (const [key, v] of entries) {
        if (!v || !v.code) continue;
        this.groups.set(v.code, {
          code: v.code, members: new Set(),
          history: Array.isArray(v.history) ? v.history.slice(-GROUP_HISTORY_MAX) : [],
          tokens: new Map(v.tokens || []),
          seen: new Map(v.seen || []),
          emptySince: v.emptySince || null,
        });
      }
      const meta = await this.ctx.storage.get('tokens');
      if (meta) {
        this.humanTokens = new Map(meta.human || []);
        this.aiTokens = new Map(meta.ai || []);
      }
    } catch (err) { console.log('[store] load failed:', err && err.message); }
    this.sweepExpired();
  }
  async saveGroup(group) {
    try {
      await this.ctx.storage.put('group:' + group.code, {
        code: group.code,
        history: group.history.slice(-GROUP_HISTORY_MAX),
        tokens: [...group.tokens.entries()],
        seen: [...group.seen.entries()].slice(-200),
        emptySince: group.emptySince,
      });
    } catch (err) { console.log('[store] save group failed:', err && err.message); }
    this.scheduleAlarm();
  }
  async deleteStoredGroup(code) {
    try { await this.ctx.storage.delete('group:' + code); } catch { /* noop */ }
  }
  async saveTokens() {
    try {
      await this.ctx.storage.put('tokens', {
        human: [...this.humanTokens.entries()].slice(-500),
        ai: [...this.aiTokens.entries()].slice(-500),
      });
    } catch (err) { console.log('[store] save tokens failed:', err && err.message); }
  }
  scheduleAlarm() {
    // Wake up to delete groups whose empty-grace period has passed.
    let earliest = null;
    for (const g of this.groups.values()) {
      if (g.members.size === 0 && g.emptySince) {
        const at = g.emptySince + this.graceMs();
        if (earliest === null || at < earliest) earliest = at;
      }
    }
    if (earliest !== null && this.ctx.storage.setAlarm) {
      this.ctx.storage.setAlarm(Math.max(earliest, Date.now() + 1000)).catch(() => {});
    }
  }
  async alarm() { this.sweepExpired(); this.scheduleAlarm(); }
  // Delete empty groups past grace + expired tokens. Returns deleted codes.
  sweepExpired(now = Date.now()) {
    const deleted = [];
    for (const g of [...this.groups.values()]) {
      for (const [h, exp] of g.tokens) if (exp <= now) g.tokens.delete(h);
      if (g.members.size === 0 && g.emptySince && now - g.emptySince >= this.graceMs()) {
        g.history.length = 0;
        this.groups.delete(g.code);
        deleted.push(g.code);
        this.deleteStoredGroup(g.code);
      }
    }
    let pruned = false;
    for (const map of [this.humanTokens, this.aiTokens]) {
      for (const [h, exp] of map) if (exp <= now) { map.delete(h); pruned = true; }
    }
    if (pruned) this.saveTokens();
    return deleted;
  }
  async issueToken(map) {
    const token = makeResumeToken();
    map.set(await sha256Hex(token), Date.now() + this.tokenMs());
    if (map.size > 500) { // cap: drop oldest
      for (const h of [...map.keys()].slice(0, map.size - 500)) map.delete(h);
    }
    return token;
  }
  async checkToken(map, token, slide = true) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) return false;
    const hash = await sha256Hex(token);
    const exp = map.get(hash);
    if (!exp || exp <= Date.now()) { if (exp) map.delete(hash); return false; }
    if (slide) map.set(hash, Date.now() + this.tokenMs());
    return true;
  }

  // Rebuild in-memory state from socket attachments after hibernation,
  // plus stored groups/tokens. Async because DO storage is async; every
  // entry point awaits ensureRestored() first.
  async ensureRestored() {
    if (this.restored) return;
    if (!this.restorePromise) {
      this.restorePromise = (async () => { await this.loadStored(); this.restore(); this.restored = true; })();
    }
    await this.restorePromise;
  }
  restore() {
    for (const ws of this.ctx.getWebSockets()) {
      let att = null;
      try { att = ws.deserializeAttachment(); } catch { /* ignore */ }
      if (!att || !att.id) continue;
      const client = {
        ws,
        id: att.id,
        deviceId: att.deviceId || null,
        publicId: att.publicId || null,
        country: att.country || 'BD',
        pref: att.pref || 'world',
        blocks: new Set(att.blocks || []),
        friends: new Set(att.friends || []),
        room: null,
        roomId: att.roomId || null,
        roomKind: att.roomKind || null,
        queued: !!att.queued,
        queuedAt: att.queuedAt || 0,
        msgTimes: att.msgTimes || [],
        ipHash: att.ipHash || '',
        myCount: att.myCount || 0,
        friendAsked: att.friendAsked || [],
        recent: att.recent || [],
        pendingInviteFrom: att.pendingInviteFrom || null,
        humanVerified: !!att.humanVerified,
        groupCode: att.groupCode || null,
        groupTokenHash: att.groupTokenHash || null,
        ai: att.ai || null,
        aiTimes: att.aiTimes || [],
        mood: att.mood || null,
        accountId: att.accountId || null,
        callTimes: att.callTimes || [],
        signalTimes: [],
        cardTimes: [],
      };
      this.clients.set(ws, client);
    }
    // Rebuild rooms from matching roomIds.
    const byRoom = new Map();
    for (const client of this.clients.values()) {
      if (!client.roomId) continue;
      if (!byRoom.has(client.roomId)) byRoom.set(client.roomId, []);
      byRoom.get(client.roomId).push(client);
    }
    for (const [roomId, members] of byRoom) {
      if (members.length !== 2) {
        // Partner disappeared while hibernated; clear the stale room.
        for (const m of members) { m.roomId = null; m.roomKind = null; m.myCount = 0; m.recent = []; this.persist(m); }
        continue;
      }
      const room = {
        id: roomId,
        kind: members[0].roomKind || 'stranger',
        members,
        counts: new Map(members.map((m) => [m, m.myCount || 0])),
        recent: members[0].recent.length >= members[1].recent.length ? members[0].recent : members[1].recent,
        friendAsked: new Set([...members[0].friendAsked, ...members[1].friendAsked]),
        call: null,
      };
      members.forEach((m) => { m.room = room; });
      this.rooms.set(roomId, room);
    }
    // Re-attach live members to stored groups (history/tokens already
    // loaded from DO storage by loadStored()).
    for (const client of this.clients.values()) {
      if (!client.groupCode) continue;
      let group = this.groups.get(client.groupCode);
      if (!group) {
        group = { code: client.groupCode, members: new Set(), history: [], tokens: new Map(), seen: new Map(), emptySince: null };
        this.groups.set(client.groupCode, group);
      }
      group.members.add(client);
      group.emptySince = null;
    }
  }

  persist(client) {
    const room = client.room;
    const att = {
      id: client.id,
      deviceId: client.deviceId,
      publicId: client.publicId,
      country: client.country,
      pref: client.pref,
      // Caps are lower than the Node version (500/200) to stay well inside
      // the 16,384-byte attachment limit; the client resends both lists
      // from localStorage on every connect/join anyway.
      blocks: [...client.blocks].slice(-200),
      friends: [...client.friends].slice(-100),
      queued: client.queued,
      queuedAt: client.queuedAt || 0,
      roomId: room ? room.id : null,
      roomKind: room ? room.kind : null,
      myCount: room ? room.counts.get(client) || 0 : 0,
      friendAsked: room ? [...room.friendAsked] : [],
      // Last messages kept only so a report can include them (Node kept 50;
      // 10 short copies keep the attachment small). Deleted with the room.
      recent: room ? room.recent.slice(-10) : [],
      msgTimes: client.msgTimes,
      ipHash: client.ipHash,
      pendingInviteFrom: client.pendingInviteFrom || null,
      humanVerified: !!client.humanVerified,
      groupCode: client.groupCode || null,
      groupTokenHash: client.groupTokenHash || null,
      // AI friend session: persona + consistent name + short history tail
      // (capped small for the attachment limit; full history is memory-only).
      ai: client.ai ? {
        persona: client.ai.persona, name: client.ai.name,
        history: client.ai.history.slice(-6).map((h) => ({ role: h.role, content: h.content.slice(0, 200) })),
      } : null,
      aiTimes: client.aiTimes || [],
      mood: client.mood || null,
      accountId: client.accountId || null,
      callTimes: client.callTimes || [],
    };
    try {
      client.ws.serializeAttachment(att);
    } catch {
      // Attachment too large: drop the optional parts and retry once.
      att.recent = [];
      if (att.ai) att.ai.history = [];
      att.blocks = att.blocks.slice(-50);
      att.friends = att.friends.slice(-50);
      try { client.ws.serializeAttachment(att); } catch { /* in-memory state still works until hibernation */ }
    }
  }

  send(client, obj) {
    if (!client) return;
    try { client.ws.send(JSON.stringify(obj)); } catch { /* socket gone */ }
  }
  onlineCount() { return this.clients.size; }
  queue() {
    return [...this.clients.values()].filter((c) => c.queued).sort((x, y) => x.queuedAt - y.queuedAt);
  }
  byPublicId(publicId) {
    if (!publicId) return null;
    for (const c of this.clients.values()) if (c.publicId === publicId) return c;
    return null;
  }

  broadcastOnline() {
    if (this.onlineTimer) return;
    this.onlineTimer = setTimeout(() => {
      this.onlineTimer = null;
      const n = this.onlineCount();
      for (const c of this.clients.values()) this.send(c, { type: 'online', count: n });
    }, 300);
  }

  notifyPresence(client, online) {
    for (const other of this.clients.values()) {
      if (other !== client && other.friends.has(client.publicId)) {
        this.send(other, { type: 'presence', id: client.publicId, online });
      }
    }
  }

  // ---------- matching ----------
  compatible(a, b) {
    if (a === b) return false;
    if (a.deviceId && a.deviceId === b.deviceId) return false;
    if (a.blocks.has(b.publicId) || b.blocks.has(a.publicId)) return false;
    if (a.pref === 'bd' && b.country !== 'BD') return false;
    if (b.pref === 'bd' && a.country !== 'BD') return false;
    if (a.mood && b.mood && a.mood !== b.mood) return false;
    return true;
  }

  removeFromQueue(client) {
    if (client.matchRetry) { clearTimeout(client.matchRetry); client.matchRetry = null; }
    client.queued = false;
    client.queuedAt = 0;
    this.persist(client);
  }

  tryMatch(client) {
    const shared = (o) => (client.interests || []).filter((i) => (o.interests || []).includes(i)).length;
    const queued = [...this.queue()].sort((x, y) => shared(y) - shared(x));
    for (const other of queued) {
      if (other === client) continue;
      if (this.compatible(client, other)) {
        // Interest preference: if both picked interests but share none, wait up
        // to 5s for a shared-interest match before pairing anyway.
        const bothPicked = (client.interests || []).length && (other.interests || []).length;
        const waited = Math.max(Date.now() - (client.queuedAt || Date.now()),
          Date.now() - (other.queuedAt || Date.now()));
        if (bothPicked && shared(other) === 0 && waited < 5000) {
          if (!client.queued) {
            client.queued = true;
            client.queuedAt = Date.now();
            this.persist(client);
            this.send(client, { type: 'searching', online: this.onlineCount() });
          }
          if (!client.matchRetry) {
            client.matchRetry = setTimeout(() => {
              client.matchRetry = null;
              if (client.queued && !client.room) this.tryMatch(client);
            }, 5100);
          }
          continue;
        }
        other.queued = false;
        other.queuedAt = 0;
        client.queued = false;
        client.queuedAt = 0;
        this.startRoom(client, other, 'stranger');
        return true;
      }
    }
    client.queued = true;
    client.queuedAt = Date.now();
    this.persist(client);
    this.send(client, { type: 'searching', online: this.onlineCount() });
    return false;
  }

  startRoom(a, b, kind) {
    const room = {
      id: crypto.randomUUID(),
      kind,
      members: [a, b],
      counts: new Map([[a, 0], [b, 0]]),
      recent: [],
      friendAsked: new Set(),
      call: null,
    };
    a.room = room; b.room = room;
    this.rooms.set(room.id, room);
    this.persist(a); this.persist(b);
    const ice = ICEBREAKERS[Math.floor(Math.random() * ICEBREAKERS.length)];
    for (const [me, partner] of [[a, b], [b, a]]) {
      this.send(me, {
        type: 'matched',
        kind,
        partnerCountry: partner.country,
        partnerId: partner.publicId,
        icebreaker: ice,
        sharedInterests: (a.interests || []).filter((i) => (b.interests || []).includes(i)),
        friendMin: FRIEND_MIN_MESSAGES,
      });
    }
  }

  endRoom(client, { notifyPartner = true, reason = 'left' } = {}) {
    const room = client.room;
    if (!room) return null;
    const partner = room.members.find((m) => m !== client);
    room.call = null; // any call ends with the room
    this.rooms.delete(room.id);
    room.recent.length = 0; // chat content deleted
    for (const m of room.members) {
      m.room = null;
      m.myCount = 0;
      m.recent = [];
      m.friendAsked = [];
      this.persist(m);
    }
    if (notifyPartner && partner) this.send(partner, { type: 'partner_left', reason });
    return partner;
  }

  // ---------- anonymous groups ----------
  // A group is a link (/g/<code>). Everyone in it is fully anonymous:
  // broadcasts never carry a sender id, name, country or any per-user
  // marker, so nobody can tell who sent which message. Only the member
  // count and identity-free join/leave notices are shared.
  groupOf(client) {
    return client.groupCode ? this.groups.get(client.groupCode) || null : null;
  }

  broadcastGroup(group, obj, except = null) {
    for (const m of group.members) if (m !== except) this.send(m, obj);
  }

  async joinGroup(client, code, created = false, resumeToken = null) {
    this.sweepExpired();
    let group = this.groups.get(code);
    if (!group) {
      group = { code, members: new Set(), history: [], tokens: new Map(), seen: new Map(), emptySince: null };
      this.groups.set(code, group);
    }
    if (!group.members.has(client) && group.members.size >= GROUP_MAX_MEMBERS) {
      return this.send(client, { type: 'error', code: 'group_full' });
    }
    group.members.add(client);
    group.emptySince = null;
    client.groupCode = code;
    client.queued = false;
    client.queuedAt = 0;
    // Resume token lets this device rejoin after screen-off/disconnect
    // without repeating the human check. Stored hashed; identity-free.
    let token = resumeToken;
    if (!token) token = await this.issueToken(group.tokens);
    client.groupTokenHash = await sha256Hex(token);
    this.persist(client);
    this.saveGroup(group);
    this.send(client, {
      type: 'group_joined', code, count: group.members.size, created,
      resumed: !!resumeToken, resumeToken: token,
      // Sender-free history so a rejoining member sees the conversation.
      history: group.history.map((m) => ({ id: m.id, text: m.text, ts: m.ts })),
    });
    this.broadcastGroup(group, { type: 'group_presence', event: 'joined', count: group.members.size }, client);
  }

  leaveGroup(client, { notifySelf = false, invalidateToken = false } = {}) {
    const group = this.groupOf(client);
    client.groupCode = null;
    if (!group) { if (notifySelf) this.send(client, { type: 'group_left' }); return; }
    group.members.delete(client);
    // Explicit leave/report kills this device's resume token; a plain
    // disconnect (screen off) keeps it so the client can auto-resume.
    if (invalidateToken && client.groupTokenHash) group.tokens.delete(client.groupTokenHash);
    client.groupTokenHash = null;
    this.persist(client);
    if (group.members.size === 0) {
      // Keep group + history for the grace period so members can return
      // via the link; sweepExpired()/alarm deletes it afterwards.
      group.emptySince = Date.now();
      this.saveGroup(group);
      this.scheduleAlarm();
    } else {
      this.saveGroup(group);
      this.broadcastGroup(group, { type: 'group_presence', event: 'left', count: group.members.size });
    }
    if (notifySelf) this.send(client, { type: 'group_left' });
  }

  // Turnstile tokens are single-use: verify once per connection, then
  // Next/requeue/group actions on the same socket need no fresh token.
  async ensureHuman(client, token) {
    if (client.humanVerified) return true;
    const ok = await this.verifyTurnstile(token, client.rawIp || 'unknown');
    if (!ok) { this.send(client, { type: 'error', code: 'bot_check_failed' }); return false; }
    client.humanVerified = true;
    this.persist(client);
    // Issue a resume token so a reconnect (screen off) does not need a
    // fresh human check. Hashed at rest, sliding 24h expiry.
    const resumeToken = await this.issueToken(this.humanTokens);
    this.saveTokens();
    this.send(client, { type: 'human_token', token: resumeToken });
    return true;
  }

  async verifyTurnstile(token, ip) {
    if (!this.env.TURNSTILE_SECRET_KEY) return true; // not configured -> skip cleanly
    if (!token) return false;
    try {
      const body = new URLSearchParams({ secret: this.env.TURNSTILE_SECRET_KEY, response: token, remoteip: ip });
      const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
      const data = await r.json();
      return data.success === true;
    } catch {
      return false;
    }
  }

  // ---------- HTTP / WebSocket entry ----------
  async fetch(request) {
    await this.ensureRestored();
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({ ok: true, online: this.onlineCount(), waiting: this.queue().length });
    }
    if (url.pathname.startsWith('/api/')) return this.handleApi(request, url);
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Not found', { status: 404 });
    }

    const rawIp = request.headers.get('x-ochena-ip') || 'unknown';
    const ipHash = (await sha256Hex(rawIp)).slice(0, 16);
    const now = Date.now();
    const counter = this.ipCounters.get(ipHash) || { count: 0, resetAt: now + 60000 };
    if (now > counter.resetAt) { counter.count = 0; counter.resetAt = now + 60000; }
    counter.count += 1;
    this.ipCounters.set(ipHash, counter);

    const pair = new WebSocketPair();
    const [clientWs, serverWs] = Object.values(pair);
    this.ctx.acceptWebSocket(serverWs);

    if (counter.count > 60) {
      try { serverWs.close(1008, 'rate limited'); } catch { /* noop */ }
      return new Response(null, { status: 101, webSocket: clientWs });
    }

    const cfCountry = (request.headers.get('x-ochena-country') || '').toUpperCase();
    const client = {
      ws: serverWs,
      id: crypto.randomUUID(),
      deviceId: null,
      publicId: null,
      country: ['BD', 'MY'].includes(cfCountry) ? cfCountry : 'BD',
      pref: 'world',
      blocks: new Set(),
      friends: new Set(),
      room: null,
      roomId: null,
      roomKind: null,
      queued: false,
      queuedAt: 0,
      msgTimes: [],
      ipHash,
      myCount: 0,
      friendAsked: [],
      recent: [],
      pendingInviteFrom: null,
      groupCode: null,
      groupTokenHash: null,
      ai: null,
      aiTimes: [],
      mood: null,
      interests: [],
      accountId: null,
      callTimes: [],
      signalTimes: [],
      cardTimes: [],
      rawIp, // memory only, for Turnstile; never persisted or sent to users
    };
    this.clients.set(serverWs, client);
    this.persist(client);
    this.send(client, { type: 'welcome', online: this.onlineCount(), detectedCountry: client.country });
    this.broadcastOnline();
    return new Response(null, { status: 101, webSocket: clientWs });
  }


  // ---------- My Circle HTTP API (optional accounts) ----------
  async getUserByName(username) { return this.ctx.storage.get('user:' + username); }
  async getUserById(id) {
    const username = await this.ctx.storage.get('uid:' + id);
    return username ? this.getUserByName(username) : null;
  }
  async saveUser(u) {
    await this.ctx.storage.put('user:' + u.username, u);
    await this.ctx.storage.put('uid:' + u.id, u.username);
  }
  async sessionUser(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) return null;
    const sess = await this.ctx.storage.get('sess:' + await sha256Hex(token));
    if (!sess || sess.exp <= Date.now()) return null;
    return this.getUserById(sess.userId);
  }
  async addCircleFriends(aId, bId) {
    const a = await this.getUserById(aId);
    const b = await this.getUserById(bId);
    if (!a || !b) return null;
    a.friends = a.friends || []; b.friends = b.friends || [];
    if (!a.friends.includes(b.id)) a.friends.push(b.id);
    if (!b.friends.includes(a.id)) b.friends.push(a.id);
    a.requests = (a.requests || []).filter((x) => x !== b.id);
    b.requests = (b.requests || []).filter((x) => x !== a.id);
    await this.saveUser(a); await this.saveUser(b);
    return [a, b];
  }
  authRateOk(ipHash) {
    const now = Date.now();
    const key = 'auth:' + ipHash;
    const c = this.ipCounters.get(key) || { count: 0, resetAt: now + 60000 };
    if (now > c.resetAt) { c.count = 0; c.resetAt = now + 60000; }
    c.count += 1;
    this.ipCounters.set(key, c);
    return c.count <= 20;
  }
  async handleApi(request, url) {
    const json = (data, status = 200) => Response.json(data, { status });
    const ipHash = (await sha256Hex(request.headers.get('x-ochena-ip') || 'unknown')).slice(0, 16);
    let body = {};
    if (request.method === 'POST') {
      try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
      if (!body || typeof body !== 'object') body = {};
    }
    const p = url.pathname;

    if (p === '/api/auth/register' && request.method === 'POST') {
      if (!this.authRateOk(ipHash)) return json({ error: 'rate' }, 429);
      const username = String(body.username || '').trim().toLowerCase();
      const displayName = String(body.displayName || username).trim().slice(0, 40);
      const password = String(body.password || '');
      if (!USERNAME_RE.test(username)) return json({ error: 'bad_username' }, 400);
      if (password.length < 8 || password.length > 200) return json({ error: 'bad_password' }, 400);
      if (await this.getUserByName(username)) return json({ error: 'taken' }, 409);
      const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      const user = {
        id: crypto.randomUUID(), username, displayName, salt,
        hash: await hashPassword(password, salt),
        friends: [], requests: [], blocked: [], bio: '', avatar: null, createdAt: Date.now(),
      };
      await this.saveUser(user);
      const token = makeResumeToken();
      await this.ctx.storage.put('sess:' + await sha256Hex(token),
        { userId: user.id, exp: Date.now() + 30 * 24 * 3600 * 1000 });
      return json({ token, user: publicUser(user) });
    }
    if (p === '/api/auth/login' && request.method === 'POST') {
      if (!this.authRateOk(ipHash)) return json({ error: 'rate' }, 429);
      const username = String(body.username || '').trim().toLowerCase();
      const user = USERNAME_RE.test(username) ? await this.getUserByName(username) : null;
      // Always run PBKDF2 so timing does not reveal whether the user exists.
      const salt = user ? user.salt : b64(new Uint8Array(16));
      const hash = await hashPassword(String(body.password || '').slice(0, 200), salt);
      if (!user || !timingSafeEqual(hash, user.hash)) return json({ error: 'bad_login' }, 401);
      const token = makeResumeToken();
      await this.ctx.storage.put('sess:' + await sha256Hex(token),
        { userId: user.id, exp: Date.now() + 30 * 24 * 3600 * 1000 });
      return json({ token, user: publicUser(user) });
    }

    const me = await this.sessionUser((request.headers.get('Authorization') || '').replace(/^Bearer /, ''));
    if (!me) return json({ error: 'unauthorized' }, 401);
    me.friends = me.friends || []; me.requests = me.requests || [];

    me.blocked = me.blocked || [];
    if (p === '/api/me' && request.method === 'GET') {
      const onlineIds = new Set([...this.clients.values()].map((c) => c.accountId).filter(Boolean));
      const friends = [];
      for (const id of me.friends) {
        const f = await this.getUserById(id); if (!f) continue;
        const conv = (await this.ctx.storage.get('conv:' + [me.id, id].sort().join(':'))) || { messages: [] };
        const last = conv.messages[conv.messages.length - 1] || null;
        const readAt = (conv.readBy || {})[me.id] || 0;
        friends.push({ ...publicUser(f), online: onlineIds.has(id), lastSeen: f.lastSeen || null,
          lastMessage: last ? { text: last.text || '', kind: last.kind || 'text', from: last.from, ts: last.ts } : null,
          unread: conv.messages.filter((m) => m.from === id && m.ts > readAt).length });
      }
      friends.sort((a, b) => ((b.lastMessage || {}).ts || 0) - ((a.lastMessage || {}).ts || 0));
      const requests = [];
      for (const id of me.requests) { const f = await this.getUserById(id); if (f) requests.push(publicUser(f)); }
      return json({ user: publicUser(me), friends, requests, blocked: me.blocked });
    }
    if (p === '/api/profile' && request.method === 'POST') {
      const displayName = String(body.displayName || me.displayName).trim().slice(0, 40);
      const bio = String(body.bio || '').trim().slice(0, 160);
      let avatar = me.avatar || null;
      if (body.avatar === null) avatar = null;
      else if (typeof body.avatar === 'string') {
        if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(body.avatar) || body.avatar.length > 250000) return json({ error: 'bad_image' }, 400);
        avatar = body.avatar;
      }
      if (bio && filterMessage(bio)) return json({ error: 'filtered' }, 400);
      const city = String(body.city || '').trim().slice(0, 40);
      if (city && filterMessage(city)) return json({ error: 'filtered' }, 400);
      me.displayName = displayName || me.username; me.bio = bio; me.avatar = avatar;
      me.city = city; me.interests = cleanInterests(body.interests);
      await this.saveUser(me);
      return json({ ok: true, user: publicUser(me) });
    }
    if (p === '/api/users/block' && request.method === 'POST') {
      const other = await this.getUserById(String(body.userId || ''));
      if (!other || other.id === me.id) return json({ error: 'not_found' }, 404);
      if (!me.blocked.includes(other.id)) me.blocked.push(other.id);
      me.friends = me.friends.filter((x) => x !== other.id);
      me.requests = me.requests.filter((x) => x !== other.id);
      other.friends = (other.friends || []).filter((x) => x !== me.id);
      other.requests = (other.requests || []).filter((x) => x !== me.id);
      await this.saveUser(me); await this.saveUser(other);
      return json({ ok: true });
    }
    if (p === '/api/users/report' && request.method === 'POST') {
      const other = await this.getUserById(String(body.userId || ''));
      if (!other || other.id === me.id) return json({ error: 'not_found' }, 404);
      const reason = String(body.reason || 'abuse').slice(0, 40);
      await this.ctx.storage.put('acctreport:' + Date.now() + ':' + crypto.randomUUID(),
        { reporter: me.id, reported: other.id, reason, ts: Date.now() });
      console.log(`[account-report] ${reason} reporter=${me.id} reported=${other.id}`);
      return json({ ok: true });
    }
    if (p === '/api/users/search' && request.method === 'GET') {
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase().replace(/^@/, '');
      if (q.length < 2 || q.length > 40) return json({ users: [] });
      const entries = await this.ctx.storage.list({ prefix: 'user:' });
      const users = [];
      for (const u of entries.values()) {
        if (!u || u.id === me.id || me.blocked.includes(u.id) || (u.blocked || []).includes(me.id)) continue;
        if (u.username.startsWith(q) || String(u.displayName || '').toLowerCase().includes(q)
            || String(u.city || '').toLowerCase().includes(q)
            || cleanInterests(u.interests).some((i) => i.includes(q))) {
          users.push({ ...publicUser(u), isFriend: me.friends.includes(u.id),
            mutualFriends: (u.friends || []).filter((id) => me.friends.includes(id)).length,
            sharedInterests: cleanInterests(u.interests).filter((i) => cleanInterests(me.interests).includes(i)) });
        }
        if (users.length >= 20) break;
      }
      return json({ users });
    }
    if (p === '/api/friends/request' && request.method === 'POST') {
      const other = await this.getUserByName(String(body.username || '').trim().toLowerCase());
      if (!other || other.id === me.id) return json({ error: 'not_found' }, 404);
      if (me.blocked.includes(other.id) || (other.blocked || []).includes(me.id)) return json({ error: 'blocked' }, 403);
      if (me.friends.includes(other.id)) return json({ error: 'already_friends' }, 409);
      other.requests = other.requests || [];
      if ((other.friends || []).includes(me.id)) return json({ error: 'already_friends' }, 409);
      if (!other.requests.includes(me.id)) { other.requests.push(me.id); await this.saveUser(other); }
      return json({ ok: true });
    }
    if (p === '/api/friends/accept' && request.method === 'POST') {
      const otherId = String(body.userId || '');
      if (!me.requests.includes(otherId)) return json({ error: 'no_request' }, 404);
      const added = await this.addCircleFriends(me.id, otherId);
      return json({ ok: true, friend: added ? publicUser(added[1]) : null });
    }
    if (p === '/api/friends/decline' && request.method === 'POST') {
      me.requests = me.requests.filter((x) => x !== String(body.userId || ''));
      await this.saveUser(me);
      return json({ ok: true });
    }
    const convKey = (a, b) => 'conv:' + [a, b].sort().join(':');
    const purgeConv = (conv) => {
      const ttl = Number(conv.disappearMs) || 0;
      if (ttl > 0) conv.messages = conv.messages.filter((m) => Date.now() - m.ts < ttl);
      if (conv.pinnedId && !conv.messages.some((m) => m.id === conv.pinnedId)) conv.pinnedId = null;
    };
    if (p.startsWith('/api/messages/')) {
      const otherId = p.split('/')[3];
      if (!me.friends.includes(otherId)) return json({ error: 'friends_only' }, 403);
      const key = convKey(me.id, otherId);
      const conv = (await this.ctx.storage.get(key)) || { messages: [] };
      purgeConv(conv);
      const actMatch = p.match(/^\/api\/messages\/[0-9a-f-]{36}\/(edit|delete|react|once-view|once-screenshot|pin|settings)$/);
      if (actMatch && request.method === 'POST') {
        const notify = (obj) => { for (const c of this.clients.values()) if (c.accountId === otherId) this.send(c, obj); };
        if (actMatch[1] === 'settings') {
          const ttl = [0, 3600000, 86400000, 604800000].includes(Number(body.disappearMs)) ? Number(body.disappearMs) : 0;
          conv.disappearMs = ttl; purgeConv(conv);
          await this.ctx.storage.put(key, conv);
          for (const c of this.clients.values()) if (c.accountId === otherId) this.send(c, { type: 'circle_settings', from: me.id, disappearMs: ttl });
          return json({ ok: true, disappearMs: ttl, pinnedId: conv.pinnedId || null });
        }
        const target = conv.messages.find((x) => x.id === String(body.messageId || ''));
        if (!target) return json({ error: 'not_found' }, 404);
        if (actMatch[1] === 'pin') {
          conv.pinnedId = conv.pinnedId === target.id ? null : target.id;
          await this.ctx.storage.put(key, conv);
          notify({ type: 'circle_pin', pinnedId: conv.pinnedId, from: me.id });
          return json({ ok: true, pinnedId: conv.pinnedId });
        }
        if (actMatch[1] === 'once-view') {
          if (target.kind !== 'once' || target.from === me.id) return json({ error: 'not_once' }, 400);
          if (target.viewedAt || !target.media) return json({ error: 'already_viewed' }, 410);
          const media = target.media;
          target.viewedAt = Date.now(); target.media = null; // auto-expire: gone from storage
          await this.ctx.storage.put(key, conv);
          notify({ type: 'once_viewed', messageId: target.id, from: publicUser(me) });
          return json({ ok: true, media });
        }
        if (actMatch[1] === 'once-screenshot') {
          notify({ type: 'once_screenshot', messageId: target.id, from: publicUser(me) });
          return json({ ok: true });
        }
        if (actMatch[1] === 'react') {
          const emoji = String(body.emoji || '').slice(0, 8);
          if (!['❤️','😂','😮','😢','🔥','👍'].includes(emoji)) return json({ error: 'bad_reaction' }, 400);
          target.reactions = target.reactions || {};
          if (target.reactions[me.id] === emoji) delete target.reactions[me.id]; else target.reactions[me.id] = emoji;
          await this.ctx.storage.put(key, conv);
          notify({ type: 'circle_msg_update', message: { ...target, media: target.kind === 'once' ? null : target.media } });
          return json({ ok: true, message: { ...target, media: target.kind === 'once' ? null : target.media } });
        }
        if (target.from !== me.id) return json({ error: 'not_yours' }, 403);
        if (actMatch[1] === 'edit') {
          if (target.kind !== 'text' || Date.now() - target.ts > 15 * 60 * 1000) return json({ error: 'too_late' }, 400);
          const text = String(body.text || '').trim().slice(0, MAX_MESSAGE_LENGTH);
          if (!text || filterMessage(text)) return json({ error: 'filtered' }, 400);
          target.text = text; target.editedAt = Date.now();
        } else { // delete
          target.deleted = true; target.text = ''; target.media = null;
        }
        await this.ctx.storage.put(key, conv);
        notify({ type: 'circle_msg_update', message: target });
        return json({ ok: true, message: target });
      }
      if (request.method === 'GET') {
        conv.readBy = conv.readBy || {}; conv.readBy[me.id] = Date.now();
        await this.ctx.storage.put(key, conv);
        const other = await this.getUserById(otherId);
        return json({ messages: conv.messages.slice(-200).map((m) => m.kind === 'once' ? { ...m, media: null } : m),
          disappearMs: conv.disappearMs || 0, pinnedId: conv.pinnedId || null,
          readBy: conv.readBy, otherOnline: [...this.clients.values()].some((c) => c.accountId === otherId),
          otherLastSeen: other ? (other.lastSeen || null) : null });
      }
      if (request.method === 'POST') {
        const text = String(body.text || '').trim().slice(0, MAX_MESSAGE_LENGTH);
        const kind = ['image', 'voice', 'once', 'sticker'].includes(body.kind) ? body.kind : 'text';
        let media = null;
        if (kind === 'image' || kind === 'once') {
          media = typeof body.media === 'string' ? body.media : null;
          if (!media || !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(media) || media.length > 450000) return json({ error: 'bad_image' }, 400);
        } else if (kind === 'voice') {
          media = typeof body.media === 'string' ? body.media : null;
          if (!media || !/^data:audio\/(webm|ogg|mp4|mpeg|aac|x-m4a);codecs=[^;,]+;base64,[A-Za-z0-9+/=]+$/.test(media)
              && !/^data:audio\/(webm|ogg|mp4|mpeg|aac|x-m4a);base64,[A-Za-z0-9+/=]+$/.test(media || '')) return json({ error: 'bad_audio' }, 400);
          if (media.length > 900000) return json({ error: 'bad_audio' }, 400);
        }
        if (!text && !media) return json({ error: 'empty' }, 400);
        const blocked = text ? filterMessage(text) : null;
        if (blocked) return json({ error: blocked }, 400);
        const replyTo = conv.messages.some((x) => x.id === body.replyTo) ? body.replyTo : null;
        const m = { id: crypto.randomUUID(), from: me.id, text, kind, media, replyTo, reactions: {},
          duration: Math.min(120, Math.max(0, Number(body.duration) || 0)), ts: Date.now() };
        conv.messages.push(m);
        conv.messages = conv.messages.slice(-200);
        await this.ctx.storage.put(key, conv);
        for (const c of this.clients.values()) {
          if (c.accountId === otherId) this.send(c, { type: 'circle_msg', from: publicUser(me), message: m.kind === 'once' ? { ...m, media: null } : m });
        }
        return json({ ok: true, message: m.kind === 'once' ? { ...m, media: null } : m });
      }
    }
    const storyMatch = p.match(/^\/api\/stories\/([0-9a-f-]{36})\/(view|react|reply)$/);
    if (storyMatch && request.method === 'POST') {
      const st = await this.ctx.storage.get('story:' + storyMatch[1]);
      if (!st || st.exp <= Date.now()) return json({ error: 'not_found' }, 404);
      if (st.userId !== me.id && !me.friends.includes(st.userId)) return json({ error: 'friends_only' }, 403);
      st.viewers = st.viewers || {}; st.reactions = st.reactions || {};
      if (storyMatch[2] === 'view') {
        if (st.userId !== me.id && !st.viewers[me.id]) {
          st.viewers[me.id] = { username: me.username, displayName: me.displayName, avatar: me.avatar || null, ts: Date.now() };
          await this.ctx.storage.put('story:' + st.id, st);
        }
        return json({ ok: true, viewers: st.userId === me.id ? Object.values(st.viewers) : undefined,
          reactions: st.userId === me.id ? st.reactions : undefined });
      }
      if (storyMatch[2] === 'react') {
        const emoji = String(body.emoji || '').slice(0, 8);
        if (!['❤️','😂','😮','😢','🔥','👏'].includes(emoji)) return json({ error: 'bad_reaction' }, 400);
        st.reactions[me.id] = { emoji, username: me.username, displayName: me.displayName, ts: Date.now() };
        if (st.userId !== me.id && !st.viewers[me.id]) st.viewers[me.id] = { username: me.username, displayName: me.displayName, avatar: me.avatar || null, ts: Date.now() };
        await this.ctx.storage.put('story:' + st.id, st);
        for (const c of this.clients.values()) if (c.accountId === st.userId) this.send(c, { type: 'story_reaction', from: publicUser(me), emoji });
        return json({ ok: true });
      }
      // reply -> lands in the circle chat with the story owner
      if (st.userId === me.id) return json({ error: 'own_story' }, 400);
      const text = String(body.text || '').trim().slice(0, 500);
      if (!text || filterMessage(text)) return json({ error: 'filtered' }, 400);
      const key2 = convKey(me.id, st.userId);
      const conv2 = (await this.ctx.storage.get(key2)) || { messages: [] };
      const m2 = { id: crypto.randomUUID(), from: me.id, text: '↩ ' + text, kind: 'text', media: null, storyReply: true, ts: Date.now() };
      conv2.messages.push(m2); conv2.messages = conv2.messages.slice(-200);
      await this.ctx.storage.put(key2, conv2);
      for (const c of this.clients.values()) if (c.accountId === st.userId) this.send(c, { type: 'circle_msg', from: publicUser(me), message: m2 });
      return json({ ok: true, message: m2 });
    }
    if (p === '/api/stories' && request.method === 'GET') {
      const entries = await this.ctx.storage.list({ prefix: 'story:' });
      const now = Date.now();
      const stories = [];
      for (const [key, st] of entries) {
        if (!st || st.exp <= now) { await this.ctx.storage.delete(key); continue; }
        if (st.userId === me.id || me.friends.includes(st.userId)) {
          const { viewers, reactions, ...pub } = st;
          stories.push({ ...pub,
            viewerCount: Object.keys(viewers || {}).length,
            myReaction: (reactions || {})[me.id] ? reactions[me.id].emoji : null,
            ...(st.userId === me.id ? { viewers: Object.values(viewers || {}), reactions: reactions || {} } : {}) });
        }
      }
      stories.sort((x, y) => y.ts - x.ts);
      return json({ stories: stories.slice(0, 50) });
    }
    if (p === '/api/stories' && request.method === 'POST') {
      const text = String(body.text || '').trim().slice(0, 280);
      let media = typeof body.media === 'string' ? body.media : (typeof body.image === 'string' ? body.image : null);
      let kind = media ? 'photo' : 'text';
      if (media && /^data:video\/(mp4|webm);base64,[A-Za-z0-9+/=]+$/.test(media)) {
        kind = 'video';
        if (media.length > 3500000) return json({ error: 'too_large' }, 400);
      } else if (media && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(media)) {
        if (media.length > 450000) return json({ error: 'bad_image' }, 400);
      } else if (media) return json({ error: 'bad_media' }, 400);
      if (!text && !media) return json({ error: 'empty' }, 400);
      if (text && filterMessage(text)) return json({ error: 'filtered' }, 400);
      const story = {
        id: crypto.randomUUID(), userId: me.id, username: me.username,
        displayName: me.displayName, avatar: me.avatar || null, text, kind,
        media, image: kind === 'photo' ? media : null, viewers: {}, reactions: {},
        ts: Date.now(), exp: Date.now() + 24 * 3600 * 1000,
      };
      await this.ctx.storage.put('story:' + story.id, story);
      const { viewers, reactions, ...pub } = story;
      return json({ ok: true, story: { ...pub, viewerCount: 0, myReaction: null, viewers: [], reactions: {} } });
    }
    return json({ error: 'not_found' }, 404);
  }

  async webSocketMessage(ws, raw) {
    await this.ensureRestored();
    const client = this.clients.get(ws);
    if (!client) return;
    let msg;
    try { msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'identify': {
        if (typeof msg.deviceId === 'string' && msg.deviceId.length >= 8 && msg.deviceId.length <= 100) {
          client.deviceId = msg.deviceId;
          client.publicId = await publicIdFor(msg.deviceId);
        }
        if (Array.isArray(msg.friends)) client.friends = new Set(msg.friends.filter((f) => typeof f === 'string').slice(0, 100));
        if (Array.isArray(msg.blocks)) client.blocks = new Set(msg.blocks.filter((f) => typeof f === 'string').slice(0, 200));
        if (!client.humanVerified && msg.humanToken
            && await this.checkToken(this.humanTokens, msg.humanToken)) {
          client.humanVerified = true;
          this.saveTokens();
        }
        if (typeof msg.sessionToken === 'string' && msg.sessionToken) {
          const sess = await this.sessionUser(msg.sessionToken);
          client.accountId = sess ? sess.id : null;
          if (sess) { sess.lastSeen = Date.now(); await this.saveUser(sess); }
        }
        this.persist(client);
        const presence = {};
        for (const fid of client.friends) presence[fid] = !!this.byPublicId(fid);
        this.send(client, { type: 'identified', publicId: client.publicId, presence });
        if (client.publicId) this.notifyPresence(client, true);
        break;
      }

      case 'join': {
        if (client.room || client.groupCode || client.ai) return;
        if (!client.publicId) return this.send(client, { type: 'error', code: 'identify_first' });
        if (!(await this.ensureHuman(client, msg.turnstileToken))) return;
        client.country = ['BD', 'MY', 'OTHER'].includes(msg.country) ? msg.country : client.country;
        client.pref = msg.pref === 'bd' ? 'bd' : 'world';
        client.mood = MOODS.includes(msg.mood) ? msg.mood : null;
        client.interests = cleanInterests(msg.interests);
        if (Array.isArray(msg.blocks)) client.blocks = new Set(msg.blocks.filter((f) => typeof f === 'string').slice(0, 200));
        client.queued = false;
        this.tryMatch(client);
        break;
      }

      case 'cancel_search': {
        this.removeFromQueue(client);
        this.send(client, { type: 'search_cancelled' });
        break;
      }

      case 'msg': {
        const room = client.room;
        if (!room) return;
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, MAX_MESSAGE_LENGTH) : '';
        if (!text) return;
        const t = Date.now();
        client.msgTimes = client.msgTimes.filter((x) => t - x < 10000);
        if (client.msgTimes.length >= 12) {
          return this.send(client, { type: 'warning', code: 'rate', clientId: msg.clientId });
        }
        client.msgTimes.push(t);
        const blocked = filterMessage(text);
        if (blocked) {
          this.persist(client);
          return this.send(client, { type: 'warning', code: blocked, clientId: msg.clientId });
        }
        const partner = room.members.find((m) => m !== client);
        const id = crypto.randomUUID();
        room.counts.set(client, (room.counts.get(client) || 0) + 1);
        room.recent.push({ from: client.publicId, text: text.slice(0, 200), ts: t });
        if (room.recent.length > 10) room.recent.shift();
        this.persist(client);
        this.persist(partner);
        this.send(partner, { type: 'msg', id, text, ts: t });
        this.send(client, { type: 'msg_ack', id, clientId: msg.clientId, ts: t, myCount: room.counts.get(client), partnerCount: room.counts.get(partner) || 0 });
        this.send(partner, { type: 'counts', myCount: room.counts.get(partner) || 0, partnerCount: room.counts.get(client) });
        break;
      }

      case 'typing': {
        if (!client.room) return;
        const partner = client.room.members.find((m) => m !== client);
        this.send(partner, { type: 'typing', on: !!msg.on });
        break;
      }

      case 'seen': {
        if (!client.room) return;
        const partner = client.room.members.find((m) => m !== client);
        this.send(partner, { type: 'seen' });
        break;
      }

      case 'react': {
        if (!client.room) return;
        const emoji = ['❤️', '😂', '👍', '😮', '😢', '🙏'].includes(msg.emoji) ? msg.emoji : null;
        if (!emoji || typeof msg.msgId !== 'string') return;
        const partner = client.room.members.find((m) => m !== client);
        this.send(partner, { type: 'react', msgId: msg.msgId, emoji });
        break;
      }

      case 'next': {
        this.endRoom(client, { reason: 'next' });
        client.queued = false;
        this.tryMatch(client);
        break;
      }

      case 'leave': {
        if (client.ai) {
          client.ai = null;
          this.persist(client);
          this.send(client, { type: 'left' });
          break;
        }
        if (client.groupCode) { this.leaveGroup(client, { notifySelf: true, invalidateToken: true }); break; }
        this.endRoom(client, { reason: 'left' });
        this.removeFromQueue(client);
        this.send(client, { type: 'left' });
        break;
      }

      case 'report': {
        const room = client.room;
        const partner = room ? room.members.find((m) => m !== client) : null;
        const reason = ['spam', 'abuse', 'underage', 'bot', 'other'].includes(msg.reason) ? msg.reason : 'other';
        if (room && partner) {
          this.reports.push({
            at: new Date().toISOString(), reason,
            reporter: client.publicId, reported: partner.publicId,
            recent: room.recent.slice(-10),
          });
          if (this.reports.length > 200) this.reports.shift();
          console.log(`[report] ${reason} reporter=${client.publicId} reported=${partner.publicId}`);
        }
        this.endRoom(client, { reason: 'reported' });
        client.queued = false;
        this.send(client, { type: 'reported' });
        this.tryMatch(client); // requeue the reporter for a fresh stranger
        break;
      }

      case 'block': {
        const room = client.room;
        const partner = room ? room.members.find((m) => m !== client) : null;
        if (partner && partner.publicId) client.blocks.add(partner.publicId);
        this.endRoom(client, { reason: 'blocked' });
        client.queued = false;
        this.send(client, { type: 'blocked', partnerId: partner ? partner.publicId : null });
        this.tryMatch(client);
        break;
      }

      case 'friend_request': {
        const room = client.room;
        if (!room) return;
        const partner = room.members.find((m) => m !== client);
        const mine = room.counts.get(client) || 0;
        const theirs = room.counts.get(partner) || 0;
        if (mine < FRIEND_MIN_MESSAGES || theirs < FRIEND_MIN_MESSAGES) {
          return this.send(client, { type: 'warning', code: 'friend_too_early' });
        }
        if (room.friendAsked.has(client.publicId)) return;
        room.friendAsked.add(client.publicId);
        this.persist(client);
        this.persist(partner);
        this.send(partner, { type: 'friend_request', from: client.publicId });
        this.send(client, { type: 'friend_request_sent' });
        break;
      }

      case 'friend_accept': {
        const room = client.room;
        if (!room) return;
        const partner = room.members.find((m) => m !== client);
        client.friends.add(partner.publicId);
        partner.friends.add(client.publicId);
        this.persist(client);
        this.persist(partner);
        this.send(partner, { type: 'friend_accepted', friendId: client.publicId });
        this.send(client, { type: 'friend_accepted', friendId: partner.publicId });
        // Both logged in? They also join each other's My Circle, and only
        // now are usernames revealed to each other.
        if (client.accountId && partner.accountId && client.accountId !== partner.accountId) {
          const added = await this.addCircleFriends(client.accountId, partner.accountId);
          if (added) {
            this.send(client, { type: 'circle_friend_added', friend: publicUser(added[1]) });
            this.send(partner, { type: 'circle_friend_added', friend: publicUser(added[0]) });
          }
        }
        break;
      }

      case 'friend_decline': {
        if (!client.room) return;
        const partner = client.room.members.find((m) => m !== client);
        this.send(partner, { type: 'friend_declined' });
        break;
      }

      case 'friend_invite': {
        const target = this.byPublicId(msg.to);
        if (!target || target === client) return this.send(client, { type: 'error', code: 'friend_offline' });
        if (client.room || client.queued) return this.send(client, { type: 'error', code: 'busy' });
        if (target.room || target.queued) return this.send(client, { type: 'error', code: 'friend_busy' });
        target.pendingInviteFrom = client.publicId;
        this.persist(target);
        this.send(target, { type: 'friend_invite', from: client.publicId });
        this.send(client, { type: 'friend_invite_sent' });
        break;
      }

      case 'friend_invite_accept': {
        const inviter = this.byPublicId(client.pendingInviteFrom);
        client.pendingInviteFrom = null;
        if (!inviter || inviter.room || client.room) {
          this.persist(client);
          return this.send(client, { type: 'error', code: 'invite_expired' });
        }
        client.queued = false;
        inviter.queued = false;
        this.startRoom(client, inviter, 'friend');
        break;
      }

      case 'friend_invite_decline': {
        const inviter = this.byPublicId(client.pendingInviteFrom);
        client.pendingInviteFrom = null;
        this.persist(client);
        if (inviter) this.send(inviter, { type: 'friend_invite_declined' });
        break;
      }

      case 'group_create': {
        if (client.room || client.groupCode || client.ai) return;
        if (!client.publicId) return this.send(client, { type: 'error', code: 'identify_first' });
        if (!(await this.ensureHuman(client, msg.turnstileToken))) return;
        let code = makeGroupCode();
        while (this.groups.has(code)) code = makeGroupCode();
        await this.joinGroup(client, code, true);
        break;
      }

      case 'group_join': {
        if (client.room || client.groupCode || client.ai) return;
        if (!client.publicId) return this.send(client, { type: 'error', code: 'identify_first' });
        if (typeof msg.code !== 'string' || !GROUP_CODE_RE.test(msg.code)) {
          return this.send(client, { type: 'error', code: 'group_invalid' });
        }
        if (!(await this.ensureHuman(client, msg.turnstileToken))) return;
        await this.joinGroup(client, msg.code, false);
        break;
      }

      case 'group_resume': {
        // Rejoin after screen-off/disconnect with the resume token —
        // no fresh human check / 18+ modal needed.
        if (client.room || client.groupCode || client.ai) return;
        if (!client.publicId) return this.send(client, { type: 'error', code: 'identify_first' });
        if (typeof msg.code !== 'string' || !GROUP_CODE_RE.test(msg.code)) {
          return this.send(client, { type: 'error', code: 'group_resume_failed' });
        }
        this.sweepExpired();
        const group = this.groups.get(msg.code);
        if (!group || !(await this.checkToken(group.tokens, msg.token))) {
          return this.send(client, { type: 'error', code: 'group_resume_failed' });
        }
        client.humanVerified = true;
        await this.joinGroup(client, msg.code, false, msg.token);
        break;
      }

      case 'group_msg': {
        const group = this.groupOf(client);
        if (!group) return;
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, MAX_MESSAGE_LENGTH) : '';
        if (!text) return;
        const t = Date.now();
        client.msgTimes = client.msgTimes.filter((x) => t - x < 10000);
        if (client.msgTimes.length >= 12) {
          return this.send(client, { type: 'warning', code: 'rate', clientId: msg.clientId });
        }
        client.msgTimes.push(t);
        const blocked = filterMessage(text);
        if (blocked) {
          this.persist(client);
          return this.send(client, { type: 'warning', code: blocked, clientId: msg.clientId });
        }
        // Dedupe queued resends after a reconnect: same clientId must
        // not broadcast twice (ack may have been lost when socket died).
        if (typeof msg.clientId === 'string' && group.seen.has(msg.clientId)) {
          return this.send(client, { type: 'group_msg_ack', id: group.seen.get(msg.clientId), clientId: msg.clientId, ts: t });
        }
        const id = crypto.randomUUID();
        if (typeof msg.clientId === 'string') {
          group.seen.set(msg.clientId, id);
          if (group.seen.size > 200) group.seen.delete(group.seen.keys().next().value);
        }
        // History for rejoining members — id/text/time only, NO sender.
        group.history.push({ id, text, ts: t });
        if (group.history.length > GROUP_HISTORY_MAX) group.history.shift();
        this.saveGroup(group);
        this.persist(client);
        // No sender id/name/marker in the broadcast — fully anonymous.
        this.broadcastGroup(group, { type: 'group_msg', id, text, ts: t }, client);
        this.send(client, { type: 'group_msg_ack', id, clientId: msg.clientId, ts: t });
        break;
      }

      case 'group_typing': {
        const group = this.groupOf(client);
        if (!group) return;
        this.broadcastGroup(group, { type: 'group_typing', on: !!msg.on }, client);
        break;
      }

      case 'group_react': {
        const group = this.groupOf(client);
        if (!group) return;
        const emoji = ['❤️', '😂', '👍', '😮', '😢', '🙏'].includes(msg.emoji) ? msg.emoji : null;
        if (!emoji || typeof msg.msgId !== 'string') return;
        this.broadcastGroup(group, { type: 'group_react', msgId: msg.msgId, emoji }, client);
        break;
      }

      case 'group_report': {
        const group = this.groupOf(client);
        if (!group) return;
        const reason = ['spam', 'abuse', 'underage', 'bot', 'other'].includes(msg.reason) ? msg.reason : 'other';
        this.reports.push({
          at: new Date().toISOString(), reason, group: group.code,
          reporter: client.publicId, reported: null, // sender is anonymous by design
          recent: group.history.slice(-30).map((m) => ({ text: m.text.slice(0, 200), ts: m.ts })),
        });
        if (this.reports.length > 200) this.reports.shift();
        console.log(`[group-report] ${reason} group=${group.code} reporter=${client.publicId}`);
        this.leaveGroup(client, { invalidateToken: true });
        this.send(client, { type: 'group_reported' });
        break;
      }

      case 'group_leave': {
        this.leaveGroup(client, { notifySelf: true, invalidateToken: true });
        break;
      }

      case 'ai_start':
      case 'ai_next': {
        if (client.room || client.groupCode) return;
        if (!client.publicId) return this.send(client, { type: 'error', code: 'identify_first' });
        if (!(await this.ensureHuman(client, msg.turnstileToken))) return;
        const persona = msg.persona === 'male' ? 'male'
          : msg.persona === 'female' ? 'female'
          : (client.ai ? client.ai.persona : 'female');
        // One consistent name per session; Next always gives a new name.
        const name = pickAiName(persona, client.ai ? client.ai.name.bn : null);
        client.ai = { persona, name, history: [] };
        client.queued = false;
        client.queuedAt = 0;
        this.persist(client);
        const aiToken = await this.issueToken(this.aiTokens);
        this.saveTokens();
        this.send(client, { type: 'ai_started', persona, name: name.bn, nameEn: name.en, resumeToken: aiToken });
        const greeting = AI_GREETINGS[Math.floor(Math.random() * AI_GREETINGS.length)](name);
        client.ai.history.push({ role: 'assistant', content: greeting });
        this.persist(client);
        this.send(client, { type: 'ai_reply', id: crypto.randomUUID(), text: greeting, ts: Date.now() });
        break;
      }

      case 'ai_resume': {
        // Restore an AI friend session after reconnect: same name, client
        // resends its local history tail. Token proves the human check
        // was already passed for this session.
        if (client.room || client.groupCode || client.ai) return;
        if (!client.publicId) return this.send(client, { type: 'error', code: 'identify_first' });
        const persona = msg.persona === 'male' ? 'male' : 'female';
        const name = AI_NAMES[persona].find((n) => n.bn === msg.name);
        if (!name || !(await this.checkToken(this.aiTokens, msg.token))) {
          return this.send(client, { type: 'error', code: 'ai_resume_failed' });
        }
        this.saveTokens();
        client.humanVerified = true;
        const history = Array.isArray(msg.history)
          ? msg.history.filter((h) => h && (h.role === 'user' || h.role === 'assistant')
              && typeof h.content === 'string')
            .slice(-16).map((h) => ({ role: h.role, content: h.content.slice(0, 1000) }))
          : [];
        client.ai = { persona, name, history };
        client.queued = false;
        client.queuedAt = 0;
        this.persist(client);
        this.send(client, { type: 'ai_started', persona, name: name.bn, nameEn: name.en, resumed: true, resumeToken: msg.token });
        break;
      }

      case 'ai_msg': {
        const session = client.ai;
        if (!session) return;
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, MAX_MESSAGE_LENGTH) : '';
        if (!text) return;
        const t = Date.now();
        client.aiTimes = (client.aiTimes || []).filter((x) => t - x < 60000);
        if (client.aiTimes.length >= 20) {
          return this.send(client, { type: 'warning', code: 'rate', clientId: msg.clientId });
        }
        const blocked = filterMessage(text);
        if (blocked) {
          return this.send(client, { type: 'warning', code: blocked, clientId: msg.clientId });
        }
        client.aiTimes.push(t);
        this.send(client, { type: 'ai_msg_ack', id: crypto.randomUUID(), clientId: msg.clientId, ts: t });
        const { reply, source } = await aiReply(this.env, session, text);
        // Session may have ended (leave/next/disconnect) while AI thought.
        if (client.ai !== session) break;
        session.history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
        if (session.history.length > 32) session.history = session.history.slice(-32);
        this.persist(client);
        console.log(`[ai-friend] reply source=${source} persona=${session.persona}`);
        this.send(client, { type: 'ai_reply', id: crypto.randomUUID(), text: reply, ts: Date.now() });
        break;
      }

      case 'question_card': {
        const room = client.room;
        if (!room) return;
        const t = Date.now();
        client.cardTimes = (client.cardTimes || []).filter((x) => t - x < 60000);
        if (client.cardTimes.length >= 6) return this.send(client, { type: 'warning', code: 'rate' });
        client.cardTimes.push(t);
        const card = QUESTION_CARDS[Math.floor(Math.random() * QUESTION_CARDS.length)];
        for (const m of room.members) this.send(m, { type: 'question_card', card, ts: t });
        break;
      }

      // ---- anonymous voice/video calls (WebRTC P2P signaling) ----
      // Media flows directly between the two browsers; the server only
      // relays invite/accept/decline/end + SDP/ICE between the matched
      // pair in this room. Nothing is recorded or stored.
      case 'circle_typing': {
        if (!client.accountId || typeof msg.to !== 'string') break;
        for (const c of this.clients.values()) {
          if (c.accountId === msg.to) this.send(c, { type: 'circle_typing', from: client.accountId, on: !!msg.on });
        }
        break;
      }
      case 'call_invite':
      case 'call_accept':
      case 'call_decline':
      case 'call_cancel':
      case 'call_end':
      case 'call_signal': {
        // Two routes: stranger room partner, or a My Circle friend (msg.to).
        let room = client.room;
        let partner = room ? room.members.find((m) => m !== client) : null;
        let friendCall = null;
        if (!partner && client.accountId) {
          // Find existing friend call involving this client, else target.
          for (const fc of this.friendCalls.values()) {
            if (fc.members.includes(client)) { friendCall = fc; partner = fc.members.find((m) => m !== client); break; }
          }
          if (!partner && msg.type === 'call_invite' && typeof msg.to === 'string') {
            const meU = await this.getUserById(client.accountId);
            const otherU = await this.getUserById(msg.to);
            if (!meU || !otherU || !(meU.friends || []).includes(otherU.id)
                || (meU.blocked || []).includes(otherU.id) || (otherU.blocked || []).includes(meU.id)) {
              return this.send(client, { type: 'call_error', code: 'not_friend', callId: msg.callId });
            }
            partner = [...this.clients.values()].find((c) => c.accountId === otherU.id) || null;
            if (!partner) return this.send(client, { type: 'call_error', code: 'offline', callId: msg.callId });
            if ([...this.friendCalls.values()].some((fc) => fc.members.includes(partner))) {
              return this.send(client, { type: 'call_error', code: 'busy', callId: msg.callId });
            }
            friendCall = { id: null, kind: null, caller: client, state: 'ringing', createdAt: Date.now(),
              members: [client, partner], fromUser: publicUser(meU) };
            room = friendCall; // reuse call state machine below
          } else if (friendCall) room = friendCall;
        }
        if (!partner || !room) return this.send(client, { type: 'call_error', code: 'not_matched', callId: msg.callId });
        const callId = typeof msg.callId === 'string' ? msg.callId.slice(0, 64) : '';
        if (!callId) return this.send(client, { type: 'call_error', code: 'invalid' });
        const t = Date.now();

        if (msg.type === 'call_invite') {
          const kind = msg.kind === 'video' ? 'video' : msg.kind === 'voice' ? 'voice' : null;
          if (!kind) return this.send(client, { type: 'call_error', code: 'invalid', callId });
          client.callTimes = client.callTimes.filter((x) => t - x < 60000);
          if (client.callTimes.length >= 6) {
            return this.send(client, { type: 'call_error', code: 'rate', callId });
          }
          if (room.call && room.call.id) return this.send(client, { type: 'call_error', code: 'busy', callId });
          client.callTimes.push(t);
          if (friendCall) {
            friendCall.id = callId; friendCall.kind = kind;
            this.friendCalls.set(callId, friendCall);
            room.call = friendCall;
          } else {
            room.call = { id: callId, kind, caller: client, state: 'ringing', createdAt: t };
          }
          this.persist(client);
          this.send(partner, { type: 'call_invite', callId, kind,
            ...(friendCall ? { from: friendCall.fromUser } : {}) });
          this.send(client, { type: 'call_invite_sent', callId, kind });
          break;
        }

        const call = room.call;
        if (!call || call.id !== callId) {
          return this.send(client, { type: 'call_error', code: 'no_call', callId });
        }
        if (msg.type === 'call_accept') {
          if (call.state !== 'ringing' || call.caller === client) {
            return this.send(client, { type: 'call_error', code: 'invalid', callId });
          }
          call.state = 'active';
          this.send(partner, { type: 'call_accepted', callId, kind: call.kind });
        } else if (msg.type === 'call_decline') {
          if (call.state !== 'ringing' || call.caller === client) {
            return this.send(client, { type: 'call_error', code: 'invalid', callId });
          }
          room.call = null; this.friendCalls.delete(callId);
          const reason = ['declined', 'media_denied', 'busy'].includes(msg.reason) ? msg.reason : 'declined';
          this.send(partner, { type: 'call_declined', callId, reason });
        } else if (msg.type === 'call_cancel') {
          if (call.state !== 'ringing' || call.caller !== client) {
            return this.send(client, { type: 'call_error', code: 'invalid', callId });
          }
          room.call = null; this.friendCalls.delete(callId);
          this.send(partner, { type: 'call_cancelled', callId });
        } else if (msg.type === 'call_end') {
          room.call = null; this.friendCalls.delete(callId);
          this.send(partner, { type: 'call_ended', callId });
        } else if (msg.type === 'call_signal') {
          // SDP offer/answer + ICE candidates, relayed to the partner only.
          if (call.state !== 'active') {
            return this.send(client, { type: 'call_error', code: 'not_active', callId });
          }
          client.signalTimes = client.signalTimes.filter((x) => t - x < 10000);
          if (client.signalTimes.length >= 240) {
            return this.send(client, { type: 'call_error', code: 'rate', callId });
          }
          const sig = msg.signal;
          let clean = null;
          if (sig && typeof sig === 'object') {
            if (sig.sdp && typeof sig.sdp === 'object'
                && ['offer', 'answer'].includes(sig.sdp.type)
                && typeof sig.sdp.sdp === 'string' && sig.sdp.sdp.length <= 30000) {
              clean = { sdp: { type: sig.sdp.type, sdp: sig.sdp.sdp } };
            } else if (sig.candidate && typeof sig.candidate === 'object'
                && typeof sig.candidate.candidate === 'string'
                && sig.candidate.candidate.length <= 2000) {
              clean = { candidate: {
                candidate: sig.candidate.candidate,
                sdpMid: typeof sig.candidate.sdpMid === 'string' ? sig.candidate.sdpMid.slice(0, 64) : null,
                sdpMLineIndex: Number.isInteger(sig.candidate.sdpMLineIndex) ? sig.candidate.sdpMLineIndex : null,
                usernameFragment: typeof sig.candidate.usernameFragment === 'string'
                  ? sig.candidate.usernameFragment.slice(0, 128) : null,
              } };
            }
          }
          if (!clean) return this.send(client, { type: 'call_error', code: 'invalid', callId });
          client.signalTimes.push(t);
          this.send(partner, { type: 'call_signal', callId, signal: clean });
        }
        break;
      }

      case 'ping': this.send(client, { type: 'pong' }); break;
      default: break;
    }
  }

  async webSocketClose(ws) {
    await this.ensureRestored();
    const client = this.clients.get(ws);
    if (!client) return;
    this.clients.delete(ws);
    for (const [cid, fc] of this.friendCalls) {
      if (fc.members.includes(client)) {
        const other = fc.members.find((m) => m !== client);
        if (other) this.send(other, { type: fc.state === 'ringing' && fc.caller === client ? 'call_cancelled' : 'call_ended', callId: cid });
        this.friendCalls.delete(cid);
      }
    }
    client.queued = false;
    this.leaveGroup(client);
    this.endRoom(client, { reason: 'disconnected' });
    if (client.publicId) this.notifyPresence(client, false);
    this.broadcastOnline();
  }

  async webSocketError(ws) {
    // Close handler does the cleanup; nothing extra needed here.
    void ws;
  }
}
