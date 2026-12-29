'use strict';
/* অচেনা · Ochena — client. No accounts, no trackers.
   Device ID, friends, blocks and settings live only in this browser. */

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
// Session token also kept in memory: some browsers (e.g. DuckDuckGo)
// block localStorage, which would lose the token right after signup
// and bounce the user back to the auth form.
let sessionToken = store.get('ochena_session', null);
function setSession(t){ sessionToken = t || null; store.set('ochena_session', sessionToken); }

// Clean line icons (Lucide-style paths) — UI uses SVG, never emoji.
const ICON_PATHS = {
  play: '<polygon points="6 3 20 12 6 21 6 3" fill="currentColor" stroke="none"/>',
  pause: '<rect x="5" y="4" width="4.5" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14.5" y="4" width="4.5" height="16" rx="1" fill="currentColor" stroke="none"/>',
  eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  video: '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  reply: '<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  hand: '<path d="M18 11V6.5a1.5 1.5 0 0 0-3 0V11m0-5.5v-2a1.5 1.5 0 0 0-3 0V11m0-7.5a1.5 1.5 0 0 0-3 0V12m6-1a1.5 1.5 0 0 1 3 0v3c0 4-2.5 7-6.5 7S6 18.5 4.6 14l-1.2-3.6A1.6 1.6 0 0 1 6.2 9L8 11V5.5a1.5 1.5 0 0 1 3 0"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  bellOff: '<path d="M8.7 3A6 6 0 0 1 18 8c0 2.4.5 4.3 1.1 5.7"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="m2 2 20 20"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M8 15h4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  pin: '<path d="M12 17v5"/><path d="M9 3h6l1 7 3 3H5l3-3z"/>',
};
function icon(name, size) {
  const n = size || 18;
  return '<svg viewBox="0 0 24 24" width="' + n + '" height="' + n + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON_PATHS[name] || '') + '</svg>';
}

let deviceId = store.get('ochena_device', null);
if (!deviceId) {
  deviceId = (crypto.randomUUID ? crypto.randomUUID() : 'd' + Date.now() + Math.random().toString(16).slice(2));
  store.set('ochena_device', deviceId);
}
let friends = store.get('ochena_friends', []);   // [{id, name, since}]
let blocks = store.get('ochena_blocks', []);     // [publicId]
let lang = store.get('ochena_lang', 'en') === 'bn' ? 'bn' : 'en'; // primary language English; user can select Bengali
let soundOn = store.get('ochena_sound', true);
let presence = {};                               // friendId -> bool

const COUNTRIES = {
  BD: { flag: '🇧🇩', bn: 'বাংলাদেশ', en: 'Bangladesh' },
  MY: { flag: '🇲🇾', bn: 'মালয়েশিয়া', en: 'Malaysia' },
  OTHER: { flag: '🌍', bn: 'অন্য দেশ', en: 'another country' },
};

const I18N = {
  bn: {
    navHow: 'কীভাবে কাজ করে', navSafety: 'নিরাপত্তা', navFaq: 'জিজ্ঞাসা',
    heroTitle: 'নাম ছাড়াই<br><span class="grad">কথা বলো</span><br>অচেনা কারো সাথে',
    heroSub: 'নাম নেই, ছবি নেই, প্রোফাইল নেই। শুধু দুজন মানুষ আর কিছু কথা — চ্যাট শেষ হলেই সব মুছে যায়।',
    startChat: 'চ্যাট শুরু করো', howItWorks: 'কীভাবে কাজ করে?',
    trust1: 'সাইনআপ লাগে না', trust2: 'ভয়েস ও ভিডিও কল', trust3: 'চ্যাট মুছে যায় শেষ হলেই', trust4: '১৮+ বয়সীদের জন্য',
    mockName: 'অচেনা একজন', mockInput: 'কিছু লেখো…', chip1: 'নাম ছাড়াই কথা', chip2: 'রিপোর্ট ও ব্লক আছে',
    howTitle: 'তিন ধাপেই শুরু',
    howSub: 'অ্যাকাউন্ট খোলার ঝামেলা নেই। এক মিনিটেরও কম সময়ে একজন নতুন মানুষের সাথে কথা বলো।',
    step1T: 'নিয়মে রাজি হও', step1D: 'বয়স ১৮+ কিনা নিশ্চিত করো, আর কার সাথে কথা বলতে চাও বেছে নাও — সারা বিশ্ব, নাকি শুধু বাংলাদেশ।',
    step2T: 'অচেনা একজনকে পাও', step2D: 'অপেক্ষায় থাকা আরেকজনের সাথে তোমাকে জুড়ে দেওয়া হয়। দুজনেই একই প্রশ্ন দিয়ে কথা শুরু করো, তাই প্রথম লাইনটা সহজ।',
    step3T: 'কথা বলো, বা পরেরজন', step3D: 'ভালো লাগলে কথা চালিয়ে যাও। না লাগলে “পরেরজন” চাপলেই নতুন মানুষ। চ্যাট শেষ মানেই সব মুছে গেছে।',
    safetyTitle: 'নিরাপত্তা আগে',
    safetySub: 'অচেনা মানুষের সাথে কথা বলা মজার হতে পারে, যদি নিয়মগুলো পরিষ্কার থাকে। আমরা সেভাবেই বানিয়েছি।',
    safe1T: 'ব্যক্তিগত তথ্য আটকে যায়', safe1D: 'ফোন নম্বর, ইমেইল, লিংক বা সোশ্যাল হ্যান্ডেল পাঠালে সিস্টেম নিজে থেকেই আটকে দেয়।',
    safe2T: 'রিপোর্ট ও ব্লক এক ট্যাপে', safe2D: 'খারাপ আচরণ দেখলেই রিপোর্ট করো বা ব্লক করো — ব্লক করা মানুষের সাথে আর কখনো ম্যাচ হবে না।',
    safe3T: 'হিস্ট্রি রাখা হয় না', safe3D: 'দুজনেই বেরিয়ে গেলে চ্যাট সার্ভার থেকে মুছে যায়। শুধু রিপোর্ট করা চ্যাট পর্যালোচনার জন্য রাখা হয়।',
    safe4T: 'শুধু দেশ দেখা যায়', safe4D: 'অন্য দেশের হলে শুধু দেশের নাম দেখায়। নাম, শহর, ছবি — কিছুই না।',
    faqTitle: 'সাধারণ জিজ্ঞাসা',
    footerLine: 'একজন অচেনা মানুষ, একটা সত্যিকারের কথোপকথন। ১৮+ বয়সীদের জন্য।',
    terms: 'শর্তাবলি', privacy: 'গোপনীয়তা',
    beforeStart: 'শুরু করার আগে',
    rule1: 'বয়স অবশ্যই ১৮ বা তার বেশি হতে হবে।',
    rule2: 'সম্মান দিয়ে কথা বলো — হয়রানি, হুমকি বা ঘৃণা নয়।',
    rule3: 'যৌন বিষয়বস্তু পাঠানো বা চাওয়া যাবে না।',
    rule4: 'ফোন নম্বর, সোশ্যাল মিডিয়া, ঠিকানা বা লিংক শেয়ার করো না।',
    rule5: 'স্প্যাম, বিজ্ঞাপন বা প্রতারণা নয়। সমস্যা হলে রিপোর্ট করো।',
    yourCountry: 'তুমি কোন দেশ থেকে?', whoMeet: 'কার সাথে কথা বলতে চাও?',
    worldwide: 'সারা বিশ্ব', onlyBd: 'শুধু বাংলাদেশ',
    ageAgree: 'আমার বয়স ১৮ বা তার বেশি এবং আমি নিয়ম, শর্তাবলি ও গোপনীয়তা নীতিতে রাজি।',
    findStranger: 'অচেনা একজনকে খুঁজো',
    searching: 'অচেনা একজনকে খুঁজছি…', cancel: 'বাতিল করো',
    report: 'রিপোর্ট করো', block: 'ব্লক করো', leave: 'চ্যাট ছাড়ো', next: 'পরেরজন →',
    iceTag: 'দুজনের প্রশ্ন',
    composerHint: 'Enter চাপলে পাঠাবে · ব্যক্তিগত তথ্য শেয়ার করো না',
    reportTitle: 'কেন রিপোর্ট করছ?',
    reportSub: 'চ্যাটটা শেষ হয়ে যাবে এবং সাম্প্রতিক মেসেজগুলো পর্যালোচনার জন্য পাঠানো হবে। তারপর তোমাকে নতুন একজনকে খুঁজে দেওয়া হবে।',
    repSpam: 'স্প্যাম বা প্রতারণা', repAbuse: 'হয়রানি বা খারাপ ভাষা',
    repUnder: '১৮-এর নিচে মনে হচ্ছে / অনিরাপদ', repBot: 'বট বা AI মনে হচ্ছে',
    createGroup: 'অ্যানোনিমাস গ্রুপ তৈরি করো',
    installApp: 'অ্যাপ ইনস্টল করো',
    installHintIos: 'ইনস্টল করতে Share চাপো, তারপর “Add to Home Screen” বেছে নাও।',
    installHintChrome: 'ইনস্টল করতে Chrome-এর উপরের ⋮ মেনু চাপো, তারপর “Install app” বা “Add to Home screen” বেছে নাও।',
    aiFriend: 'AI বন্ধুর সাথে চ্যাট', aiWho: 'কার সাথে চ্যাট করতে চাও?',
    aiFemale: 'বান্ধবী', aiMale: 'বন্ধু',
    groupNote: 'অথবা AI বন্ধুর সাথে চ্যাট করো — সাধারণ মানুষের মতোই কথা বলবে। কিংবা প্রাইভেট গ্রুপ লিংক বানাও, গ্রুপে কে কোন মেসেজ পাঠাল কেউ দেখতে পাবে না।',
    copyGroupLink: 'গ্রুপ লিংক কপি করো', copyLink: 'লিংক কপি', shareLink: 'শেয়ার করো',
    friendsTitle: 'তোমার বন্ধুরা',
    moodLabel:'আজ মনটা কেমন?', moodSad:'মন খারাপ', moodAdda:'আড্ডা', moodFun:'হাসি', moodStory:'গল্প',
    circle:'আমার সার্কেল', navHome:'হোম', navSearch:'খুঁজো', navChat:'চ্যাট', navCircle:'সার্কেল', navStory:'স্টোরি', navProfile:'প্রোফাইল', active:'অ্যাক্টিভ', chats:'চ্যাট', searchPh:'বন্ধু খুঁজো', bio:'বায়ো', bioPh:'নিজের সম্পর্কে এক লাইন', language:'ভাষা', saveProfile:'প্রোফাইল সেভ করো', replyPh:'রিপ্লাই লেখো…', viewOnce:'একবার দেখা', viewOnceNote:'দেখার পর ছবিটা মুছে যাবে', onceLimit:'ওয়েবে স্ক্রিনশট পুরোপুরি আটকানো যায় না — ব্রাউজার জানালে পাঠানো ব্যক্তিকে জানানো হবে।', callHistory:'কল হিস্ট্রি', settings:'সেটিংস', profilePhoto:'প্রোফাইল ছবি', profilePhotoNote:'ছবিতে চাপ দিলে বদলানো যাবে',
    circleSub:'ভালো চ্যাটের মানুষগুলোকে এখানে রেখে দাও।', stories:'স্টোরি', storiesNote:'শুধু বন্ধুরা · ২৪ ঘণ্টা',
    requests:'বন্ধুর অনুরোধ', friends:'বন্ধুরা', addFriendTitle:'ইউজারনেম দিয়ে বন্ধু যোগ করো',
    sendRequest:'অনুরোধ পাঠাও', storyPlaceholder:'স্টোরিতে কিছু লেখো…', post:'পোস্ট', send:'পাঠাও',
    msgPlaceholder:'মেসেজ লেখো…', logout:'লগ আউট', login:'লগ ইন', register:'অ্যাকাউন্ট খোলো',
    username:'ইউজারনেম', displayName:'তোমার নাম', password:'পাসওয়ার্ড',
    authNote:'অচেনা চ্যাটে অ্যাকাউন্ট লাগে না। ভালো লাগা মানুষদের ধরে রাখতে, স্টোরি দিতে আর পরে আবার কথা বলতে ফ্রি অ্যাকাউন্ট খোলো। ইমেইল বা ফোন নম্বর লাগবে না।',
    yourStory:'তোমার স্টোরি', noRequests:'নতুন অনুরোধ নেই', langBtn:'EN',
    friendsSub: 'ভালো চ্যাটের পর দুজনেই রাজি হলে বন্ধু হওয়া যায়। তালিকাটা শুধু এই ব্রাউজারেই থাকে।',
    icebreaker:'আইসব্রেকার প্রশ্ন', disappearing:'মুছে যাওয়া মেসেজ', chatTheme:'চ্যাট থিম', pinned:'পিন করা',
    city:'শহর (ঐচ্ছিক)', cityPh:'যেমন ঢাকা', interests:'আগ্রহ', blurPhotos:'আসা ছবি ট্যাপ না করা পর্যন্ত ঝাপসা রাখো',
    quietHours:'নীরব সময় ২২:০০-০৭:০০ (শব্দ বন্ধ)', editPhoto:'ছবি সাজাও', squareCrop:'চৌকো ক্রপ',
  },
  en: {
    navHow: 'How it works', navSafety: 'Safety', navFaq: 'FAQ',
    heroTitle: 'Talk to a stranger,<br><span class="grad">no name</span><br>needed',
    heroSub: 'No name, no photo, no profile. Just two people and a conversation — deleted the moment it ends.',
    startChat: 'Start chatting', howItWorks: 'How does it work?',
    trust1: 'No signup', trust2: 'Voice & video calls', trust3: 'Chats deleted when they end', trust4: 'Adults 18+ only',
    mockName: 'A stranger', mockInput: 'Say something…', chip1: 'Talk without a name', chip2: 'Report & block built in',
    howTitle: 'Start in three steps',
    howSub: 'No account to create. Talk to someone new in under a minute.',
    step1T: 'Agree to the rules', step1D: 'Confirm you are 18+ and choose who to meet — worldwide, or only Bangladesh.',
    step2T: 'Meet a stranger', step2D: 'You are paired with someone else who is waiting. You both start from the same question, so the first line is easy.',
    step3T: 'Talk, or move on', step3D: 'Enjoying it? Keep talking. Not feeling it? Tap “Next” for someone new. When a chat ends, it is gone.',
    safetyTitle: 'Safety first',
    safetySub: 'Talking to a stranger can be wonderful when the rules are clear. That is how we built this.',
    safe1T: 'Personal details are blocked', safe1D: 'Phone numbers, emails, links and social handles are stopped automatically before they are sent.',
    safe2T: 'Report & block in one tap', safe2D: 'See bad behaviour? Report or block. A blocked person will never be matched with you again.',
    safe3T: 'No history kept', safe3D: 'When you both leave, the chat is deleted from the server. Only reported chats are kept for review.',
    safe4T: 'Only a country is shown', safe4D: 'If your partner is abroad you see their country. Never a name, city or photo.',
    faqTitle: 'Frequently asked questions',
    footerLine: 'One stranger. One real conversation. Adults 18+ only.',
    terms: 'Terms', privacy: 'Privacy',
    beforeStart: 'Before you start',
    rule1: 'You must be 18 or older.',
    rule2: 'Be respectful — no harassment, threats or hate.',
    rule3: 'No sexual content. Do not send or ask for it.',
    rule4: 'Do not share phone numbers, social media, addresses or links.',
    rule5: 'No spam, ads or scams. Report problems instead.',
    yourCountry: 'Which country are you in?', whoMeet: 'Who do you want to meet?',
    worldwide: 'Worldwide', onlyBd: 'Only Bangladesh',
    ageAgree: 'I am 18 or older and I agree to the rules, Terms and Privacy Policy.',
    findStranger: 'Find a stranger',
    searching: 'Looking for a stranger…', cancel: 'Cancel',
    report: 'Report', block: 'Block', leave: 'Leave chat', next: 'Next →',
    iceTag: 'A question for both of you',
    composerHint: 'Enter to send · never share personal details',
    reportTitle: 'Why are you reporting?',
    reportSub: 'The chat will end and recent messages will be sent for review. Then we will find you someone new.',
    repSpam: 'Spam or scam', repAbuse: 'Harassment or abusive language',
    repUnder: 'Seems under 18 / unsafe', repBot: 'Seems like a bot or AI',
    createGroup: 'Create anonymous group',
    installApp: 'Install app',
    installHintIos: 'To install: tap Share, then “Add to Home Screen”.',
    installHintChrome: 'To install: tap Chrome’s ⋮ menu at the top, then choose “Install app” or “Add to Home screen”.',
    aiFriend: 'Chat with AI friend', aiWho: 'Who do you want to chat with?',
    aiFemale: 'Female friend', aiMale: 'Male friend',
    groupNote: 'Or chat with an AI friend who talks like a real person, or make a private group link — in the group, nobody can see who sent which message.',
    copyGroupLink: 'Copy group link', copyLink: 'Copy link', shareLink: 'Share',
    friendsTitle: 'Your friends',
    moodLabel:'How are you feeling?', moodSad:'Feeling low', moodAdda:'Just chat', moodFun:'Fun', moodStory:'Stories',
    circle:'My Circle', navHome:'Home', navSearch:'Search', navChat:'Chat', navCircle:'Circle', navStory:'Stories', navProfile:'Profile', active:'Active', chats:'Chats', searchPh:'Search friends', bio:'Bio', bioPh:'A line about you', language:'Language', saveProfile:'Save profile', replyPh:'Reply…', viewOnce:'View once', viewOnceNote:'This photo disappears after viewing', onceLimit:'Screenshots cannot be fully blocked on the web — the sender is notified when the browser reports one.', callHistory:'Call history', settings:'Settings', profilePhoto:'Profile photo', profilePhotoNote:'Tap the photo to change it',
    circleSub:'Keep the people you clicked with, right here.', stories:'Stories', storiesNote:'Friends only · 24h',
    requests:'Friend requests', friends:'Friends', addFriendTitle:'Add a friend by username',
    sendRequest:'Send request', storyPlaceholder:'Write a story…', post:'Post', send:'Send',
    msgPlaceholder:'Type a message…', logout:'Log out', login:'Log in', register:'Create account',
    username:'Username', displayName:'Your name', password:'Password',
    authNote:'Stranger chat needs no account. Create a free one only to keep good chats, post stories and talk again later. No email or phone needed.',
    yourStory:'Your story', noRequests:'No new requests', langBtn:'বাং',
    friendsSub: 'After a good chat, you can become friends if you both agree. The list lives only in this browser.',
    icebreaker:'Icebreaker', disappearing:'Disappearing messages', chatTheme:'Chat theme', pinned:'Pinned',
    city:'City (optional)', cityPh:'e.g. Dhaka', interests:'Interests', blurPhotos:'Blur incoming photos until I tap',
    quietHours:'Quiet hours 22:00-07:00 (no sounds)', editPhoto:'Edit photo', squareCrop:'Square crop',
  },
};
const t = (k) => (I18N[lang] && I18N[lang][k]) || I18N.bn[k] || k;
const L = (bn, en) => (lang === 'en' ? en : bn);

const FAQ = [
  { q: ['অ্যাকাউন্ট লাগবে কি?', 'Do I need an account?'],
    a: ['না। নাম, ইমেইল, ফোন — কিছুই লাগে না। পেজ খুলে “চ্যাট শুরু করো” চাপলেই হবে।',
        'No. No name, email or phone. Open the page and tap “Start chatting”.'] },
  { q: ['আমার চ্যাট কি সেভ থাকে?', 'Are my chats saved?'],
    a: ['না। দুজনেই বেরিয়ে গেলে চ্যাট সার্ভার থেকে মুছে যায়। একমাত্র ব্যতিক্রম রিপোর্ট করা চ্যাট — সেটা পর্যালোচনার জন্য রাখা হয়।',
        'No. When you both leave, the chat is deleted from the server. The only exception is a reported chat, kept for review.'] },
  { q: ['অপরজন আমার সম্পর্কে কী দেখে?', 'What does the other person see about me?'],
    a: ['শুধু তুমি কোন দেশ থেকে — তাও অন্য দেশের হলেই। নাম, শহর, ছবি বা লোকেশন কখনোই দেখায় না।',
        'Only your country, and only if they are in a different one. Never your name, city, photo or location.'] },
  { q: ['কেউ খারাপ আচরণ করলে কী করব?', 'What if someone behaves badly?'],
    a: ['চ্যাটের উপরে ⋯ মেনু থেকে রিপোর্ট বা ব্লক করো। ব্লক করা মানুষের সাথে আর কখনো ম্যাচ হবে না। “পরেরজন” চাপলেও সঙ্গে সঙ্গে নতুন মানুষ পাবে।',
        'Use the ⋯ menu in the chat to report or block. Blocked people are never matched with you again, and “Next” gets you someone new instantly.'] },
  { q: ['বন্ধু হওয়া যায় কি?', 'Can we become friends?'],
    a: ['হ্যাঁ। দুজনেই অন্তত ১০টা করে মেসেজ পাঠালে বন্ধুর অনুরোধ পাঠানো যায়। দুজনেই রাজি হলে পরে আবার চ্যাট করা যায় — তালিকাটা শুধু তোমার ব্রাউজারেই থাকে।',
        'Yes. After you have both sent 10 messages you can send a friend request. If you both agree, you can chat again later — the list lives only in your browser.'] },
  { q: ['অ্যানোনিমাস গ্রুপ কীভাবে কাজ করে?', 'How do anonymous groups work?'],
    a: ['“অ্যানোনিমাস গ্রুপ তৈরি করো” চাপলেই একটা প্রাইভেট লিংক তৈরি হবে। লিংকটা যাদের পাঠাবে, তারা গ্রুপে ঢুকে মেসেজ করতে পারবে — কিন্তু কে কোন মেসেজ পাঠাল সেটা কেউ দেখতে পাবে না, সবার মেসেজ একই রকম দেখায়। গ্রুপ থাকা পর্যন্ত (সবাই বেরিয়ে যাওয়ার পরও ২৪ ঘণ্টা) সাম্প্রতিক মেসেজগুলো থাকে, যাতে লিংকে ফিরে এসে দেখতে পারো; তারপর গ্রুপ আর মেসেজ মুছে যায়।',
        'Tap “Create anonymous group” to get a private link. Anyone you share it with can join and message — but nobody can see who sent which message. Recent group messages are kept while the group exists (and for 24 hours after everyone leaves) so you can come back via the link and see them; then the group and its messages are deleted.'] },
  { q: ['AI বন্ধু কী?', 'What is the AI friend?'],
    a: ['“AI বন্ধুর সাথে চ্যাট” চাপলে বান্ধবী বা বন্ধু বেছে নিতে পারবে। AI একটা নাম নিয়ে সাধারণ মানুষের মতোই কথা বলবে — বাংলায়, Banglish-এ বা English-এ, তুমি যেভাবে লিখবে সেভাবেই। এটা AI, আসল মানুষ নয় — চ্যাটের উপরেই সেটা লেখা থাকবে।',
        'Tap “Chat with AI friend” and choose a female or male friend. The AI takes one name and chats like a normal person — in Bengali, Banglish or English, matching how you write. It is an AI, not a real human, and the chat header says so.'] },
  { q: ['আমার সার্কেল কী?', 'What is My Circle?'],
    a: ['অচেনা চ্যাটে অ্যাকাউন্ট লাগে না। কিন্তু ভালো চ্যাট হলে দুজনেই রাজি হয়ে বন্ধু হতে পারো — দুজনের অ্যাকাউন্ট থাকলে সে তোমার সার্কেলে যোগ হবে, পরে আবার চ্যাট, স্টোরি আর কল করা যাবে। ইউজারনেম দিয়েও বন্ধু যোগ করা যায়।',
        'Stranger chat needs no account. But after a good chat you can both agree to become friends — if you both have accounts, they join your circle for persistent chat, stories and calls later. You can also add friends by username.'] },
  { q: ['ভয়েস বা ভিডিও কল করা যায় কি?', 'Can I make voice or video calls?'],
    a: ['হ্যাঁ। এক-এক চ্যাটে উপরের ফোন/ক্যামেরা বাটন চাপো। অপরজন রাজি হলেই কল শুরু হবে, যেকোনো সময় কেটে দেওয়া যাবে। কল সরাসরি দুই ব্রাউজারের মধ্যে যায়, আমরা রেকর্ড করি না, নাম বা নম্বর দেখা যায় না।',
        'Yes. In a one-to-one chat, tap the phone/camera button at the top. The call starts only if the other person accepts, and either side can end it anytime. Calls go directly between browsers, are never recorded, and no name or number is shown.'] },
  { q: ['এটা কি ফ্রি?', 'Is it free?'],
    a: ['হ্যাঁ, পুরোপুরি ফ্রি। কোনো বিজ্ঞাপন বা ট্র্যাকারও নেই।',
        'Yes, completely free. No ads and no trackers either.'] },
];

const DOCS = {
  terms: {
    bn: `<h2>শর্তাবলি</h2><p>অচেনা (Ochena) ব্যবহার করে তুমি এই শর্তগুলোতে রাজি হচ্ছ।</p>
      <h3>১. কারা ব্যবহার করতে পারবে</h3><p>শুধু ১৮ বছর বা তার বেশি বয়সীরা। কম বয়সী হলে এই সাইট ব্যবহার করো না।</p>
      <h3>২. আচরণের নিয়ম</h3><ul>
      <li>সম্মান দিয়ে কথা বলো। হয়রানি, হুমকি, বুলিং বা ঘৃণামূলক কথা নয়।</li>
      <li>যৌন বিষয়বস্তু পাঠানো বা চাওয়া যাবে না।</li>
      <li>ফোন নম্বর, সোশ্যাল মিডিয়া, ঠিকানা বা লিংক শেয়ার বা চাওয়া যাবে না।</li>
      <li>স্প্যাম, বিজ্ঞাপন, প্রতারণা বা বিক্রি নয়। আইনবিরোধী কিছু নয়।</li>
      <li>বট বা AI দিয়ে নিজের হয়ে চ্যাট করানো যাবে না — এটা আসল মানুষের জন্য। একমাত্র ব্যতিক্রম আমাদের নিজের “AI বন্ধু” ফিচার, যেখানে AI স্পষ্টভাবে চিহ্নিত থাকে।</li></ul>
      <h3>৩. তোমার দায়িত্ব</h3><p>মেসেজগুলো অন্য ব্যবহারকারীদের লেখা, আমাদের নয়। কেউ নিজের পরিচয় সম্পর্কে সত্যি বলছে কিনা আমরা নিশ্চিত করতে পারি না। কখনো টাকা পাঠিও না, ব্যক্তিগত তথ্য দিও না।</p>
      <h3>৪. রিপোর্ট, ব্লক ও নিষেধাজ্ঞা</h3><p>মেসেজ স্বয়ংক্রিয়ভাবে ফিল্টার হয়। রিপোর্ট করা চ্যাটের সাম্প্রতিক মেসেজ পর্যালোচনার জন্য রাখা হয়। নিয়ম ভাঙলে আমরা সতর্ক না করেই সীমাবদ্ধ বা নিষিদ্ধ করতে পারি।</p>
      <h3>৫. কল ও আমার সার্কেল</h3><p>ভয়েস/ভিডিও কল শুধু দুজনের রাজিতেই হবে; যেকোনো সময় কেটে দেওয়া যাবে। কল রেকর্ড করো না। সার্কেল অ্যাকাউন্ট ঐচ্ছিক: পাসওয়ার্ড যত্নে রাখো, বিশ্বস্ত মানুষকেই বন্ধু বানাও — বন্ধুরা তোমার ইউজারনেম, নাম আর স্টোরি দেখতে পাবে।</p><h3>৬. কোনো গ্যারান্টি নেই</h3><p>সেবাটি ফ্রি এবং “যেমন আছে” তেমনই দেওয়া হয়। এটি ধীর, অনুপলব্ধ বা যেকোনো সময় বদলে যেতে পারে।</p>`,
    en: `<h2>Terms of Use</h2><p>By using Ochena you agree to these terms.</p>
      <h3>1. Who can use it</h3><p>Adults aged 18 or older only. If you are younger, do not use this site.</p>
      <h3>2. Community rules</h3><ul>
      <li>Be respectful. No harassment, threats, bullying or hate.</li>
      <li>No sexual content. Do not send or ask for it.</li>
      <li>Do not share or ask for phone numbers, social media, addresses or links.</li>
      <li>No spam, ads, scams or selling. Nothing illegal.</li>
      <li>Do not let a bot or AI chat for you — this is for real people. The only exception is our own clearly-labelled “AI friend” feature.</li></ul>
      <h3>3. Your responsibility</h3><p>Messages come from other users, not from us. We cannot promise people are who they say they are. Never send money and never share personal details.</p>
      <h3>4. Reports, blocks and bans</h3><p>Messages are filtered automatically. A reported chat's recent messages are kept for review. We may limit or ban anyone who breaks these terms, without notice.</p>
      <h3>5. Calls and My Circle</h3><p>Voice/video calls only with both sides' consent; either side may decline or end anytime. Never record a call. My Circle accounts are optional: keep your password safe, and only add people you trust — friends can see your username, display name and stories.</p><h3>6. No guarantees</h3><p>The service is free and provided “as is”. It may be slow, unavailable or changed at any time.</p>`,
  },
  privacy: {
    bn: `<h2>গোপনীয়তা নীতি</h2><p>আমরা যতটা সম্ভব কম তথ্য রাখি। কোনো অ্যাকাউন্ট নেই, বিজ্ঞাপন নেই, ট্র্যাকিং কুকি বা বাইরের অ্যানালিটিক্স নেই, আর আমরা তথ্য বিক্রি করি না।</p>
      <h3>চ্যাট</h3><p>একজন অচেনা মানুষের সাথে কথোপকথন শুধু তোমরা দুজনেই দেখো; দুজনেই বেরিয়ে গেলে চ্যাট মুছে যায়। অ্যানোনিমাস গ্রুপে সাম্প্রতিক মেসেজগুলো (কে পাঠাল তা ছাড়াই) গ্রুপ থাকা পর্যন্ত এবং সবাই বেরিয়ে যাওয়ার পর ২৪ ঘণ্টা রাখা হয়, যাতে সদস্যরা ফিরে এসে দেখতে পারে; তারপর গ্রুপ ও মেসেজ মুছে যায়। রিপোর্ট করা চ্যাটের শেষ মেসেজগুলো পর্যালোচনার জন্য রাখা হয়।</p>
      <h3>তুমি কে</h3><p>নাম, ফোন বা ইমেইল কখনো চাওয়া হয় না। অন্য দেশের মানুষ শুধু তোমার দেশের নাম দেখে — শহর বা লোকেশন নয়।</p>
      <h3>তোমার ব্রাউজারে যা থাকে</h3><p>বন্ধুর তালিকা, ব্লক তালিকা, ভাষা ও থিমের পছন্দ, গ্রুপ/AI চ্যাটের সাম্প্রতিক মেসেজ আর পুনরায় যোগ দেওয়ার টোকেন — সব তোমার নিজের ব্রাউজারেই সেভ থাকে, যাতে স্ক্রিন বন্ধ হলেও চ্যাট ফিরে পাও।</p>
      <h3>AI বন্ধু</h3><p>AI বন্ধুর সাথে চ্যাটের মেসেজ উত্তর তৈরির জন্য Google Gemini বা Cloudflare Workers AI-তে পাঠানো হয়। আমরা সেই চ্যাট সংরক্ষণ করি না; কথোপকথন শুধু চলতি সেশনের মেমোরিতে থাকে।</p>
      <h3>নিরাপত্তার রেকর্ড</h3><p>স্প্যাম ও অপব্যবহার ঠেকাতে IP ঠিকানার হ্যাশ করা (স্ক্র্যাম্বল) রূপ দিয়ে সাময়িক কাউন্টার রাখা হয়। আসল IP সংরক্ষণ করা হয় না।</p>`,
    en: `<h2>Privacy Policy</h2><p>We keep as little as possible. Stranger chat needs no account; My Circle accounts are optional (username + hashed password only, no email/phone). No ads, no tracking cookies or outside analytics, and we never sell data.</p>
      <h3>Chats</h3><p>One-to-one conversations are seen only by the two of you and deleted when you both leave. In anonymous groups, recent messages (with no sender attached) are kept while the group exists and for 24 hours after everyone leaves, so members can return via the link and see them; then the group and its messages are deleted. A reported chat's recent messages are kept for review.</p>
      <h3>Who you are</h3><p>We never ask for a name, phone or email. Someone in another country sees only your country name — never your city or location.</p>
      <h3>What stays in your browser</h3><p>Your friends list, block list, language and theme choices, recent group/AI chat messages and rejoin tokens are saved in your own browser, so your chat comes back after the screen turns off.</p>
      <h3>AI friend</h3><p>Messages in an AI friend chat are sent to Google Gemini or Cloudflare Workers AI to generate replies. We do not store that chat; the conversation lives only in the current session's memory.</p>
      <h3>My Circle &amp; calls</h3><p>If you make an account, we store your username, display name, hashed password, friends list, circle messages and stories (stories delete after 24 hours) so they work across devices. Calls go directly browser-to-browser (WebRTC); our server only relays setup signals and never records audio/video. In a direct connection the other device can technically see your IP address.</p><h3>Safety records</h3><p>To stop spam and abuse we keep short-lived counters keyed by a hashed (scrambled) IP address. Raw IP addresses are not stored.</p>`,
  },
};

// ---------- toast / sound ----------
let toastTimer = null;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
}
let audioCtx = null;
function quietNow() {
  if (!store.get('ochena_quiet', false)) return false;
  const h = new Date().getHours(); return h >= 22 || h < 7;
}
function beep(freq = 880) {
  if (!soundOn || quietNow()) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = freq; o.type = 'sine';
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.12, audioCtx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.22);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + 0.25);
  } catch { /* audio unavailable */ }
}

// ---------- websocket ----------
let ws = null;
let myPublicId = null;
let onlineCount = null;
let state = 'idle'; // idle | searching | chatting | group | ai
let groupCode = null;      // current anonymous group code, when state === 'group'
let groupCount = 0;
let startMode = 'match';   // match | group-create | group-join | ai
let aiPersona = 'female';  // female | male
let aiName = null;         // consistent name for this AI session
let aiReplyQueue = [];     // replies waiting for natural typing delay
let aiTypingSince = 0;     // when the current typing indicator started
let pendingGroupCode = null; // code from a /g/<code> link, before joining
let partner = null; // {country, id, kind}
let myCount = 0, partnerCount = 0, friendMin = 10;
let friendAsked = false;
let pref = 'world';
let mood = null; // mood match: sad | adda | fun | story | null
let iceServers = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
let turnstileSiteKey = null;
let turnstileToken = null;
let reconnectDelay = 1000;
let humanToken = store.get('ochena_human_token', null);
let sessionReady = false;   // identified (+ resume sent) on this socket
let outbox = [];            // queued chat messages while socket is down
let pingTimer = null;
let reconnectTimer = null;
let lastPongAt = 0;
let socketDropped = false;  // a live session lost its socket (screen off…)
const renderedIds = new Set();

// Group/AI chat persistence in this browser: instant restore after
// screen-off/refresh, merged with server history by message id.
function groupStoreKey(code) { return 'ochena_group_' + code; }
function loadGroupLocal(code) {
  const v = store.get(groupStoreKey(code), null);
  return v && Array.isArray(v.messages) ? v : { token: null, messages: [] };
}
function saveGroupLocal(code, data) {
  data.messages = data.messages.slice(-100);
  data.updatedAt = Date.now();
  store.set(groupStoreKey(code), data);
}
function persistGroupMsg(id, who, text, ts) {
  if (!groupCode || !id) return;
  const data = loadGroupLocal(groupCode);
  if (!data.messages.some((m) => m.id === id)) data.messages.push({ id, who, text, ts });
  saveGroupLocal(groupCode, data);
}
function loadAiLocal() {
  const v = store.get('ochena_ai', null);
  return v && Array.isArray(v.messages) ? v : { token: null, persona: null, name: null, messages: [] };
}
function saveAiLocal(data) {
  data.messages = data.messages.slice(-100);
  store.set('ochena_ai', data);
}
function persistAiMsg(id, who, text, ts) {
  if (!id) return;
  const data = loadAiLocal();
  if (!data.messages.some((m) => m.id === id)) data.messages.push({ id, who, text, ts });
  saveAiLocal(data);
}

const QUEUEABLE = new Set(['msg', 'group_msg', 'ai_msg']);
function wsSend(obj) {
  if (ws && ws.readyState === 1 && (sessionReady || !QUEUEABLE.has(obj.type))) {
    ws.send(JSON.stringify(obj));
    return true;
  }
  if (QUEUEABLE.has(obj.type)) { outbox.push(obj); showConnBanner(true); return false; }
  return false;
}
function flushOutbox() {
  const queued = outbox;
  outbox = [];
  queued.forEach((obj) => wsSend(obj));
}
function showConnBanner(on) {
  let el = $('connBanner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'connBanner';
    el.className = 'conn-banner';
    el.textContent = L('আবার সংযোগ হচ্ছে…', 'Reconnecting…');
    $('chatView').prepend(el);
  }
  el.hidden = !on || $('chatView').hidden;
}

function connect() {
  clearTimeout(reconnectTimer);
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sock = new WebSocket(`${proto}//${location.host}`);
  ws = sock;
  sessionReady = false;
  sock.onopen = () => {
    if (ws !== sock) return;
    reconnectDelay = 1000;
    lastPongAt = Date.now();
    sock.send(JSON.stringify({ type: 'identify', deviceId, friends: friends.map((f) => f.id), blocks, humanToken, sessionToken }));
  };
  sock.onmessage = (ev) => {
    if (ws !== sock) return;
    let msg; try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.type === 'pong') { lastPongAt = Date.now(); return; }
    handle(msg);
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    sessionReady = false;
    if (state !== 'idle') { socketDropped = true; showConnBanner(true); }
    setOnline(null);
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connect, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 15000);
  };
  sock.onerror = () => { try { sock.close(); } catch { /* noop */ } };
  clearInterval(pingTimer);
  pingTimer = setInterval(() => {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'ping' }));
  }, 25000);
}
// Phone screen-off kills sockets silently; when the page is visible /
// back online again, reconnect immediately instead of waiting for a
// refresh or the backoff timer.
function reconnectNow() {
  if (!ws || ws.readyState === 3) { reconnectDelay = 1000; connect(); return; }
  if (ws.readyState === 1 && Date.now() - lastPongAt > 45000) {
    try { ws.close(); } catch { /* noop */ }
    reconnectDelay = 1000;
    connect();
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) reconnectNow(); });
window.addEventListener('pageshow', reconnectNow);
window.addEventListener('online', reconnectNow);

function setOnline(n) {
  onlineCount = n;
  const el = $('onlineText');
  if (n === null) el.textContent = L('সংযোগ হচ্ছে…', 'Connecting…');
  else if (n <= 1) el.textContent = L('তুমিই প্রথম — আরেকজন এলেই কথা শুরু হবে', 'You are the first here — a chat starts when someone else arrives');
  else el.textContent = L(`এখন ${n.toLocaleString('bn-BD')} জন অনলাইনে`, `${n.toLocaleString()} people online now`);
  const sub = $('searchSub');
  if (n !== null) sub.textContent = L(`এখন ${n.toLocaleString('bn-BD')} জন অনলাইনে আছে। কেউ অপেক্ষায় এলেই তোমাকে জুড়ে দেওয়া হবে।`,
    `${n.toLocaleString()} people are online. You will be paired as soon as someone is waiting.`);
}

function handle(msg) {
  switch (msg.type) {
    case 'welcome':
      setOnline(msg.online);
      if (msg.detectedCountry && COUNTRIES[msg.detectedCountry]) $('countrySelect').value = msg.detectedCountry;
      break;
    case 'human_token':
      humanToken = msg.token;
      store.set('ochena_human_token', humanToken);
      break;
    case 'identified': {
      myPublicId = msg.publicId;
      presence = msg.presence || {};
      renderFriends();
      const wasDropped = socketDropped;
      socketDropped = false;
      // Resume whatever we were doing before the socket died, then flush
      // messages queued while offline (server dedupes by clientId).
      if (state === 'group' && groupCode) {
        const local = loadGroupLocal(groupCode);
        if (local.token) wsSend({ type: 'group_resume', code: groupCode, token: local.token });
        else wsSend({ type: 'group_join', code: groupCode, turnstileToken });
      } else if (state === 'ai' && aiName) {
        const local = loadAiLocal();
        wsSend({
          type: 'ai_resume', persona: aiPersona, name: aiName, token: local.token,
          history: local.messages.slice(-16).map((m) => ({
            role: m.who === 'me' ? 'user' : 'assistant', content: m.text,
          })),
        });
      } else if (state === 'searching' && wasDropped) {
        joinQueue();
      } else if (state === 'chatting' && wasDropped) {
        // Partner was told we disconnected; the room cannot resume.
        showConnBanner(false);
        onPartnerLeft('disconnected');
      }
      sessionReady = true;
      flushOutbox();
      if (state === 'idle' || state === 'searching') showConnBanner(false);
      break;
    }
    case 'online': setOnline(msg.count); break;
    case 'presence':
      presence[msg.id] = msg.online;
      renderFriends();
      break;
    case 'searching':
      state = 'searching';
      setOnline(msg.online);
      $('startOverlay').hidden = true;
      $('searchOverlay').hidden = false;
      break;
    case 'search_cancelled':
      state = 'idle';
      $('searchOverlay').hidden = true;
      break;
    case 'matched': onMatched(msg); break;
    case 'group_joined': onGroupJoined(msg); break;
    case 'group_msg':
      addBubble('them', msg.text, msg.ts, msg.id);
      persistGroupMsg(msg.id, 'them', msg.text, msg.ts);
      $('typingLine').hidden = true;
      beep(880);
      if (document.hidden) document.title = L('নতুন মেসেজ — অচেনা', 'New message — Ochena');
      break;
    case 'group_msg_ack': {
      const wrap = pending.get(msg.clientId);
      if (wrap) {
        wrap.dataset.msgId = msg.id;
        renderedIds.add(msg.id);
        const ticks = wrap.querySelector('.ticks');
        if (ticks) ticks.textContent = '✓✓';
        pending.delete(msg.clientId);
      }
      if (groupCode) {
        const data = loadGroupLocal(groupCode);
        const m = data.messages.find((x) => x.id === msg.clientId);
        if (m) { m.id = msg.id; m.ts = msg.ts; saveGroupLocal(groupCode, data); }
        else persistGroupMsg(msg.id, 'me', wrap ? wrap.querySelector('.bubble').textContent : '', msg.ts);
      }
      break;
    }
    case 'group_presence':
      groupCount = msg.count;
      updateGroupHead();
      sysLine(msg.event === 'joined'
        ? L('কেউ একজন গ্রুপে যোগ দিলেন', 'Someone joined the group')
        : L('কেউ একজন গ্রুপ ছেড়ে গেলেন', 'Someone left the group'));
      break;
    case 'group_typing':
      if (msg.on) {
        $('typingLine').hidden = false;
        $('typingLine').textContent = L('কেউ একজন লিখছেন…', 'Someone is typing…');
        clearTimeout(groupTypingTimer);
        groupTypingTimer = setTimeout(() => { $('typingLine').hidden = true; }, 3000);
      }
      break;
    case 'group_react': onReaction(msg.msgId, msg.emoji); break;
    case 'group_left':
    case 'group_reported':
      if (msg.type === 'group_reported') toast(L('রিপোর্ট পাঠানো হয়েছে। গ্রুপ ছেড়ে দেওয়া হয়েছে।', 'Report sent. You left the group.'));
      if (groupCode) { try { localStorage.removeItem(groupStoreKey(groupCode)); } catch { /* noop */ } }
      state = 'idle'; groupCode = null; groupCount = 0;
      showConnBanner(false);
      $('chatView').hidden = true;
      $('groupBar').hidden = true;
      history.pushState(null, '', '/');
      break;
    case 'ai_started': onAiStarted(msg); break;
    case 'ai_msg_ack': {
      const wrap = pending.get(msg.clientId);
      if (wrap) {
        wrap.dataset.msgId = msg.id;
        renderedIds.add(msg.id);
        const data = loadAiLocal();
        const m = data.messages.find((x) => x.id === msg.clientId);
        if (m) { m.id = msg.id; saveAiLocal(data); }
        const ticks = wrap.querySelector('.ticks');
        if (ticks) { ticks.textContent = '✓✓'; ticks.classList.add('seen'); }
        pending.delete(msg.clientId);
      }
      break;
    }
    case 'ai_reply': onAiReply(msg); break;
    case 'msg': onIncoming(msg); break;
    case 'msg_ack': onAck(msg); break;
    case 'counts':
      myCount = msg.myCount; partnerCount = msg.partnerCount;
      updateFriendBtn();
      break;
    case 'typing':
      $('typingLine').hidden = !msg.on;
      if (msg.on) $('typingLine').textContent = L('অচেনা জন লিখছেন…', 'Stranger is typing…');
      break;
    case 'seen':
      document.querySelectorAll('.ticks').forEach((el) => { el.classList.add('seen'); el.textContent = '✓✓'; });
      break;
    case 'react': onReaction(msg.msgId, msg.emoji); break;
    case 'warning': onWarning(msg); break;
    case 'partner_left': onPartnerLeft(msg.reason); break;
    case 'reported':
      toast(L('রিপোর্ট পাঠানো হয়েছে। নতুন একজনকে খুঁজছি…', 'Report sent. Finding you someone new…'));
      break;
    case 'blocked':
      if (msg.partnerId && !blocks.includes(msg.partnerId)) { blocks.push(msg.partnerId); store.set('ochena_blocks', blocks); }
      toast(L('ব্লক করা হয়েছে। নতুন একজনকে খুঁজছি…', 'Blocked. Finding you someone new…'));
      break;
    case 'left':
      state = 'idle'; partner = null;
      $('chatView').hidden = true;
      break;
    case 'friend_request':
      showConfirm('users',
        L('বন্ধু হতে চান?', 'Become friends?'),
        L('অচেনা জন পরে আবার তোমার সাথে চ্যাট করতে চান। রাজি হলে তিনি তোমার বন্ধুর তালিকায় যোগ হবেন।',
          'Your stranger would like to chat again later. If you agree, they will be added to your friends list.'),
        L('রাজি', 'Accept'), L('না', 'No thanks'),
        () => wsSend({ type: 'friend_accept' }),
        () => wsSend({ type: 'friend_decline' }));
      break;
    case 'friend_request_sent':
      toast(L('বন্ধুর অনুরোধ পাঠানো হয়েছে।', 'Friend request sent.'));
      break;
    case 'friend_accepted':
      addFriend(msg.friendId);
      toast(L('তোমরা এখন বন্ধু! বন্ধুর তালিকা থেকে পরে আবার চ্যাট করা যাবে।', 'You are friends now! Chat again anytime from your friends list.'));
      beep(1175);
      break;
    case 'friend_declined':
      toast(L('অচেনা জন এখন বন্ধু হতে চান না। কথা চালিয়ে যাও!', 'They would rather not add friends right now. Keep chatting!'));
      break;
    case 'friend_invite':
      showConfirm('chat',
        L('বন্ধু চ্যাট করতে চান', 'A friend wants to chat'),
        L('তোমার একজন বন্ধু এখন তোমার সাথে চ্যাট করতে চান।', 'One of your friends would like to chat with you now.'),
        L('চ্যাট করো', 'Chat now'), L('এখন না', 'Not now'),
        () => wsSend({ type: 'friend_invite_accept' }),
        () => wsSend({ type: 'friend_invite_decline' }));
      beep(990);
      break;
    case 'friend_invite_sent':
      toast(L('বন্ধুকে ডাকা হয়েছে। অপেক্ষা করো…', 'Invite sent. Waiting for your friend…'));
      break;
    case 'friend_invite_declined':
      toast(L('বন্ধু এখন চ্যাট করতে পারছেন না।', 'Your friend cannot chat right now.'));
      break;
    case 'question_card': {
      const div = document.createElement('div');
      div.className = 'qcard';
      div.textContent = (lang === 'en' ? msg.card.en : msg.card.bn);
      $('chatBody').appendChild(div);
      chatLog.push({ who: 'sys', text: div.textContent, ts: msg.ts });
      scrollChat(); beep(990);
      break;
    }
    case 'circle_friend_added':
      toast(L(`${msg.friend.displayName} (@${msg.friend.username}) তোমার সার্কেলে যোগ হয়েছেন!`, `🎉 ${msg.friend.displayName} (@${msg.friend.username}) joined your circle!`));
      if (!$('circleOverlay').hidden) loadCircle();
      break;
    case 'circle_typing':
      if (circleChatWith && msg.from === circleChatWith.id) {
        $('circleTyping').hidden = !msg.on;
        $('circleTyping').textContent = circleChatWith.displayName + ' ' + L('লিখছে…', 'is typing…');
        clearTimeout(window._ctTimer);
        window._ctTimer = setTimeout(() => { $('circleTyping').hidden = true; }, 3000);
      }
      break;
    case 'circle_msg_update': {
      const wrap = $('circleMessages').querySelector(`[data-id="${CSS.escape(msg.message.id)}"]`);
      if (wrap) { const fresh = buildCircleMsg(msg.message); wrap.replaceWith(fresh); }
      break;
    }
    case 'once_viewed':
      toast(L('তোমার একবার-দেখা ছবিটা দেখা হয়েছে।', 'Your view-once photo was viewed.'));
      loadCircleSoon();
      break;
    case 'once_screenshot':
      toast(L('অপরজন স্ক্রিনশট নেওয়ার চেষ্টা করেছে বলে ব্রাউজার জানিয়েছে।', 'The browser reported a possible screenshot of your view-once photo.'));
      break;
    case 'story_reaction':
      toast(`${msg.emoji} ${msg.from.displayName} ` + L('তোমার স্টোরিতে রিঅ্যাক্ট করেছে', 'reacted to your story'));
      beep(990);
      break;
    case 'circle_msg':
      if (circleChatWith && circleChatWith.id === msg.from.id && !$('circleOverlay').hidden) {
        appendCircleMsg(msg.message);
      } else {
        toast(L(`${msg.from.displayName}: নতুন মেসেজ`, `💬 ${msg.from.displayName}: new message`));
        beep(880);
      }
      break;
    case 'circle_pin':
      if (circleChatWith && msg.from === circleChatWith.id) { circlePinnedId = msg.pinnedId; renderPinned(); }
      break;
    case 'circle_settings':
      if (circleChatWith && msg.from === circleChatWith.id) { circleDisappearMs = msg.disappearMs; toast(disappearLabel()); }
      break;
    case 'call_invite': onCallInvite(msg); break;
    case 'call_invite_sent': break;
    case 'call_accepted': onCallAccepted(msg); break;
    case 'call_declined': onCallDeclined(msg); break;
    case 'call_cancelled': onCallCancelled(msg); break;
    case 'call_ended': onCallEnded(msg); break;
    case 'call_signal': onCallSignal(msg); break;
    case 'call_error': onCallError(msg); break;
    case 'error':
      if (msg.code === 'bot_check_failed') {
        turnstileToken = null;
        if (window.turnstile && turnstileRendered) { try { window.turnstile.reset(); } catch { /* noop */ } }
        $('searchOverlay').hidden = true;
        state = 'idle';
        showStartError(L('মানব যাচাই ব্যর্থ হয়েছে। আবার চেষ্টা করো।', 'Human check failed. Please try again.'));
        $('startOverlay').hidden = false;
      } else if (msg.code === 'friend_offline') toast(L('বন্ধু এখন অনলাইনে নেই।', 'That friend is not online.'));
      else if (msg.code === 'friend_busy') toast(L('বন্ধু এখন অন্য চ্যাটে আছেন।', 'That friend is in another chat.'));
      else if (msg.code === 'invite_expired') toast(L('ডাকটা মেয়াদোত্তীর্ণ হয়ে গেছে।', 'That invite has expired.'));
      else if (msg.code === 'busy') toast(L('আগে চলতি চ্যাট/খোঁজ শেষ করো।', 'Finish your current chat/search first.'));
      else if (msg.code === 'group_full') {
        state = 'idle';
        showStartError(L('এই গ্রুপটা পূর্ণ হয়ে গেছে।', 'This group is full.'));
        $('startOverlay').hidden = false;
      } else if (msg.code === 'group_invalid') toast(L('গ্রুপ লিংকটা ঠিক নেই।', 'That group link is not valid.'));
      else if (msg.code === 'group_resume_failed') {
        // Token expired / group gone: fall back to the normal join modal.
        if (groupCode) { try { localStorage.removeItem(groupStoreKey(groupCode)); } catch { /* noop */ } }
        pendingGroupCode = groupCode || pendingGroupCode;
        state = 'idle'; groupCode = null;
        showConnBanner(false);
        $('chatView').hidden = true;
        if (pendingGroupCode) openStart('group-join');
      } else if (msg.code === 'ai_resume_failed') {
        try { localStorage.removeItem('ochena_ai'); } catch { /* noop */ }
        state = 'idle'; aiName = null;
        showConnBanner(false);
        $('chatView').hidden = true;
        toast(L('AI বন্ধুর সেশন শেষ হয়ে গেছে। আবার শুরু করো।', 'That AI friend session ended. Please start again.'));
      }
      break;
    default: break;
  }
}

// ---------- chat UI ----------
const chatLog = []; // {who:'me'|'them'|'sys', text, ts} for save-as-picture
function scrollChat() {
  const body = $('chatBody');
  body.scrollTop = body.scrollHeight;
}
function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString(lang === 'en' ? 'en-US' : 'bn-BD', { hour: 'numeric', minute: '2-digit' });
}
function sysLine(text) {
  const div = document.createElement('div');
  div.className = 'sys-line';
  div.textContent = text;
  $('chatBody').appendChild(div);
  chatLog.push({ who: 'sys', text, ts: Date.now() });
  scrollChat();
}
function addBubble(who, text, ts, id) {
  if (id && renderedIds.has(id)) return document.querySelector(`[data-msg-id="${CSS.escape(id)}"]`);
  if (id) renderedIds.add(id);
  const wrap = document.createElement('div');
  wrap.className = 'bubble-wrap ' + who;
  if (id) wrap.dataset.msgId = id;
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  bubble.title = L('রিঅ্যাকশন দিতে ট্যাপ করো', 'Tap to react');
  bubble.addEventListener('click', () => toggleReactPicker(wrap));
  const meta = document.createElement('div');
  meta.className = 'bubble-meta';
  meta.innerHTML = `<span>${fmtTime(ts)}</span>` + (who === 'me' ? '<span class="ticks">✓</span>' : '');
  wrap.appendChild(bubble);
  wrap.appendChild(meta);
  $('chatBody').appendChild(wrap);
  chatLog.push({ who, text, ts });
  scrollChat();
  return wrap;
}
function toggleReactPicker(wrap) {
  const existing = wrap.querySelector('.react-picker');
  document.querySelectorAll('.react-picker').forEach((p) => p.remove());
  if (existing) return;
  const picker = document.createElement('div');
  picker.className = 'react-picker';
  ['❤️', '😂', '👍', '😮', '😢', '🙏'].forEach((emoji) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = emoji; b.setAttribute('aria-label', 'React ' + emoji);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = wrap.dataset.msgId;
      if (id && state !== 'ai') wsSend({ type: state === 'group' ? 'group_react' : 'react', msgId: id, emoji });
      showReaction(wrap, emoji);
      picker.remove();
    });
    picker.appendChild(b);
  });
  wrap.appendChild(picker);
  scrollChat();
}
function showReaction(wrap, emoji) {
  let r = wrap.querySelector('.reaction');
  if (!r) { r = document.createElement('span'); r.className = 'reaction'; wrap.appendChild(r); }
  r.textContent = emoji;
}
function onReaction(msgId, emoji) {
  const wrap = document.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`);
  if (wrap) showReaction(wrap, emoji);
}

function onMatched(msg) {
  state = 'chatting';
  partner = { country: msg.partnerCountry, id: msg.partnerId, kind: msg.kind };
  myCount = 0; partnerCount = 0; friendAsked = false;
  friendMin = msg.friendMin || 10;
  chatLog.length = 0;
  renderedIds.clear();
  $('chatBody').innerHTML = '';
  $('searchOverlay').hidden = true;
  $('startOverlay').hidden = true;
  $('chatView').hidden = false;
  $('typingLine').hidden = true;
  $('groupBar').hidden = true;
  $('nextBtn').hidden = false;
  $('blockBtn').hidden = false;
  $('reportBtn').hidden = false;
  $('copyLinkBtn').hidden = true;
  $('voiceCallBtn').hidden = false;
  $('videoCallBtn').hidden = false;
  $('questionBtn').hidden = false;

  const myCountry = $('countrySelect').value;
  const pc = COUNTRIES[msg.partnerCountry] || COUNTRIES.OTHER;
  if (msg.kind === 'friend') {
    const f = friends.find((x) => x.id === msg.partnerId);
    $('partnerTitle').textContent = f ? f.name : L('তোমার বন্ধু', 'Your friend');
    $('partnerSub').textContent = L('এখন অনলাইনে', 'Active now');
  } else {
    $('partnerTitle').textContent = L('অচেনা একজন', 'A stranger');
    $('partnerSub').textContent = L('এখন অনলাইনে', 'Active now') + ' · ' + (msg.partnerCountry === myCountry
      ? L('তোমার দেশ থেকেই', 'From your country')
      : `${pc.flag} ${L(pc.bn + ' থেকে', 'From ' + pc.en)}`);
  }
  if (msg.icebreaker) {
    $('iceBanner').hidden = false;
    $('iceText').textContent = lang === 'en' ? msg.icebreaker.en : msg.icebreaker.bn;
  } else $('iceBanner').hidden = true;
  sysLine(L('যোগাযোগ হয়েছে! হাই বলো', 'Connected! Say hi'));
  updateFriendBtn();
  updateSoundBtn();
  $('composer').placeholder = L('মেসেজ লেখো…', 'Type a message…');
  $('composer').focus();
  beep(1046);
}

let groupTypingTimer = null;
function groupLink() { return location.origin + '/g/' + groupCode; }
function updateGroupHead() {
  $('partnerTitle').textContent = L('অ্যানোনিমাস গ্রুপ', 'Anonymous group');
  $('partnerSub').textContent = L(
    `এখানে ${groupCount} জন · কে কোন মেসেজ পাঠাল দেখা যায় না`,
    `${groupCount} ${groupCount === 1 ? 'person' : 'people'} here · nobody can see who sent what`);
}
function setupGroupChatUI() {
  $('searchOverlay').hidden = true;
  $('startOverlay').hidden = true;
  $('chatView').hidden = false;
  $('typingLine').hidden = true;
  $('iceBanner').hidden = true;
  $('nextBtn').hidden = true;
  $('friendBtn').hidden = true;
  $('blockBtn').hidden = true;
  $('reportBtn').hidden = false;
  $('copyLinkBtn').hidden = false;
  $('voiceCallBtn').hidden = true;
  $('videoCallBtn').hidden = true;
  $('questionBtn').hidden = true;
  $('groupBar').hidden = false;
  $('groupBarText').textContent = groupLink();
  updateGroupHead();
  updateSoundBtn();
  $('composer').placeholder = L('মেসেজ লেখো…', 'Type a message…');
}
// Merge server history with this browser's copy (own messages keep their
// right-side bubbles) and render the whole conversation.
function renderGroupHistory(serverHistory) {
  const local = loadGroupLocal(groupCode);
  const byId = new Map();
  local.messages.forEach((m) => byId.set(m.id, m));
  (serverHistory || []).forEach((m) => {
    const mine = byId.get(m.id);
    byId.set(m.id, { id: m.id, who: mine ? mine.who : 'them', text: m.text, ts: m.ts });
  });
  const merged = [...byId.values()].sort((a, b) => a.ts - b.ts).slice(-100);
  saveGroupLocal(groupCode, { token: local.token, messages: merged });
  $('chatBody').innerHTML = '';
  chatLog.length = 0;
  renderedIds.clear();
  merged.forEach((m) => addBubble(m.who, m.text, m.ts, m.id));
  return merged.length;
}
function onGroupJoined(msg) {
  const rejoined = state === 'group' && groupCode === msg.code;
  state = 'group';
  groupCode = msg.code;
  groupCount = msg.count;
  partner = null;
  if (msg.resumeToken) {
    const data = loadGroupLocal(groupCode);
    data.token = msg.resumeToken;
    saveGroupLocal(groupCode, data);
  }
  setupGroupChatUI();
  const restored = renderGroupHistory(msg.history);
  history.pushState(null, '', '/g/' + groupCode);
  showConnBanner(false);
  if (msg.created) {
    sysLine(L('গ্রুপ তৈরি হয়েছে! লিংকটা বন্ধুদের পাঠাও — কে কোন মেসেজ পাঠাল কেউ দেখতে পাবে না।',
        'Group created! Share the link with your friends — nobody can see who sent which message.'));
  } else if (rejoined || msg.resumed) {
    sysLine(L('আবার সংযোগ হয়েছে — আগের মেসেজগুলো ফিরে এসেছে।', 'Reconnected — your messages are back.'));
  } else {
    sysLine(L('গ্রুপে ঢুকেছ। এখানে কে কোন মেসেজ পাঠাল কেউ দেখতে পায় না।',
        'You joined the group. Nobody here can see who sent which message.'));
    if (restored) sysLine(L('আগের মেসেজগুলো দেখানো হচ্ছে।', 'Showing recent messages.'));
  }
  $('composer').focus();
  beep(1046);
}
async function copyGroupLink() {
  if (!groupCode) return;
  try {
    await navigator.clipboard.writeText(groupLink());
    toast(L('গ্রুপ লিংক কপি হয়েছে!', 'Group link copied!'));
  } catch {
    prompt(L('এই লিংকটা কপি করো:', 'Copy this link:'), groupLink());
  }
}
async function shareGroupLink() {
  if (!groupCode) return;
  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Ochena — anonymous group',
        text: L('আমার অ্যানোনিমাস গ্রুপে যোগ দাও — কে কোন মেসেজ পাঠাল কেউ দেখতে পাবে না!',
                'Join my anonymous group — nobody can see who sent which message!'),
        url: groupLink(),
      });
      return;
    } catch { /* user cancelled; fall through to copy */ }
  }
  copyGroupLink();
}
$('copyLinkBtn').addEventListener('click', () => { $('chatMenu').hidden = true; copyGroupLink(); });
$('copyLinkBtn2').addEventListener('click', copyGroupLink);
$('shareLinkBtn').addEventListener('click', shareGroupLink);

function onAiStarted(msg) {
  state = 'ai';
  aiName = msg.name;
  aiPersona = msg.persona;
  partner = null;
  aiReplyQueue = [];
  chatLog.length = 0;
  renderedIds.clear();
  $('chatBody').innerHTML = '';
  const aiLocal = loadAiLocal();
  if (msg.resumed && aiLocal.name === msg.name) {
    aiLocal.messages.forEach((m) => addBubble(m.who, m.text, m.ts, m.id));
  } else {
    aiLocal.messages = [];
  }
  aiLocal.token = msg.resumeToken || aiLocal.token;
  aiLocal.persona = msg.persona;
  aiLocal.name = msg.name;
  saveAiLocal(aiLocal);
  showConnBanner(false);
  $('searchOverlay').hidden = true;
  $('startOverlay').hidden = true;
  $('chatView').hidden = false;
  $('typingLine').hidden = true;
  $('iceBanner').hidden = true;
  $('groupBar').hidden = true;
  $('nextBtn').hidden = false;
  $('friendBtn').hidden = true;
  $('blockBtn').hidden = true;
  $('reportBtn').hidden = true;
  $('copyLinkBtn').hidden = true;
  $('partnerTitle').textContent = msg.name;
  $('partnerSub').textContent = L('AI বন্ধু · সাধারণ মানুষের মতো কথা বলে', 'AI friend · talks like a real person');
  history.pushState(null, '', '/');
  sysLine(msg.resumed
    ? L('আবার সংযোগ হয়েছে — আগের কথোপকথন ফিরে এসেছে।', 'Reconnected — your conversation is back.')
    : L(`তুমি ${msg.name}-এর সাথে চ্যাট করছো — একজন AI বন্ধু। “পরেরজন” চাপলে নতুন নামের আরেকজন AI বন্ধু আসবে।`,
            `You are chatting with ${msg.name} — an AI friend. Tap “Next” for a new AI friend with a new name.`));
  updateSoundBtn();
  $('composer').placeholder = L('মেসেজ লেখো…', 'Type a message…');
  $('composer').focus();
  beep(1046);
}
function onAiReply(msg) {
  if (state !== 'ai') return;
  // Natural typing feel: keep "typing…" up for 1-2.5s scaled by reply
  // length, counting from when the user sent their message (or from the
  // greeting arriving), even if the AI answered faster.
  const wantMs = Math.min(2500, Math.max(1000, 700 + msg.text.length * 18));
  const waited = aiTypingSince ? Date.now() - aiTypingSince : wantMs;
  const delay = Math.max(0, wantMs - waited);
  aiReplyQueue.push(msg);
  setTimeout(() => {
    const next = aiReplyQueue.shift();
    if (!next || state !== 'ai') return;
    if (!aiReplyQueue.length) { $('typingLine').hidden = true; aiTypingSince = 0; }
    addBubble('them', next.text, next.ts, next.id);
    persistAiMsg(next.id, 'them', next.text, next.ts);
    beep(880);
    if (document.hidden) document.title = L('নতুন মেসেজ — অচেনা', 'New message — Ochena');
  }, delay);
}

function onIncoming(msg) {
  addBubble('them', msg.text, msg.ts, msg.id);
  $('typingLine').hidden = true;
  wsSend({ type: 'seen' });
  beep(880);
  if (document.hidden) document.title = L('নতুন মেসেজ — অচেনা', 'New message — Ochena');
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) document.title = 'অচেনা · Ochena — একজন অচেনা মানুষ, একটা সত্যিকারের কথোপকথন';
});

const pending = new Map(); // clientId -> wrap
function onAck(msg) {
  const wrap = pending.get(msg.clientId);
  if (wrap) {
    wrap.dataset.msgId = msg.id;
    const ticks = wrap.querySelector('.ticks');
    if (ticks) ticks.textContent = '✓✓';
    pending.delete(msg.clientId);
  }
  myCount = msg.myCount; partnerCount = msg.partnerCount;
  updateFriendBtn();
}

function onWarning(msg) {
  if (state === 'ai' && !aiReplyQueue.length) { $('typingLine').hidden = true; aiTypingSince = 0; }
  if (msg.clientId && pending.has(msg.clientId)) {
    const wrap = pending.get(msg.clientId);
    wrap.remove();
    pending.delete(msg.clientId);
    const i = chatLog.map((c) => c.who).lastIndexOf('me');
    if (i !== -1) chatLog.splice(i, 1);
    if (state === 'group' && groupCode) {
      const data = loadGroupLocal(groupCode);
      data.messages = data.messages.filter((m) => m.id !== msg.clientId);
      saveGroupLocal(groupCode, data);
    }
    if (state === 'ai') {
      const data = loadAiLocal();
      data.messages = data.messages.filter((m) => m.id !== msg.clientId);
      saveAiLocal(data);
    }
  }
  outbox = outbox.filter((o) => o.clientId !== msg.clientId);
  const texts = {
    phone: L('ফোন নম্বর পাঠানো যাবে না। নিজের নিরাপত্তার জন্যই এই নিয়ম।', 'Phone numbers cannot be sent. This rule keeps you safe.'),
    email: L('ইমেইল ঠিকানা পাঠানো যাবে না।', 'Email addresses cannot be sent.'),
    link: L('লিংক পাঠানো যাবে না।', 'Links cannot be sent.'),
    handle: L('সোশ্যাল মিডিয়া হ্যান্ডেল পাঠানো যাবে না।', 'Social media handles cannot be sent.'),
    contact: L('বাইরে যোগাযোগের তথ্য শেয়ার করা যাবে না। এখানেই কথা বলো।', 'Outside contact details cannot be shared. Keep the chat here.'),
    abuse: L('এই ভাষা এখানে চলবে না। সম্মান দিয়ে লেখো।', 'That language is not allowed here. Please be respectful.'),
    rate: L('একটু ধীরে লেখো — অনেক মেসেজ হয়ে গেছে।', 'Slow down a little — too many messages.'),
    friend_too_early: L(`বন্ধু হতে দুজনকেই অন্তত ${friendMin}টা করে মেসেজ পাঠাতে হবে।`, `You both need to send at least ${friendMin} messages before adding friends.`),
  };
  toast(texts[msg.code] || L('মেসেজটা পাঠানো যায়নি।', 'That message could not be sent.'));
}

function onPartnerLeft(reason) {
  endCallLocal('partner_left');
  $('voiceCallBtn').hidden = true;
  $('videoCallBtn').hidden = true;
  $('questionBtn').hidden = true;
  $('typingLine').hidden = true;
  const texts = {
    next: L('অচেনা জন পরেরজনের কাছে চলে গেছেন।', 'The stranger moved on to someone else.'),
    reported: L('চ্যাটটা শেষ হয়েছে।', 'The chat has ended.'),
    blocked: L('চ্যাটটা শেষ হয়েছে।', 'The chat has ended.'),
    disconnected: L('অচেনা জনের সংযোগ ছিন্ন হয়েছে।', 'The stranger disconnected.'),
    left: L('অচেনা জন চ্যাট ছেড়ে গেছেন।', 'The stranger left the chat.'),
  };
  sysLine(texts[reason] || texts.left);
  partner = null;
  state = 'idle';
  $('friendBtn').hidden = true;
  showConfirm('hand',
    L('চ্যাট শেষ', 'Chat ended'),
    L('আরেকজন অচেনা মানুষের সাথে কথা বলবে?', 'Talk to another stranger?'),
    L('নতুন একজন খুঁজো', 'Find someone new'), L('হোমে ফিরো', 'Back home'),
    () => { $('chatView').hidden = true; joinQueue(); },
    () => { $('chatView').hidden = true; });
}

function sendMessage() {
  const box = $('composer');
  const text = box.value.trim();
  if (!text || (state !== 'chatting' && state !== 'group' && state !== 'ai')) return;
  const clientId = 'c' + Date.now() + Math.random().toString(16).slice(2, 8);
  const wrap = addBubble('me', text, Date.now(), null);
  pending.set(clientId, wrap);
  if (state === 'group') persistGroupMsg(clientId, 'me', text, Date.now());
  if (state === 'ai') persistAiMsg(clientId, 'me', text, Date.now());
  if (state === 'ai') {
    wsSend({ type: 'ai_msg', text, clientId });
    if (!aiTypingSince) aiTypingSince = Date.now();
    $('typingLine').hidden = false;
    $('typingLine').textContent = L(`${aiName} লিখছেন…`, `${aiName} is typing…`);
  } else if (state === 'group') {
    wsSend({ type: 'group_msg', text, clientId });
    wsSend({ type: 'group_typing', on: false });
  } else {
    wsSend({ type: 'msg', text, clientId });
    wsSend({ type: 'typing', on: false });
  }
  box.value = '';
  box.style.height = 'auto';
  box.focus();
}

let typingTimer = null;
$('composer').addEventListener('input', (e) => {
  e.target.style.height = 'auto';
  e.target.style.height = Math.min(e.target.scrollHeight, 130) + 'px';
  if (state === 'chatting' || state === 'group') {
    const type = state === 'group' ? 'group_typing' : 'typing';
    wsSend({ type, on: true });
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => wsSend({ type, on: false }), 1600);
  }
});
$('composer').addEventListener('keydown', (e) => {
  // On touch devices Enter inserts a newline; sending is the send button.
  const finePointer = window.matchMedia('(pointer:fine)').matches;
  if (e.key === 'Enter' && !e.shiftKey && finePointer) { e.preventDefault(); sendMessage(); }
});
$('composer').addEventListener('focus', () => {
  setTimeout(() => { const b = $('chatBody'); b.scrollTop = b.scrollHeight; }, 350);
});

// Keep the chat exactly as tall as the visible area, so the mobile
// keyboard never pushes the composer off-screen (iOS Safari especially).
if (window.visualViewport) {
  const fitViewport = () => {
    document.documentElement.style.setProperty('--app-h', window.visualViewport.height + 'px');
    if (!$('chatView').hidden) {
      const b = $('chatBody');
      b.scrollTop = b.scrollHeight;
    }
  };
  window.visualViewport.addEventListener('resize', fitViewport);
  fitViewport();
}
$('sendBtn').addEventListener('click', sendMessage);

$('nextBtn').addEventListener('click', () => {
  if (state === 'ai') {
    $('chatMenu').hidden = true;
    aiTypingSince = Date.now();
    $('typingLine').hidden = false;
    $('typingLine').textContent = L('নতুন AI বন্ধু আসছে…', 'A new AI friend is coming…');
    wsSend({ type: 'ai_next', persona: aiPersona });
    return;
  }
  if (state !== 'chatting') return;
  $('chatMenu').hidden = true;
  endCallLocal('next', true);
  wsSend({ type: 'next' });
  state = 'searching';
  $('chatView').hidden = true;
  $('searchOverlay').hidden = false;
});
$('leaveBtn').addEventListener('click', () => {
  $('chatMenu').hidden = true;
  if (state === 'group') { wsSend({ type: 'group_leave' }); return; }
  if (state === 'ai') {
    wsSend({ type: 'leave' });
    try { localStorage.removeItem('ochena_ai'); } catch { /* noop */ }
    state = 'idle'; aiName = null; aiReplyQueue = []; aiTypingSince = 0;
    $('typingLine').hidden = true;
    $('chatView').hidden = true;
    return;
  }
  endCallLocal('leave', true);
  wsSend({ type: 'leave' });
  state = 'idle'; partner = null;
  $('chatView').hidden = true;
});
$('menuBtn').addEventListener('click', () => { $('chatMenu').hidden = !$('chatMenu').hidden; $('menuBtn').setAttribute('aria-expanded', String(!$('chatMenu').hidden)); });
document.addEventListener('click', (e) => {
  if (!e.target.closest('.menu-wrap')) $('chatMenu').hidden = true;
});
$('reportBtn').addEventListener('click', () => {
  $('chatMenu').hidden = true;
  $('reportOverlay').hidden = false;
});
document.querySelectorAll('.report-opt').forEach((btn) => {
  btn.addEventListener('click', () => {
    $('reportOverlay').hidden = true;
    if (state === 'group') { wsSend({ type: 'group_report', reason: btn.dataset.reason }); return; }
    endCallLocal('report', true);
    wsSend({ type: 'report', reason: btn.dataset.reason });
    state = 'searching';
    $('chatView').hidden = true;
    $('searchOverlay').hidden = false;
  });
});
$('blockBtn').addEventListener('click', () => {
  $('chatMenu').hidden = true;
  showConfirm('ban',
    L('ব্লক করবে?', 'Block this person?'),
    L('চ্যাট শেষ হয়ে যাবে এবং এই মানুষের সাথে আর কখনো ম্যাচ হবে না।', 'The chat will end and you will never be matched with this person again.'),
    L('ব্লক করো', 'Block'), L('বাতিল', 'Cancel'),
    () => {
      endCallLocal('block', true);
      wsSend({ type: 'block' });
      state = 'searching';
      $('chatView').hidden = true;
      $('searchOverlay').hidden = false;
    },
    () => {});
});

function updateSoundBtn() { $('soundBtn').innerHTML = icon(soundOn ? 'bell' : 'bellOff', 19); $('soundBtn').classList.toggle('muted-btn', !soundOn); }
$('soundBtn').addEventListener('click', () => {
  soundOn = !soundOn;
  store.set('ochena_sound', soundOn);
  updateSoundBtn();
  toast(soundOn ? L('শব্দ চালু', 'Sound on') : L('শব্দ বন্ধ', 'Sound off'));
});

// save chat as picture (canvas, no libraries)
$('saveBtn').addEventListener('click', () => {
  const W = 820, pad = 34, lineH = 30, maxTextW = 520;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = '22px system-ui, "Noto Sans Bengali", sans-serif';
  const wrapText = (text) => {
    const words = text.split(/\s+/); const lines = []; let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxTextW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  };
  const items = chatLog.filter((c) => c.who !== 'sys').map((c) => ({ ...c, lines: wrapText(c.text) }));
  const H = 150 + items.reduce((sum, i) => sum + i.lines.length * lineH + 34, 0) + 70;
  canvas.width = W; canvas.height = H;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#090b16'); g.addColorStop(1, '#1d1740');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const bg2 = ctx.createLinearGradient(pad, 30, pad + 56, 86);
  bg2.addColorStop(0, '#9275ff'); bg2.addColorStop(1, '#4c8dff');
  ctx.fillStyle = bg2; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(pad, 30, 56, 56, 16); else ctx.rect(pad, 30, 56, 56); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '800 32px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('O', pad + 28, 70); ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('✦', pad + 47, 47); ctx.textAlign = 'left';
  ctx.fillStyle = '#f3f4ff'; ctx.font = '800 34px system-ui, "Noto Sans Bengali", sans-serif';
  ctx.fillText('অচেনা · Ochena Chat', pad + 72, 70);
  ctx.font = '20px system-ui, "Noto Sans Bengali", sans-serif'; ctx.fillStyle = '#858ba8';
  ctx.fillText(new Date().toLocaleString(lang === 'en' ? 'en-US' : 'bn-BD'), pad, 112);
  let y = 150;
  const roundRect = (x, yy, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, yy); ctx.arcTo(x + w, yy, x + w, yy + h, r);
    ctx.arcTo(x + w, yy + h, x, yy + h, r); ctx.arcTo(x, yy + h, x, yy, r);
    ctx.arcTo(x, yy, x + w, yy, r); ctx.closePath();
  };
  for (const item of items) {
    const textW = Math.max(...item.lines.map((l) => ctx.measureText(l).width));
    const bw = textW + 36, bh = item.lines.length * lineH + 22;
    const x = item.who === 'me' ? W - pad - bw : pad;
    ctx.fillStyle = item.who === 'me' ? '#7358d7' : '#222740';
    roundRect(x, y, bw, bh, 18); ctx.fill();
    ctx.fillStyle = item.who === 'me' ? '#ffffff' : '#e9eaff';
    ctx.font = '22px system-ui, "Noto Sans Bengali", sans-serif';
    item.lines.forEach((l, i) => ctx.fillText(l, x + 18, y + 36 + i * lineH));
    y += bh + 12;
  }
  ctx.fillStyle = '#858ba8'; ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('One stranger. One real conversation.', pad, H - 30);
  const a = document.createElement('a');
  a.download = 'ochena-chat.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
  toast(L('চ্যাটের ছবি ডাউনলোড হয়েছে।', 'Chat picture downloaded.'));
});

// ---------- friends ----------
function addFriend(id) {
  if (!id || friends.some((f) => f.id === id)) return;
  friends.push({ id, name: L('অচেনা বন্ধু', 'Stranger friend') + ' ' + (friends.length + 1), since: Date.now() });
  store.set('ochena_friends', friends);
  wsSend({ type: 'identify', deviceId, friends: friends.map((f) => f.id), blocks });
  renderFriends();
}
function updateFriendBtn() {
  const btn = $('friendBtn');
  const already = partner && friends.some((f) => f.id === partner.id);
  const eligible = state === 'chatting' && partner && partner.kind === 'stranger' && !already &&
    myCount >= friendMin && partnerCount >= friendMin && !friendAsked;
  btn.hidden = !eligible;
  if (eligible) toast(L('ভালো কথা হচ্ছে! উপরে + চাপলে বন্ধুর অনুরোধ পাঠানো যাবে।', 'Great chat! Tap + above to send a friend request.'));
}
$('friendBtn').addEventListener('click', () => {
  friendAsked = true;
  $('friendBtn').hidden = true;
  wsSend({ type: 'friend_request' });
});

function renderFriends() {
  const list = $('friendsList');
  const badge = $('friendsBadge');
  const onlineFriends = friends.filter((f) => presence[f.id]).length;
  badge.hidden = onlineFriends === 0;
  badge.textContent = onlineFriends;
  if (!friends.length) {
    list.innerHTML = `<div class="empty-note">${L('এখনো কোনো বন্ধু নেই।<br>ভালো চ্যাট হলে বন্ধু হওয়ার সুযোগ আসবে।',
      'No friends yet.<br>After a good chat you will get the chance to add one.')}</div>`;
    return;
  }
  list.innerHTML = '';
  friends.forEach((f) => {
    const row = document.createElement('div');
    row.className = 'friend-row';
    const on = !!presence[f.id];
    row.innerHTML = `
      <span class="avatar-ring"><span class="avatar-dot"></span></span>
      <div class="friend-meta">
        <strong></strong>
        <small><span class="presence-dot ${on ? 'on' : ''}"></span>${on ? L('অনলাইনে আছেন', 'Online now') : L('অফলাইন', 'Offline')}</small>
      </div>
      <button type="button" class="icon-btn" data-act="rename" aria-label="Rename">${icon('edit', 16)}</button>
      <button type="button" class="btn btn-primary friend-chat-btn" data-act="chat" ${on ? '' : 'disabled'}>${L('চ্যাট', 'Chat')}</button>`;
    row.querySelector('strong').textContent = f.name;
    row.querySelector('[data-act="rename"]').addEventListener('click', () => {
      const name = prompt(L('বন্ধুর নাম দাও (শুধু তোমার ফোনেই থাকবে):', 'Name this friend (stays only on your device):'), f.name);
      if (name && name.trim()) { f.name = name.trim().slice(0, 40); store.set('ochena_friends', friends); renderFriends(); }
    });
    row.querySelector('[data-act="chat"]').addEventListener('click', () => {
      $('friendsOverlay').hidden = true;
      wsSend({ type: 'friend_invite', to: f.id });
    });
    list.appendChild(row);
  });
}
$('friendsBtn').addEventListener('click', () => { renderFriends(); $('friendsOverlay').hidden = false; });

// ---------- confirm modal ----------
let confirmYesFn = null, confirmNoFn = null;
function showConfirm(iconName, title, text, yesLabel, noLabel, onYes, onNo) {
  $('confirmEmoji').innerHTML = icon(iconName, 30); $('confirmEmoji').hidden = !iconName;
  $('confirmTitle').textContent = title;
  $('confirmText').textContent = text;
  $('confirmYes').textContent = yesLabel;
  $('confirmNo').textContent = noLabel;
  confirmYesFn = onYes; confirmNoFn = onNo;
  $('confirmOverlay').hidden = false;
}
$('confirmYes').addEventListener('click', () => { $('confirmOverlay').hidden = true; if (confirmYesFn) confirmYesFn(); });
$('confirmNo').addEventListener('click', () => { $('confirmOverlay').hidden = true; if (confirmNoFn) confirmNoFn(); });

// ---------- start flow ----------
function showStartError(text) {
  const el = $('startError');
  el.textContent = text;
  el.hidden = !text;
}
function openStart(mode = 'match') {
  startMode = mode;
  showStartError('');
  const isGroup = mode !== 'match';
  document.querySelector('#startOverlay .modal').classList.toggle('is-group', isGroup);
  $('matchFields').hidden = isGroup;
  $('aiFields').hidden = mode !== 'ai';
  $('groupIntro').hidden = !isGroup;
  if (mode === 'group-create') {
    $('startTitle').textContent = L('অ্যানোনিমাস গ্রুপ তৈরি করো', 'Create anonymous group');
    $('groupIntro').textContent = L(
      'একটা প্রাইভেট লিংক তৈরি হবে। লিংকটা যাদের পাঠাবে তারা গ্রুপে মেসেজ করতে পারবে — কিন্তু কে কোন মেসেজ পাঠাল, কেউ দেখতে পাবে না।',
      'You will get a private link. Anyone you share it with can message in the group — but nobody can see who sent which message.');
    $('joinBtn').textContent = L('গ্রুপ তৈরি করো', 'Create group');
  } else if (mode === 'group-join') {
    $('startTitle').textContent = L('অ্যানোনিমাস গ্রুপে যোগ দাও', 'Join anonymous group');
    $('groupIntro').textContent = L(
      'তোমাকে একটা অ্যানোনিমাস গ্রুপে ডাকা হয়েছে। গ্রুপে কে কোন মেসেজ পাঠাল, কেউ দেখতে পায় না — তোমার মেসেজও না।',
      'You were invited to an anonymous group. Nobody in the group can see who sent which message — including yours.');
    $('joinBtn').textContent = L('গ্রুপে যোগ দাও', 'Join group');
  } else if (mode === 'ai') {
    $('startTitle').textContent = L('AI বন্ধুর সাথে চ্যাট', 'Chat with AI friend');
    $('groupIntro').textContent = L(
      'বান্ধবী বা বন্ধু বেছে নাও। AI একটা নাম নিয়ে সাধারণ মানুষের মতোই কথা বলবে — বাংলায়, Banglish-এ বা English-এ, তুমি যেভাবে লিখবে। এটা AI, আসল মানুষ নয়।',
      'Choose a female or male friend. The AI takes one name and talks like a normal person — in Bengali, Banglish or English, matching how you write. It is an AI, not a real human.');
    $('joinBtn').textContent = L('চ্যাট শুরু করো', 'Start chatting');
  } else {
    $('startTitle').textContent = t('beforeStart');
    $('joinBtn').textContent = t('findStranger');
  }
  $('startOverlay').hidden = false;
  maybeRenderTurnstile();
}
$('startBtn').addEventListener('click', () => openStart('match'));
$('startBtn2').addEventListener('click', () => openStart('match'));
$('groupBtn').addEventListener('click', () => openStart('group-create'));
$('aiBtn').addEventListener('click', () => openStart('ai'));
$('ageCheck').addEventListener('change', (e) => { $('joinBtn').disabled = !e.target.checked; });
document.querySelectorAll('.choice').forEach((btn) => {
  btn.addEventListener('click', () => {
    const group = btn.closest('.choice-row');
    group.querySelectorAll('.choice').forEach((b) => { b.classList.remove('is-active'); b.setAttribute('aria-checked', 'false'); });
    btn.classList.add('is-active');
    btn.setAttribute('aria-checked', 'true');
    if (btn.dataset.pref) pref = btn.dataset.pref;
    if (btn.dataset.persona) aiPersona = btn.dataset.persona;
  });
});
function joinQueue() {
  wsSend({
    type: 'join',
    interests: (circleMe && circleMe.interests) || [],
    country: $('countrySelect').value,
    pref,
    mood,
    blocks,
    turnstileToken,
  });
  state = 'searching';
  $('startOverlay').hidden = true;
  $('searchOverlay').hidden = false;
}
$('joinBtn').addEventListener('click', () => {
  if (!$('ageCheck').checked) return showStartError(L('আগে ১৮+ নিশ্চিত করো।', 'Please confirm you are 18+ first.'));
  if (turnstileSiteKey && !turnstileToken && !humanToken) {
    maybeRenderTurnstile();
    $('turnstileBox').scrollIntoView({ block: 'center', behavior: 'smooth' });
    return showStartError(L('আগে “Verify you are human” যাচাইটা শেষ করো।', 'Please complete the human check first.'));
  }
  if (!ws || ws.readyState !== 1) {
    return showStartError(L('সংযোগ হয়নি। একটু পরে আবার চেষ্টা করো।', 'Not connected yet. Try again in a moment.'));
  }
  if (startMode === 'ai') {
    wsSend({ type: 'ai_start', persona: aiPersona, turnstileToken });
    $('startOverlay').hidden = true;
  } else if (startMode === 'group-create') {
    wsSend({ type: 'group_create', turnstileToken });
    $('startOverlay').hidden = true;
  } else if (startMode === 'group-join') {
    wsSend({ type: 'group_join', code: pendingGroupCode, turnstileToken });
    $('startOverlay').hidden = true;
  } else {
    joinQueue();
  }
});
$('cancelSearchBtn').addEventListener('click', () => {
  wsSend({ type: 'cancel_search' });
  state = 'idle';
  $('searchOverlay').hidden = true;
});

// optional Cloudflare Turnstile (only when server provides a site key)
fetch('/config').then((r) => r.json()).then((cfg) => {
  turnstileSiteKey = cfg.turnstileSiteKey || null;
  if (Array.isArray(cfg.iceServers) && cfg.iceServers.length) iceServers = cfg.iceServers;
  // Group links auto-open the modal before /config returns, so the first
  // maybeRenderTurnstile() call had no site key yet — render now if open.
  if (!$('startOverlay').hidden) maybeRenderTurnstile();
}).catch(() => { turnstileSiteKey = null; });
let turnstileRendered = false;
function maybeRenderTurnstile() {
  if (humanToken) { $('turnstileBox').hidden = true; return; } // already verified on this device
  if (!turnstileSiteKey || turnstileRendered) return;
  turnstileRendered = true;
  $('turnstileBox').style.minHeight = '65px';
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.onerror = () => { turnstileRendered = false; };
  s.onload = () => {
    if (window.turnstile) {
      window.turnstile.render('#turnstileBox', {
        sitekey: turnstileSiteKey,
        callback: (token) => { turnstileToken = token; showStartError(''); },
        'expired-callback': () => { turnstileToken = null; },
        'error-callback': () => {
          turnstileToken = null;
          showStartError(L('যাচাই আটকে গেছে — আবার চেষ্টা হচ্ছে…', 'Human check stuck — retrying…'));
          setTimeout(() => { try { window.turnstile.reset(); } catch { /* noop */ } }, 800);
        },
        'timeout-callback': () => {
          turnstileToken = null;
          try { window.turnstile.reset(); } catch { /* noop */ }
        },
      });
    }
  };
  document.head.appendChild(s);
}

// ---------- overlays close ----------
document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => { btn.closest('.overlay').hidden = true; });
});
document.querySelectorAll('.overlay').forEach((ov) => {
  ov.addEventListener('click', (e) => { if (e.target === ov && ov.id !== 'searchOverlay' && ov.id !== 'confirmOverlay') ov.hidden = true; });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    ['startOverlay', 'reportOverlay', 'friendsOverlay', 'docOverlay'].forEach((id) => { $(id).hidden = true; });
    $('chatMenu').hidden = true;
  }
});
document.querySelectorAll('[data-doc]').forEach((btn) => {
  btn.addEventListener('click', () => {
    $('docContent').innerHTML = DOCS[btn.dataset.doc][lang] || DOCS[btn.dataset.doc].bn;
    $('docOverlay').hidden = false;
  });
});

// ---------- language / theme ----------
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  $('langBtn').textContent = t('langBtn');
  $('mockStatus').textContent = L('বাংলাদেশ থেকে', 'From Bangladesh');
  $('mockIce').textContent = L('আজকের দিনের সবচেয়ে ভালো মুহূর্ত কোনটা ছিল?', 'What was the best moment of your day today?');
  renderFaq();
  renderFriends();
  setOnline(onlineCount);
  store.set('ochena_lang', lang);
}
$('langBtn').addEventListener('click', () => { lang = lang === 'bn' ? 'en' : 'bn'; applyLang(); restartMock(); if (!$('circleOverlay').hidden && sessionToken) loadCircle(); });
$('themeBtn').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  store.set('ochena_theme', next);
});

function renderFaq() {
  const list = $('faqList');
  list.innerHTML = '';
  FAQ.forEach((item) => {
    const div = document.createElement('div');
    div.className = 'faq-item';
    const q = document.createElement('button');
    q.type = 'button'; q.className = 'faq-q';
    q.innerHTML = `<span></span><span class="chev">▾</span>`;
    q.querySelector('span').textContent = lang === 'en' ? item.q[1] : item.q[0];
    const a = document.createElement('div');
    a.className = 'faq-a';
    const p = document.createElement('p');
    p.textContent = lang === 'en' ? item.a[1] : item.a[0];
    a.appendChild(p);
    q.addEventListener('click', () => {
      const open = div.classList.toggle('open');
      a.style.maxHeight = open ? a.scrollHeight + 'px' : '0';
    });
    div.appendChild(q); div.appendChild(a);
    list.appendChild(div);
  });
}

// ---------- animated mock chat ----------
const MOCK = {
  bn: [
    ['them', 'আজ বৃষ্টিতে ভিজে বাড়ি ফিরলাম, তবু মনটা ভালো 😄'],
    ['me', 'হাহা! বৃষ্টির দিনে চা খেয়েছ তো?'],
    ['them', 'অবশ্যই। আদা চা ছাড়া বৃষ্টি জমে নাকি!'],
    ['me', 'একদম ঠিক কথা ☕'],
  ],
  en: [
    ['them', 'Got soaked in the rain today, still smiling 😄'],
    ['me', 'Ha! Did you at least get a cup of tea?'],
    ['them', 'Of course. Rain without ginger tea is incomplete!'],
    ['me', 'Exactly right ☕'],
  ],
};
let mockTimer = null;
function restartMock() {
  clearTimeout(mockTimer);
  const body = $('mockBody');
  body.innerHTML = '';
  const script = MOCK[lang] || MOCK.bn;
  let i = 0;
  const step = () => {
    if (i >= script.length) { mockTimer = setTimeout(restartMock, 5200); return; }
    const [who, text] = script[i];
    const typing = document.createElement('div');
    typing.className = 'mock-msg ' + who + ' typing-dots';
    typing.innerHTML = '<i></i><i></i><i></i>';
    body.appendChild(typing);
    mockTimer = setTimeout(() => {
      typing.remove();
      const m = document.createElement('div');
      m.className = 'mock-msg ' + who;
      m.textContent = text;
      body.appendChild(m);
      i += 1;
      mockTimer = setTimeout(step, 1150);
    }, who === 'them' ? 950 : 600);
  };
  mockTimer = setTimeout(step, 500);
}

// ---------- boot ----------
const groupPathMatch = location.pathname.match(/^\/g\/([A-Za-z0-9]{8,16})\/?$/);
if (groupPathMatch) pendingGroupCode = groupPathMatch[1];
applyLang();
if (pendingGroupCode && loadGroupLocal(pendingGroupCode).token) {
  // Returning member: restore instantly from this browser, resume in
  // the background — no human-check modal again.
  state = 'group';
  groupCode = pendingGroupCode;
  setupGroupChatUI();
  renderGroupHistory([]);
  showConnBanner(true);
} else if (pendingGroupCode) openStart('group-join');
restartMock();
updateSoundBtn();
connect();

// ---------- mood match chips ----------
document.querySelectorAll('.mood-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const was = chip.classList.contains('is-active');
    document.querySelectorAll('.mood-chip').forEach((c) => c.classList.remove('is-active'));
    mood = was ? null : chip.dataset.mood;
    if (!was) chip.classList.add('is-active');
  });
});
$('questionBtn').addEventListener('click', () => wsSend({ type: 'question_card' }));

// ---------- My Circle (optional account) ----------
let circleMe = store.get('ochena_circle_me', null);
let circleChatWith = null;
let circlePoll = null;
let circleFriendsCache = [];
let circleStoriesCache = [];
let currentStory = null;
let storyTimer = null;
async function api(path, opts = {}) {
  const token = sessionToken || store.get('ochena_session', null);
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'error');
  return data;
}
function authErrorText(code) {
  return {
    taken: L('এই ইউজারনেমটা নেওয়া হয়ে গেছে।', 'That username is taken.'),
    bad_username: L('ইউজারনেম ৩-২০ অক্ষর, শুধু a-z, 0-9, _', 'Username: 3-20 chars, a-z, 0-9, _ only.'),
    bad_password: L('পাসওয়ার্ড অন্তত ৮ অক্ষর হতে হবে।', 'Password must be at least 8 characters.'),
    bad_login: L('ইউজারনেম বা পাসওয়ার্ড ভুল।', 'Wrong username or password.'),
    rate: L('একটু পরে আবার চেষ্টা করো।', 'Too many tries — wait a moment.'),
  }[code] || L('কিছু একটা ভুল হয়েছে। আবার চেষ্টা করো।', 'Something went wrong. Try again.');
}
async function doAuth(register) {
  const err = $('authError');
  err.hidden = true;
  try {
    const data = await api(register ? '/api/auth/register' : '/api/auth/login', {
      method: 'POST',
      body: {
        username: $('authUsername').value.trim(),
        displayName: $('authDisplay').value.trim(),
        password: $('authPassword').value,
      },
    });
    setSession(data.token);
    circleMe = data.user;
    store.set('ochena_circle_me', circleMe);
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'identify', deviceId, friends: friends.map((f) => f.id), blocks, humanToken, sessionToken: data.token }));
    }
    toast(L('স্বাগতম! তোমার সার্কেল তৈরি।', 'Welcome! Your circle is ready.'));
    // Navigate immediately: never stay on the signup form after success,
    // even if the follow-up /api/me load is slow or fails.
    $('circleAuth').hidden = true;
    $('circleMain').hidden = false;
    $('circleOverlay').hidden = false;
    document.querySelectorAll('.bnav-item').forEach((b) => b.classList.toggle('is-active', b.dataset.nav === 'chat'));
    if (circleMe) {
      $('greetLine').textContent = greeting();
      $('circleMeName').textContent = circleMe.displayName || '';
      $('circleMe').textContent = '@' + (circleMe.username || '');
    }
    loadCircle();
  } catch (e) {
    err.textContent = authErrorText(e.message);
    err.hidden = false;
  }
}
$('registerBtn').addEventListener('click', () => doAuth(true));
$('loginBtn').addEventListener('click', () => doAuth(false));
function closeProfileMenu() { $('profileMenu').hidden = true; $('profileMenuBtn').setAttribute('aria-expanded', 'false'); }
function openSettings(scrollToCalls) {
  closeProfileMenu();
  renderCallHistory();
  $('settingsOverlay').hidden = false;
  if (scrollToCalls) setTimeout(() => $('callHistoryHead').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
}
$('profileMenuBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const open = $('profileMenu').hidden;
  $('profileMenu').hidden = !open;
  $('profileMenuBtn').setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => { if (!e.target.closest('.profile-menu-wrap')) closeProfileMenu(); });
$('profileSettingsBtn').addEventListener('click', () => openSettings(false));
$('profileCallsBtn').addEventListener('click', () => openSettings(true));
$('settingsClose').addEventListener('click', () => { $('settingsOverlay').hidden = true; });
$('settingsOverlay').addEventListener('click', (e) => { if (e.target === $('settingsOverlay')) $('settingsOverlay').hidden = true; });
$('logoutBtn').addEventListener('click', () => {
  setSession(null);
  circleMe = null; circleChatWith = null;
  store.set('ochena_circle_me', null);
  $('circleChat').hidden = true;
  closeProfileMenu();
  $('settingsOverlay').hidden = true;
  renderCircleAuth();
});
function avatarEl(user, cls = 'avatar-initial') {
  const wrap = document.createElement('span');
  wrap.className = 'avatar-wrap';
  const av = document.createElement('span');
  av.className = cls;
  if (user && user.avatar) {
    const img = document.createElement('img');
    img.src = user.avatar; img.alt = '';
    av.appendChild(img);
  } else {
    av.textContent = ((user && user.displayName) || '?').trim().charAt(0).toUpperCase();
  }
  wrap.appendChild(av);
  if (user && user.online) {
    const dot = document.createElement('span');
    dot.className = 'online-dot avatar-online';
    wrap.appendChild(dot);
  }
  return wrap;
}
function fmtTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return d.toLocaleTimeString(lang === 'en' ? 'en-US' : 'bn-BD', { hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'bn-BD', { day: 'numeric', month: 'short' });
}
function greeting() {
  const h = new Date().getHours();
  if (h < 12) return L('সুপ্রভাত,', 'Good morning,');
  if (h < 17) return L('শুভ দুপুর,', 'Good afternoon,');
  return L('শুভ সন্ধ্যা,', 'Good evening,');
}
function openCircle(view) {
  $('circleOverlay').hidden = false;
  const nav = view === 'search' ? 'search' : view === 'chat' ? 'chat' : view === 'profile' ? 'profile' : 'chat';
  document.querySelectorAll('.bnav-item').forEach((b) => b.classList.toggle('is-active', b.dataset.nav === nav));
  const done = () => {
    if (view === 'search') $('searchUsername').focus();
    else if (view === 'profile') $('profileWrap').scrollIntoView({ behavior: 'smooth' });
    else if (view === 'story') $('storiesRow').scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  if (sessionToken || store.get('ochena_session', null)) { $('circleAuth').hidden = true; $('circleMain').hidden = false; loadCircle().then(done); } else { renderCircleAuth(); done(); }
}
$('circleBtn').addEventListener('click', () => openCircle('chat'));
document.querySelectorAll('.bnav-item').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.nav === 'home') {
    $('circleOverlay').hidden = true;
    document.querySelectorAll('.bnav-item').forEach((x) => x.classList.toggle('is-active', x === b));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else openCircle(b.dataset.nav);
}));
function renderCircleAuth() {
  // Already logged in (memory or storage): never show the signup form.
  if (sessionToken || store.get('ochena_session', null)) {
    $('circleAuth').hidden = true;
    $('circleMain').hidden = false;
    return;
  }
  $('circleAuth').hidden = false;
  $('circleMain').hidden = true;
}
function chatListRow(u) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'chat-row';
  row.appendChild(avatarEl(u));
  const grow = document.createElement('span');
  grow.className = 'grow';
  const b = document.createElement('b'); b.textContent = u.displayName;
  const small = document.createElement('small');
  const last = u.lastMessage;
  if (last && (last.kind === 'image' || last.kind === 'voice' || last.kind === 'once')) {
    small.innerHTML = icon(last.kind === 'voice' ? 'mic' : last.kind === 'once' ? 'eyeOff' : 'image', 13) + '<span></span>';
    small.querySelector('span').textContent = last.kind === 'voice' ? L('ভয়েস নোট', 'Voice note')
      : last.kind === 'once' ? L('একবার-দেখা ছবি', 'View-once photo') : L('ছবি', 'Photo');
    small.classList.add('preview-media');
  } else small.textContent = last ? last.text : (u.bio || '@' + u.username);
  grow.append(b, small);
  const side = document.createElement('span');
  side.className = 'chat-row-side';
  const time = document.createElement('small');
  time.textContent = last ? fmtTime(last.ts) : '';
  side.appendChild(time);
  if (u.unread) {
    const badge = document.createElement('span');
    badge.className = 'unread-badge';
    badge.textContent = u.unread > 9 ? '9+' : String(u.unread);
    side.appendChild(badge);
  }
  row.append(grow, side);
  row.addEventListener('click', () => openCircleChat(u));
  const wrap = document.createElement('div');
  wrap.className = 'chat-row-wrap';
  const callBtn = document.createElement('button');
  callBtn.type = 'button'; callBtn.className = 'icon-btn chat-row-call';
  callBtn.setAttribute('aria-label', L('কল করো', 'Call') + ' ' + u.displayName);
  callBtn.innerHTML = icon('phone', 18);
  callBtn.addEventListener('click', () => startFriendCall(u, 'voice'));
  wrap.append(row, callBtn);
  return wrap;
}
function requestRow(u) {
  const row = document.createElement('div');
  row.className = 'circle-row';
  row.appendChild(avatarEl(u));
  const grow = document.createElement('div');
  grow.className = 'grow';
  const b = document.createElement('b'); b.textContent = u.displayName;
  const small = document.createElement('small'); small.textContent = '@' + u.username + (u.bio ? ' · ' + u.bio : '');
  grow.append(b, small);
  row.appendChild(grow);
  [[L('রাজি', 'Accept'), async () => { await api('/api/friends/accept', { method: 'POST', body: { userId: u.id } }); loadCircle(); }],
   [L('না', 'Decline'), async () => { await api('/api/friends/decline', { method: 'POST', body: { userId: u.id } }); loadCircle(); }]]
    .forEach(([label, fn]) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn btn-ghost btn-sm'; btn.textContent = label;
      btn.addEventListener('click', fn);
      row.appendChild(btn);
    });
  return row;
}
async function loadCircle() {
  try {
    const data = await api('/api/me');
    circleMe = data.user;
    circleFriendsCache = data.friends;
    store.set('ochena_circle_me', circleMe);
    $('circleAuth').hidden = true;
    $('circleMain').hidden = false;
    $('greetLine').textContent = greeting();
    $('circleMeName').textContent = data.user.displayName;
    $('greetAvatar').replaceChildren(avatarEl(data.user));
    $('profileAvatar').replaceChildren(avatarEl(data.user, 'avatar-initial avatar-lg'));
    $('settingsAvatar').replaceChildren(avatarEl(data.user, 'avatar-initial avatar-lg'));
    $('profileName').textContent = data.user.displayName;
    $('circleMe').textContent = '@' + data.user.username;
    $('profileBioView').textContent = data.user.bio || '';
    $('profileBioView').hidden = !data.user.bio;
    $('profileDisplay').value = data.user.displayName || '';
    $('profileBio').value = data.user.bio || '';
    $('profileLang').value = lang;
    $('profileCity').value = data.user.city || '';
    renderInterestChips(data.user.interests || []);
    $('blurPhotosToggle').checked = !!store.get('ochena_blur_photos', false);
    $('quietToggle').checked = !!store.get('ochena_quiet', false);
    const tags = $('profileTags'); tags.innerHTML = '';
    if (data.user.profileComplete) {
      const b = document.createElement('span'); b.className = 'tag-static complete-badge';
      b.textContent = '✓ ' + L('প্রোফাইল সম্পূর্ণ', 'Profile complete'); tags.appendChild(b);
    }
    if (data.user.city) { const c = document.createElement('span'); c.className = 'tag-static'; c.textContent = data.user.city; tags.appendChild(c); }
    (data.user.interests || []).forEach((i) => { const c = document.createElement('span'); c.className = 'tag-static'; c.textContent = interestLabel(i); tags.appendChild(c); });
    const badge = $('reqBadge');
    badge.hidden = !data.requests.length;
    badge.textContent = String(data.requests.length);
    $('requestsWrap').hidden = !data.requests.length;
    const reqBox = $('circleRequests'); reqBox.innerHTML = '';
    data.requests.forEach((u) => reqBox.appendChild(requestRow(u)));
    const frBox = $('circleFriends'); frBox.innerHTML = '';
    if (!data.friends.length) {
      frBox.innerHTML = '<p class="empty-row">' + L('এখনো কেউ নেই। ভালো চ্যাট হলে বন্ধু বানাও, বা উপরে খুঁজে যোগ করো।', 'Nobody yet. Make a friend from a good chat, or search above.') + '</p>';
    }
    data.friends.forEach((u) => frBox.appendChild(chatListRow(u)));
    renderCallHistory();
    loadStories();
  } catch {
    if (sessionToken) {
      // Logged in but load failed (network/rate): stay on Circle home,
      // do not bounce back to the signup form.
      $('circleAuth').hidden = true;
      $('circleMain').hidden = false;
      toast(L('লোড হয়নি। আবার চেষ্টা করো।', 'Could not load. Pull to retry.'));
    } else renderCircleAuth();
  }
}
$('circleBellBtn').addEventListener('click', () => {
  const wrap = $('requestsWrap');
  if (!wrap.hidden) wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
  else toast(L('নতুন অনুরোধ নেই', 'No new requests'));
});
// search friends (username prefix / name), add by request
let searchTimer = null;
$('searchUsername').addEventListener('input', () => {
  clearTimeout(searchTimer);
  const q = $('searchUsername').value.trim();
  const box = $('searchResults');
  if (q.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
  searchTimer = setTimeout(async () => {
    try {
      const data = await api('/api/users/search?q=' + encodeURIComponent(q));
      box.innerHTML = '';
      box.hidden = false;
      if (!data.users.length) {
        box.innerHTML = '<p class="empty-row">' + L('কাউকে পাওয়া যায়নি।', 'No one found.') + '</p>';
        return;
      }
      data.users.forEach((u) => {
        const row = document.createElement('div');
        row.className = 'circle-row';
        row.appendChild(avatarEl(u));
        const grow = document.createElement('div'); grow.className = 'grow';
        const b = document.createElement('b'); b.textContent = u.displayName;
        const small = document.createElement('small');
        const meta = ['@' + u.username];
        if (u.city) meta.push(u.city);
        if (u.mutualFriends) meta.push(u.mutualFriends + ' ' + L('জন সাধারণ বন্ধু', 'mutual friends'));
        if (u.sharedInterests && u.sharedInterests.length) meta.push(u.sharedInterests.map(interestLabel).join(', '));
        if (u.bio) meta.push(u.bio);
        small.textContent = meta.join(' · ');
        grow.append(b, small);
        row.appendChild(grow);
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'btn btn-primary btn-sm';
        btn.textContent = u.isFriend ? L('চ্যাট', 'Chat') : L('যোগ করো', 'Add');
        btn.addEventListener('click', async () => {
          if (u.isFriend) { openCircleChat(u); return; }
          try {
            await api('/api/friends/request', { method: 'POST', body: { username: u.username } });
            btn.textContent = L('পাঠানো হয়েছে', 'Sent');
            btn.disabled = true;
            toast(L('অনুরোধ পাঠানো হয়েছে', 'Request sent'));
          } catch (e) {
            toast(e.message === 'already_friends' ? L('তোমরা ইতিমধ্যে বন্ধু।', 'You are already friends.') : L('অনুরোধ পাঠানো যায়নি।', 'Could not send request.'));
          }
        });
        row.appendChild(btn);
        box.appendChild(row);
      });
    } catch { /* ignore */ }
  }, 350);
});

// Fresh file input for every pick. DuckDuckGo/Android limited-photo access
// can return from the gallery without firing change on a reused hidden
// input; a newly-created input + input/change/cancel + focus polling makes
// the pick reliable, and an empty return now tells the user instead of
// silently doing nothing.
function pickFileFresh(accept, onFile) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = accept;
  input.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
  document.body.appendChild(input);
  let done = false; let leftPage = false;
  const finish = (file) => {
    if (done) return; done = true;
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVis);
    setTimeout(() => input.remove(), 4000);
    if (file && file.size) onFile(file);
    else toast(L('ছবিটা পাওয়া যায়নি। আবার চেষ্টা করো, ফটো অনুমতি দাও।', 'No photo received. Try again and allow photo access.'));
  };
  const check = () => { const f = input.files && input.files[0]; if (f) finish(f); };
  const onBlur = () => { leftPage = true; };
  const onFocus = () => {
    if (!leftPage) return; // picker still open / spurious focus: never time out
    [250, 800, 1800].forEach((ms) => setTimeout(check, ms));
    setTimeout(() => { if (!document.hidden) finish(input.files && input.files[0]); }, 2600);
  };
  const onVis = () => { if (document.hidden) leftPage = true; else onFocus(); };
  input.addEventListener('input', check);
  input.addEventListener('change', check);
  input.addEventListener('cancel', () => finish(null));
  window.addEventListener('focus', onFocus);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVis);
  input.click();
}
function bindFreshPicker(labelId, accept, onFile) {
  const label = $(labelId); if (!label) return;
  label.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); pickFileFresh(accept, onFile); });
}

// profile photo + bio + language
let profileAvatarData = undefined;
function readFileDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error || new Error('read_failed'));
    r.readAsDataURL(file);
  });
}
// Copy the picked file's bytes BEFORE clearing the input. On DuckDuckGo /
// some Android browsers, clearing <input type=file> (or returning from the
// gallery) revokes the original File, so createObjectURL(file) afterwards
// silently produced nothing — the photo just vanished with no editor.
async function copyPickedFile(file) {
  try {
    const buf = await file.arrayBuffer();
    if (buf && buf.byteLength) return new Blob([buf], { type: file.type || 'image/jpeg' });
  } catch { /* fall through */ }
  return file;
}
function loadImageSrc(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('decode_failed'));
    img.src = src;
  });
}
async function decodePhoto(blob) {
  const dataUrl = await readFileDataURL(blob);
  const img = await loadImageSrc(dataUrl);
  return { img, dataUrl };
}
async function compressImage(file, maxSide, quality) {
  const { img } = await decodePhoto(file);
  let media = null;
  for (const [side, q] of [[maxSide, quality], [Math.round(maxSide * 0.8), 0.62], [400, 0.52]]) {
    const scale = Math.min(1, side / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    media = canvas.toDataURL('image/jpeg', q);
    if (media.length <= 420000) break;
  }
  return media;
}
async function handleProfilePick(picked) {
  if (!picked || !picked.size) { toast(L('ছবিটা পাওয়া যায়নি। আবার চেষ্টা করো।', 'No photo received. Try again.')); return; }
  const file = await copyPickedFile(picked);
  try { profileAvatarData = await compressImage(file, 320, 0.78); }
  catch { toast(L('এই ছবিটা খোলা যাচ্ছে না। অন্য ছবি দাও।', 'Could not open that photo. Try another one.')); return; }
  $('settingsAvatar').replaceChildren(avatarEl({ displayName: $('profileDisplay').value, avatar: profileAvatarData }, 'avatar-initial avatar-lg'));
  toast(L('ছবি তৈরি। Save profile চাপো।', 'Photo ready. Tap Save profile.'));
}
bindFreshPicker('profileFileLabel', 'image/*', handleProfilePick);
$('profileFile').addEventListener('input', (e) => handleProfilePick(e.target.files && e.target.files[0]));
$('profileFile').addEventListener('change', (e) => handleProfilePick(e.target.files && e.target.files[0]));
$('profileSaveBtn').addEventListener('click', async () => {
  try {
    const body = { displayName: $('profileDisplay').value.trim(), bio: $('profileBio').value.trim(),
      city: $('profileCity').value.trim(),
      interests: [...document.querySelectorAll('#interestChips .tag-chip.is-active')].map((c) => c.dataset.interest) };
    store.set('ochena_blur_photos', $('blurPhotosToggle').checked);
    store.set('ochena_quiet', $('quietToggle').checked);
    if (profileAvatarData !== undefined) body.avatar = profileAvatarData;
    const data = await api('/api/profile', { method: 'POST', body });
    circleMe = data.user;
    profileAvatarData = undefined;
    const newLang = $('profileLang').value === 'bn' ? 'bn' : 'en';
    if (newLang !== lang) { lang = newLang; applyLang(); restartMock(); }
    toast(L('প্রোফাইল সেভ হয়েছে', 'Profile saved'));
    $('settingsOverlay').hidden = true;
    loadCircle();
  } catch {
    toast(L('প্রোফাইল সেভ হয়নি।', 'Profile could not be saved.'));
  }
});
// circle chat: text / image / voice note
let circleReadBy = {};
let replyToMsg = null;
let onceArmed = false;
function loadCircleSoon() { if (!$('circleOverlay').hidden && $('circleChat').hidden) loadCircle(); }

// Voice notes: media arrives as a data URL. Play via a Blob URL (CSP-safe,
// reliable on Android Chrome / Safari) with real play/pause state.
let playingVoice = null; // { audio, reset }
function dataUrlToBlobUrl(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const mime = (dataUrl.slice(5, comma).split(';')[0]) || 'audio/webm';
  const bin = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}
function fmtDur(sec) {
  if (!sec || !isFinite(sec)) return '0:00';
  const t = Math.max(0, Math.round(sec));
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
}
function buildVoiceNote(m) {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'voice-note';
  btn.setAttribute('aria-label', L('ভয়েস নোট চালাও', 'Play voice note'));
  const disc = document.createElement('span');
  disc.className = 'voice-disc';
  disc.innerHTML = icon('play', 16);
  const bars = document.createElement('span');
  bars.className = 'voice-bars';
  bars.innerHTML = '<i></i>'.repeat(22);
  const label = document.createElement('span');
  label.className = 'voice-dur';
  label.textContent = fmtDur(m.duration);
  btn.append(disc, bars, label);
  const barEls = [...bars.children];
  let audio = null; let blobUrl = null;
  const paint = () => {
    const total = (audio && isFinite(audio.duration) && audio.duration) || m.duration || 0;
    const ratio = total && audio ? Math.min(1, audio.currentTime / total) : 0;
    barEls.forEach((b, i) => b.classList.toggle('played', ratio > 0 && i / barEls.length < ratio));
    label.textContent = audio && !audio.paused ? fmtDur(audio.currentTime) : fmtDur(total);
  };
  const reset = () => { disc.innerHTML = icon('play', 16); btn.classList.remove('playing'); paint(); };
  btn.addEventListener('click', async () => {
    if (audio && !audio.paused) { audio.pause(); reset(); return; }
    if (playingVoice && playingVoice.audio !== audio) { playingVoice.audio.pause(); playingVoice.reset(); }
    if (!audio) {
      try { blobUrl = dataUrlToBlobUrl(m.media); } catch { blobUrl = m.media; }
      audio = new Audio(blobUrl);
      audio.preload = 'auto';
      audio.addEventListener('timeupdate', paint);
      audio.addEventListener('loadedmetadata', paint);
      audio.addEventListener('ended', () => { if (playingVoice && playingVoice.audio === audio) playingVoice = null; reset(); });
      audio.addEventListener('error', () => { reset(); toast(L('ভয়েস নোটটা চালানো গেল না।', 'Could not play this voice note.')); });
    }
    try {
      await audio.play();
      playingVoice = { audio, reset };
      disc.innerHTML = icon('pause', 15);
      btn.classList.add('playing');
      paint();
    } catch {
      reset();
      toast(L('ভয়েস নোটটা চালানো গেল না।', 'Could not play this voice note.'));
    }
  });
  return btn;
}
function buildCircleMsg(m) {
  const mine = circleMe && m.from === circleMe.id;
  const wrap = document.createElement('div');
  wrap.className = 'circle-msg-wrap' + (mine ? ' mine' : '');
  wrap.dataset.id = m.id;
  wrap._msg = m;
  if (!mine && circleChatWith) wrap.appendChild(avatarEl(circleChatWith, 'avatar-initial avatar-sm'));
  const div = document.createElement('div');
  div.className = 'circle-msg' + (mine ? ' mine' : '') + (m.kind === 'sticker' ? ' sticker' : '');
  if (m.deleted) {
    const p = document.createElement('span');
    p.className = 'deleted-msg';
    p.textContent = L('মেসেজটা মুছে ফেলা হয়েছে', 'Message deleted');
    div.appendChild(p);
  } else if (m.kind === 'once') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'once-bubble';
    const onceLabel = m.viewedAt
      ? L('খোলা হয়েছে', 'Opened')
      : mine ? L('একবার-দেখা ছবি পাঠানো হয়েছে', 'View-once photo sent')
      : L('একবার দেখার ছবি — ট্যাপ করো', 'View-once photo — tap to view');
    btn.innerHTML = icon(m.viewedAt ? 'eyeOff' : 'eye', 18) + '<span></span>';
    btn.querySelector('span').textContent = onceLabel;
    btn.disabled = !!m.viewedAt || mine;
    btn.addEventListener('click', () => openOnce(m));
    div.appendChild(btn);
  } else if (m.kind === 'image' && m.media) {
    const img = document.createElement('img');
    img.src = m.media; img.alt = ''; img.className = 'circle-msg-img';
    if (!mine && store.get('ochena_blur_photos', false)) {
      img.classList.add('blurred');
      img.title = L('দেখতে ট্যাপ করো', 'Tap to view');
      img.addEventListener('click', (e) => { e.stopPropagation(); img.classList.remove('blurred'); });
    }
    div.appendChild(img);
  } else if (m.kind === 'voice' && m.media) {
    div.appendChild(buildVoiceNote(m));
  }
  if (!m.deleted && m.replyTo) {
    const orig = $('circleMessages').querySelector(`[data-id="${CSS.escape(m.replyTo)}"]`);
    const quote = document.createElement('span');
    quote.className = 'reply-quote';
    quote.textContent = orig && orig._msg ? (orig._msg.text || L('ছবি', 'Photo')) : L('মেসেজ', 'Message');
    div.prepend(quote);
  }
  if (!m.deleted && m.text) {
    const p = document.createElement('span');
    p.textContent = m.text;
    div.appendChild(p);
  }
  const reactions = Object.values(m.reactions || {});
  if (reactions.length) {
    const r = document.createElement('span');
    r.className = 'msg-reactions';
    r.textContent = reactions.join(' ');
    div.appendChild(r);
  }
  const time = document.createElement('small');
  time.className = 'circle-msg-time';
  let ticks = '';
  if (mine) {
    const seenAt = circleChatWith ? (circleReadBy[circleChatWith.id] || 0) : 0;
    ticks = seenAt >= m.ts ? ' ✓✓' : ' ✓';
  }
  time.textContent = fmtTime(m.ts) + (m.editedAt ? ' · ' + L('এডিট করা', 'edited') : '') + ticks;
  if (mine && ticks.includes('✓✓')) time.classList.add('seen-ticks');
  div.appendChild(time);
  if (!m.deleted) {
    div.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      showMsgMenu(m, div);
    });
  }
  wrap.appendChild(div);
  return wrap;
}
function showMsgMenu(m, anchor) {
  document.querySelectorAll('.msg-menu').forEach((x) => x.remove());
  const menu = document.createElement('div');
  menu.className = 'msg-menu';
  ['❤️', '😂', '😮', '🔥', '👍'].forEach((emoji) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = emoji;
    b.addEventListener('click', async () => {
      menu.remove();
      try {
        const data = await api('/api/messages/' + circleChatWith.id + '/react', { method: 'POST', body: { messageId: m.id, emoji } });
        const wrap = $('circleMessages').querySelector(`[data-id="${CSS.escape(m.id)}"]`);
        if (wrap) wrap.replaceWith(buildCircleMsg(data.message));
      } catch { /* ignore */ }
    });
    menu.appendChild(b);
  });
  const pin = document.createElement('button');
  pin.type = 'button'; pin.innerHTML = icon('pin', 15); pin.setAttribute('aria-label', L('পিন করো', 'Pin'));
  pin.addEventListener('click', async () => {
    menu.remove();
    try {
      const data = await api('/api/messages/' + circleChatWith.id + '/pin', { method: 'POST', body: { messageId: m.id } });
      circlePinnedId = data.pinnedId; renderPinned();
      toast(circlePinnedId ? L('পিন করা হয়েছে', 'Pinned') : L('পিন সরানো হয়েছে', 'Unpinned'));
    } catch { /* ignore */ }
  });
  menu.appendChild(pin);
  const reply = document.createElement('button');
  reply.type = 'button'; reply.innerHTML = icon('reply', 15); reply.setAttribute('aria-label', L('রিপ্লাই', 'Reply'));
  reply.addEventListener('click', () => {
    menu.remove();
    replyToMsg = m;
    $('replyBar').hidden = false;
    $('replyBarText').textContent = m.text || L('ছবি', 'Photo');
    $('circleInput').focus();
  });
  menu.appendChild(reply);
  if (circleMe && m.from === circleMe.id && m.kind === 'text') {
    const edit = document.createElement('button');
    edit.type = 'button'; edit.innerHTML = icon('edit', 15); edit.setAttribute('aria-label', L('এডিট', 'Edit'));
    edit.addEventListener('click', async () => {
      menu.remove();
      const text = prompt(L('মেসেজ এডিট করো', 'Edit message'), m.text);
      if (!text || text.trim() === m.text) return;
      try {
        const data = await api('/api/messages/' + circleChatWith.id + '/edit', { method: 'POST', body: { messageId: m.id, text: text.trim() } });
        const wrap = $('circleMessages').querySelector(`[data-id="${CSS.escape(m.id)}"]`);
        if (wrap) wrap.replaceWith(buildCircleMsg(data.message));
      } catch { toast(L('এডিট করা যায়নি (১৫ মিনিটের মধ্যে হতে হবে)।', 'Edit failed (within 15 minutes only).')); }
    });
    menu.appendChild(edit);
  }
  if (circleMe && m.from === circleMe.id) {
    const del = document.createElement('button');
    del.type = 'button'; del.innerHTML = icon('trash', 15); del.setAttribute('aria-label', L('মুছো', 'Delete'));
    del.addEventListener('click', async () => {
      menu.remove();
      try {
        const data = await api('/api/messages/' + circleChatWith.id + '/delete', { method: 'POST', body: { messageId: m.id } });
        const wrap = $('circleMessages').querySelector(`[data-id="${CSS.escape(m.id)}"]`);
        if (wrap) wrap.replaceWith(buildCircleMsg(data.message));
      } catch { /* ignore */ }
    });
    menu.appendChild(del);
  }
  anchor.appendChild(menu);
  setTimeout(() => document.addEventListener('click', function off(e) {
    if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', off); }
  }), 10);
}
$('replyCancel').addEventListener('click', () => { replyToMsg = null; $('replyBar').hidden = true; });
// view-once viewer: blur when tab hidden, notify on supported screenshot signals
let onceCurrent = null;
async function openOnce(m) {
  try {
    const data = await api('/api/messages/' + circleChatWith.id + '/once-view', { method: 'POST', body: { messageId: m.id } });
    onceCurrent = m;
    $('onceImg').src = data.media;
    $('onceViewer').hidden = false;
    m.viewedAt = Date.now();
    const wrap = $('circleMessages').querySelector(`[data-id="${CSS.escape(m.id)}"]`);
    if (wrap) wrap.replaceWith(buildCircleMsg(m));
  } catch {
    toast(L('ছবিটা আর নেই — একবারই দেখা যায়।', 'That photo is gone — it could only be viewed once.'));
  }
}
function closeOnce() {
  $('onceViewer').hidden = true;
  $('onceImg').src = '';
  onceCurrent = null;
}
$('onceClose').addEventListener('click', closeOnce);
function onceScreenshotSignal() {
  if (!onceCurrent || !circleChatWith) return;
  api('/api/messages/' + circleChatWith.id + '/once-screenshot', { method: 'POST', body: { messageId: onceCurrent.id } }).catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  $('onceImg').classList.toggle('once-blur', document.hidden);
  if (document.hidden) onceScreenshotSignal();
});
window.addEventListener('blur', () => { $('onceImg').classList.add('once-blur'); });
window.addEventListener('focus', () => { $('onceImg').classList.remove('once-blur'); });
document.addEventListener('keyup', (e) => { if (e.key === 'PrintScreen') onceScreenshotSignal(); });
$('circleOnceBtn').addEventListener('click', () => {
  onceArmed = !onceArmed;
  $('circleOnceBtn').classList.toggle('recording', onceArmed);
  toast(onceArmed
    ? L('একবার-দেখা মোড চালু — এবার ছবি বেছে পাঠাও।', 'View-once on — now pick a photo to send.')
    : L('একবার-দেখা মোড বন্ধ।', 'View-once off.'));
  if (onceArmed) $('circleFile').click();
});
// emoji + sticker tray
const EMOJIS = ['😀','😂','🥰','😍','😎','🤔','😢','😡','👍','👏','🔥','❤️','🎉','☕','🌙','⭐'];
const STICKERS = ['🥳','🤗','🫡','😴','🤯','🥺','😇','🤠'];
(function buildTray() {
  const tray = $('emojiTray');
  EMOJIS.forEach((e) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = e;
    b.addEventListener('click', () => { $('circleInput').value += e; $('circleInput').focus(); });
    tray.appendChild(b);
  });
  const label = document.createElement('span');
  label.className = 'tray-label';
  label.textContent = 'Stickers';
  tray.appendChild(label);
  STICKERS.forEach((e) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sticker-btn'; b.textContent = e;
    b.addEventListener('click', () => { tray.hidden = true; sendCirclePayload({ kind: 'sticker', text: e }); });
    tray.appendChild(b);
  });
})();
$('circleEmojiBtn').addEventListener('click', () => { $('emojiTray').hidden = !$('emojiTray').hidden; });
function appendCircleMsg(m) {
  const box = $('circleMessages');
  if (box.querySelector(`[data-id="${CSS.escape(m.id)}"]`)) return;
  box.appendChild(buildCircleMsg(m));
  box.scrollTop = box.scrollHeight;
}
async function openCircleChat(user) {
  circleChatWith = user;
  $('circleChat').hidden = false;
  $('circleChatTitle').textContent = user.displayName;
  $('circleChatSub').textContent = user.online ? L('এখন অনলাইনে', 'Active now')
    : user.lastSeen ? L('শেষ দেখা ', 'Last seen ') + fmtTime(user.lastSeen) : '@' + user.username;
  $('circleChatAvatar').replaceChildren(avatarEl(user));
  $('circleMessages').dataset.theme = store.get('ochena_theme_' + user.id, '');
  circlePinnedId = null; circleDisappearMs = 0; renderPinned();
  $('circleMessages').innerHTML = '';
  try {
    const data = await api('/api/messages/' + user.id);
    circleReadBy = data.readBy || {};
    circlePinnedId = data.pinnedId || null; circleDisappearMs = data.disappearMs || 0;
    data.messages.forEach(appendCircleMsg);
    renderPinned();
  } catch { /* ignore */ }
  clearInterval(circlePoll);
  circlePoll = setInterval(async () => {
    if ($('circleOverlay').hidden || !circleChatWith || $('circleChat').hidden) { clearInterval(circlePoll); return; }
    try {
      const data = await api('/api/messages/' + circleChatWith.id);
      const prevSeen = circleChatWith ? (circleReadBy[circleChatWith.id] || 0) : 0;
      circleReadBy = data.readBy || {};
      data.messages.forEach(appendCircleMsg);
      if (circleChatWith && (circleReadBy[circleChatWith.id] || 0) > prevSeen) {
        document.querySelectorAll('.circle-msg-time').forEach((el) => {
          if (el.textContent.includes('✓') && !el.textContent.includes('✓✓')) { el.textContent += '✓'; el.classList.add('seen-ticks'); }
        });
      }
      if (data.otherOnline !== undefined) {
        $('circleChatSub').textContent = data.otherOnline ? L('এখন অনলাইনে', 'Active now')
          : data.otherLastSeen ? L('শেষ দেখা ', 'Last seen ') + fmtTime(data.otherLastSeen) : '@' + circleChatWith.username;
      }
    } catch { /* ignore */ }
  }, 5000);
  $('circleChat').scrollIntoView({ behavior: 'smooth' });
}
$('circleChatBack').addEventListener('click', () => {
  $('circleChat').hidden = true;
  circleChatWith = null;
  clearInterval(circlePoll);
  loadCircle();
});
function closeCircleChatMenu() { $('circleChatMenu').hidden = true; $('circleChatMenuBtn').setAttribute('aria-expanded', 'false'); }
$('circleChatMenuBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const open = $('circleChatMenu').hidden;
  $('circleChatMenu').hidden = !open;
  $('circleChatMenuBtn').setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => { if (!e.target.closest('#circleChat .menu-wrap')) closeCircleChatMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeCircleChatMenu(); $('chatMenu').hidden = true; } });
$('circleReportBtn').addEventListener('click', async () => {
  if (!circleChatWith) return;
  closeCircleChatMenu();
  try {
    await api('/api/users/report', { method: 'POST', body: { userId: circleChatWith.id, reason: 'abuse' } });
    toast(L('রিপোর্ট পাঠানো হয়েছে।', 'Report sent.'));
  } catch { toast(L('রিপোর্ট পাঠানো যায়নি।', 'Report failed.')); }
});
$('circleBlockBtn').addEventListener('click', () => {
  if (!circleChatWith) return;
  closeCircleChatMenu();
  const target = circleChatWith;
  showConfirm('ban', L('ব্লক করবে?', 'Block this person?'),
    L('ব্লক করলে বন্ধুত্ব শেষ হবে এবং সে আর তোমাকে খুঁজে পাবে না।', 'Blocking ends the friendship and they will no longer find you.'),
    L('ব্লক করো', 'Block'), L('থাক', 'Cancel'),
    async () => {
      try {
        await api('/api/users/block', { method: 'POST', body: { userId: target.id } });
        $('circleChat').hidden = true;
        circleChatWith = null;
        toast(L('ব্লক করা হয়েছে।', 'Blocked.'));
        loadCircle();
      } catch { toast(L('ব্লক করা যায়নি।', 'Block failed.')); }
    }, () => {});
});
async function sendCirclePayload(payload) {
  if (!circleChatWith) return;
  if (replyToMsg) { payload.replyTo = replyToMsg.id; replyToMsg = null; $('replyBar').hidden = true; }
  try {
    const data = await api('/api/messages/' + circleChatWith.id, { method: 'POST', body: payload });
    appendCircleMsg(data.message);
    return true;
  } catch (e) {
    const code = e && e.message;
    toast(code === 'bad_image' || code === 'bad_audio'
      ? L('ফাইলটা বেশি বড় বা এই ধরন চলবে না। ছোট করে আবার দাও।', 'That file is too large or unsupported. Try a smaller one.')
      : L('মেসেজটা পাঠানো যায়নি (ব্যক্তিগত তথ্য/লিংক আটকে যায়)।', 'Message blocked (personal details/links are filtered).'));
    return false;
  }
}
async function sendCircleMsg() {
  const text = $('circleInput').value.trim();
  if (!text) return;
  $('circleInput').value = '';
  sendCirclePayload({ text });
}
$('circleSendBtn').addEventListener('click', sendCircleMsg);
$('circleInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendCircleMsg(); });
let typingSentAt = 0;
$('circleInput').addEventListener('input', () => {
  if (!circleChatWith || Date.now() - typingSentAt < 2500) return;
  typingSentAt = Date.now();
  wsSend({ type: 'circle_typing', to: circleChatWith.id, on: true });
});
let circlePickAt = 0;
async function handleCirclePick(picked) {
  if (!picked || !picked.size) { toast(L('ছবিটা পাওয়া যায়নি। আবার চেষ্টা করো, ফটো অনুমতি দাও।', 'No photo received. Try again and allow photo access.')); return; }
  const sig = picked.name + ':' + picked.size + ':' + picked.lastModified;
  if (handleCirclePick._sig === sig && Date.now() - circlePickAt < 1500) return; // input+change double-fire
  handleCirclePick._sig = sig; circlePickAt = Date.now();
  if (picked.type && !picked.type.startsWith('image/')) {
    toast(L('শুধু ছবি পাঠানো যাবে।', 'Only photos can be sent here.'));
    return;
  }
  toast(L('ছবি পেয়েছি, পাঠাচ্ছি…', 'Photo received, sending…'));
  const file = await copyPickedFile(picked); // bytes first
  try {
    const media = (file.type === 'image/gif' && file.size <= 330000)
      ? await readFileDataURL(file)
      : await compressImage(file, 720, 0.72);
    const ok = await sendCirclePayload({ kind: onceArmed ? 'once' : 'image', media });
    if (ok) {
      toast(L('ছবি পাঠানো হয়েছে', 'Photo sent'));
      if (onceArmed) { onceArmed = false; $('circleOnceBtn').classList.remove('recording'); }
    }
  } catch {
    toast(L('ছবিটা পাঠানো যায়নি। আবার চেষ্টা করো।', 'Photo could not be sent. Please try again.'));
  }
}
// Native label+input only for circle photo: DuckDuckGo/Android returns
// reliably to a real in-DOM input; JS-created offscreen inputs + focus
// polling never delivered the file there. No editor step: pick = send.
async function circleFileChanged(e) {
  const input = e.target;
  const file = input.files && input.files[0];
  try { await handleCirclePick(file); }
  finally { try { input.value = ''; } catch { /* ignore */ } }
}
$('circleFile').addEventListener('change', circleFileChanged); // change only: input+change double-fire cleared input mid-copy
let voiceRecorder = null;
$('circleMicBtn').addEventListener('click', async () => {
  if (voiceRecorder && voiceRecorder.state === 'recording') { voiceRecorder.stop(); return; }
  if (!navigator.mediaDevices || !window.MediaRecorder) {
    toast(L('এই ব্রাউজারে ভয়েস নোট চলবে না।', 'Voice notes are not supported in this browser.'));
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    const started = Date.now();
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
      .find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    voiceRecorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    voiceRecorder.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    voiceRecorder.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      $('circleMicBtn').classList.remove('recording');
      const type = (voiceRecorder.mimeType || mime || 'audio/webm').split(';')[0] === 'audio/x-m4a'
        ? 'audio/mp4' : (voiceRecorder.mimeType || mime || 'audio/webm');
      const blob = new Blob(chunks, { type });
      const secs = (Date.now() - started) / 1000;
      if (!blob.size || secs < 0.4) { toast(L('রেকর্ড হয়নি। আরেকটু লম্বা করে বলো।', 'Nothing recorded. Hold a little longer.')); return; }
      if (blob.size > 650000) { toast(L('ভয়েস নোটটা বেশি বড়। ছোট করে বলো।', 'Voice note too large. Keep it shorter.')); return; }
      const reader = new FileReader();
      reader.onload = () => sendCirclePayload({ kind: 'voice', media: reader.result, duration: secs });
      reader.readAsDataURL(blob);
    };
    voiceRecorder.start(250);
    $('circleMicBtn').classList.add('recording');
    toast(L('রেকর্ড হচ্ছে… থামাতে আবার মাইক চাপো।', 'Recording… tap the mic again to send.'));
    setTimeout(() => { if (voiceRecorder && voiceRecorder.state === 'recording') voiceRecorder.stop(); }, 60000);
  } catch {
    toast(L('মাইক্রোফোনের অনুমতি লাগবে।', 'Microphone permission is needed.'));
  }
});
// stories: friends only, photo/video/text, 24h, viewer list, react, reply
let storyMedia = null;
async function handleStoryPick(picked) {
  if (!picked || !picked.size) { toast(L('ফাইলটা পাওয়া যায়নি। আবার চেষ্টা করো।', 'No file received. Try again.')); return; }
  const file = await copyPickedFile(picked);
  try {
    if (file.type.startsWith('video/')) {
      if (file.size > 2600000) { toast(L('ভিডিওটা বেশি বড় (সর্বোচ্চ ~২.৫ MB)।', 'Video too large (max ~2.5 MB).')); return; }
      storyMedia = await readFileDataURL(file);
      toast(L('ভিডিও তৈরি। Post চাপো।', 'Video ready. Tap Post.'));
    } else {
      storyMedia = await compressImage(file, 720, 0.72);
      toast(L('ছবি তৈরি। Post চাপো।', 'Photo ready. Tap Post.'));
    }
  } catch {
    toast(L('এই ফাইলটা খোলা যাচ্ছে না। অন্য ছবি/ভিডিও দাও।', 'Could not open that file. Try another photo/video.'));
  }
}
bindFreshPicker('storyFileLabel', 'image/*,video/mp4,video/webm', handleStoryPick);
$('storyFile').addEventListener('input', (e) => handleStoryPick(e.target.files && e.target.files[0]));
$('storyFile').addEventListener('change', (e) => handleStoryPick(e.target.files && e.target.files[0]));
$('storyPostBtn').addEventListener('click', async () => {
  try {
    await api('/api/stories', { method: 'POST', body: { text: $('storyText').value.trim(), media: storyMedia } });
    $('storyText').value = ''; storyMedia = null; $('storyFile').value = '';
    toast(L('স্টোরি পোস্ট হয়েছে', 'Story posted'));
    loadStories();
  } catch (e) {
    toast(e.message === 'too_large'
      ? L('ভিডিওটা বেশি বড়।', 'Video too large.')
      : L('স্টোরি পোস্ট হয়নি। লেখা, ছবি বা ভিডিও দাও।', 'Story failed. Add text, a photo or a video.'));
  }
});
async function loadStories() {
  try {
    const data = await api('/api/stories');
    circleStoriesCache = data.stories;
    const row = $('storiesRow');
    row.innerHTML = '';
    const addBtn = document.createElement('button');
    addBtn.type = 'button'; addBtn.className = 'story-item story-add-item';
    const ring = document.createElement('span');
    ring.className = 'story-ring story-ring-add';
    ring.appendChild(avatarEl(circleMe, 'avatar-initial story-avatar'));
    const plus = document.createElement('span');
    plus.className = 'story-plus-badge'; plus.textContent = '+';
    ring.appendChild(plus);
    const addSmall = document.createElement('small'); addSmall.textContent = L('তোমার স্টোরি', 'Your story');
    addBtn.append(ring, addSmall);
    addBtn.addEventListener('click', () => $('storyText').focus());
    row.appendChild(addBtn);
    // one ring per person, newest story first
    const seen = new Set();
    data.stories.forEach((st) => {
      if (seen.has(st.userId)) return;
      seen.add(st.userId);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'story-item';
      const r = document.createElement('span'); r.className = 'story-ring';
      r.appendChild(avatarEl({ displayName: st.displayName, avatar: st.avatar }, 'avatar-initial story-avatar'));
      const small = document.createElement('small');
      small.textContent = circleMe && st.userId === circleMe.id ? L('তুমি', 'You') : st.displayName;
      btn.append(r, small);
      btn.addEventListener('click', () => openStory(st));
      row.appendChild(btn);
    });
  } catch { /* ignore */ }
}
async function openStory(st) {
  currentStory = st;
  const viewer = $('storyViewer');
  viewer.hidden = false;
  $('storyViewAvatar').replaceChildren(avatarEl({ displayName: st.displayName, avatar: st.avatar }));
  $('storyViewName').textContent = st.displayName;
  $('storyViewTime').textContent = fmtTime(st.ts);
  const body = $('storyViewBody');
  body.innerHTML = '';
  const media = st.media || st.image;
  if (st.kind === 'video' && media) {
    const v = document.createElement('video');
    v.src = media; v.autoplay = true; v.playsInline = true; v.controls = true;
    body.appendChild(v);
  } else if (media) {
    const img = document.createElement('img');
    img.src = media; img.alt = '';
    body.appendChild(img);
  }
  $('storyViewText').textContent = st.text || '';
  const mine = circleMe && st.userId === circleMe.id;
  $('storyReplyRow').hidden = mine;
  $('storyReactRow').hidden = mine;
  const reactRow = $('storyReactRow');
  reactRow.innerHTML = '';
  ['❤️', '😂', '😮', '😢', '🔥', '👏'].forEach((emoji) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'story-react-btn' + (st.myReaction === emoji ? ' is-active' : '');
    btn.textContent = emoji;
    btn.addEventListener('click', async () => {
      try {
        await api('/api/stories/' + st.id + '/react', { method: 'POST', body: { emoji } });
        st.myReaction = emoji;
        reactRow.querySelectorAll('.story-react-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
        toast(emoji);
      } catch { /* ignore */ }
    });
    reactRow.appendChild(btn);
  });
  const viewersBox = $('storyViewers');
  viewersBox.hidden = true;
  viewersBox.innerHTML = '';
  try {
    const data = await api('/api/stories/' + st.id + '/view', { method: 'POST', body: {} });
    if (mine) {
      const viewers = data.viewers || st.viewers || [];
      const reactions = data.reactions || st.reactions || {};
      viewersBox.hidden = false;
      const head = document.createElement('strong');
      head.textContent = viewers.length + ' ' + L('জন দেখেছে', 'viewers');
      viewersBox.appendChild(head);
      viewers.forEach((v) => {
        const line = document.createElement('div');
        line.className = 'story-viewer-line';
        line.appendChild(avatarEl(v, 'avatar-initial avatar-sm'));
        const name = document.createElement('span');
        name.textContent = v.displayName + ' (@' + v.username + ')';
        line.appendChild(name);
        const r = Object.values(reactions).find((x) => x.username === v.username);
        if (r) { const e = document.createElement('span'); e.textContent = r.emoji; line.appendChild(e); }
        viewersBox.appendChild(line);
      });
      if (!viewers.length) {
        const p = document.createElement('p');
        p.textContent = L('এখনো কেউ দেখেনি।', 'No viewers yet.');
        viewersBox.appendChild(p);
      }
    }
  } catch { /* ignore */ }
  const bar = $('storyProgressBar');
  bar.style.animation = 'none';
  void bar.offsetWidth;
  bar.style.animation = '';
  clearTimeout(storyTimer);
  storyTimer = setTimeout(closeStory, 15000);
}
function closeStory() {
  $('storyViewer').hidden = true;
  currentStory = null;
  clearTimeout(storyTimer);
  const v = $('storyViewBody').querySelector('video');
  if (v) v.pause();
}
$('storyViewClose').addEventListener('click', closeStory);
$('storyViewer').addEventListener('click', (e) => { if (e.target === $('storyViewer')) closeStory(); });
$('storyReplyBtn').addEventListener('click', async () => {
  const text = $('storyReplyInput').value.trim();
  if (!text || !currentStory) return;
  try {
    await api('/api/stories/' + currentStory.id + '/reply', { method: 'POST', body: { text } });
    $('storyReplyInput').value = '';
    toast(L('রিপ্লাই পাঠানো হয়েছে', 'Reply sent'));
    closeStory();
  } catch {
    toast(L('রিপ্লাই পাঠানো যায়নি।', 'Reply failed.'));
  }
});
// ---------- anonymous voice/video calls (WebRTC peer-to-peer) ----------
// Media goes directly browser-to-browser. The server only relays the
// invite/accept/decline/end + SDP/ICE signals between the matched pair.
// No name/number is shown — the other side is always just "Stranger"
// (or your friend's local nickname in a friend chat). Either side can
// decline or end; Next/Leave/Report/Block/disconnect end the call too.
let call = null; // {id,kind,role,state,pc,local,remote,startedAt,...}
const CALL_RING_MS = 30000;

function callPartnerName() {
  if (call && call.friendName) return call.friendName;
  if (partner && partner.kind === 'friend') {
    const f = friends.find((x) => x.id === partner.id);
    if (f) return f.name;
  }
  return L('অচেনা একজন', 'Stranger');
}
function fmtCallTime(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}
function renderCall() {
  const ov = $('callOverlay');
  if (!call) { ov.hidden = true; return; }
  ov.hidden = false;
  $('callTitle').textContent = callPartnerName();
  const status = {
    calling: call.kind === 'video'
      ? L('ভিডিও কল যাচ্ছে…', 'Video calling…') : L('কল যাচ্ছে…', 'Calling…'),
    ringing: call.kind === 'video'
      ? L('তোমাকে ভিডিও কল করছেন', 'Incoming video call') : L('তোমাকে কল করছেন', 'Incoming voice call'),
    connecting: L('সংযোগ হচ্ছে…', 'Connecting…'),
    active: call.kind === 'video' ? L('ভিডিও কল চলছে', 'Video call') : L('কল চলছে', 'Voice call'),
  }[call.state] || '';
  $('callStatus').textContent = status;
  $('callTimer').hidden = call.state !== 'active';
  $('callAcceptBtn').hidden = call.state !== 'ringing';
  $('callDeclineBtn').hidden = call.state !== 'ringing';
  $('callEndBtn').hidden = call.state === 'ringing';
  const inCall = call.state === 'connecting' || call.state === 'active';
  $('callMuteBtn').hidden = !inCall;
  $('callCamBtn').hidden = !inCall;
  $('callSpeakerBtn').hidden = !inCall;
  $('callSwitchBtn').hidden = !inCall || call.kind !== 'video';
  $('callMuteBtn').classList.toggle('is-off', !!call.muted);
  $('callCamBtn').classList.toggle('is-off', !!call.camOff);
  const hasRemoteVideo = !!(call.remote && call.remote.getVideoTracks().some((tr) => tr.enabled && tr.readyState === 'live'));
  $('remoteVideo').hidden = !hasRemoteVideo;
  $('callPlaceholder').classList.toggle('on-video', hasRemoteVideo);
  const hasLocalVideo = !!(call.local && call.local.getVideoTracks().length && !call.camOff);
  $('localVideo').hidden = !hasLocalVideo;
  $('callHint').textContent = call.state === 'ringing'
    ? L('রাজি হলেই কল শুরু হবে। নাম বা নম্বর দেখা যাবে না।', 'The call starts only if you accept. No name or number is shown.')
    : L('কল সরাসরি দুই ব্রাউজারের মধ্যে যায়, রেকর্ড হয় না। শোনা না গেলে স্পিকার/ভলিউম বাড়াও।',
        'Calls go directly between browsers and are not recorded. If you cannot hear, raise the volume / use speaker.');
}
function stopRingTone() {
  if (call && call.ringToneTimer) { clearInterval(call.ringToneTimer); call.ringToneTimer = null; }
}
function startRingTone() {
  stopRingTone();
  beep(740);
  if (call) call.ringToneTimer = setInterval(() => beep(740), 1800);
}
async function getCallMedia(kind) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('unsupported');
  }
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: kind === 'video' ? { facingMode: call && call.facing ? call.facing : 'user', width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } : false,
  });
}
function mediaErrorText(err) {
  if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
    return L('ক্যামেরা/মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজারের সেটিংস থেকে অনুমতি দিলে কল করা যাবে।',
             'Camera/microphone permission was denied. Allow it in your browser settings to make calls.');
  }
  if (err && (err.name === 'NotFoundError' || err.name === 'OverconstrainedError')) {
    return L('ক্যামেরা বা মাইক্রোফোন পাওয়া যায়নি।', 'No camera or microphone was found.');
  }
  return L('কল শুরু করা যায়নি। আবার চেষ্টা করো।', 'The call could not start. Please try again.');
}

function createPeer() {
  const pc = new RTCPeerConnection({ iceServers });
  call.pc = pc;
  call.remote = new MediaStream();
  $('remoteVideo').srcObject = call.remote;
  if (call.local) {
    $('localVideo').srcObject = call.local;
    call.local.getTracks().forEach((tr) => pc.addTrack(tr, call.local));
  }
  pc.ontrack = (ev) => {
    ev.streams[0].getTracks().forEach((tr) => {
      if (!call.remote.getTracks().includes(tr)) call.remote.addTrack(tr);
      tr.onunmute = () => renderCall();
      tr.onended = () => renderCall();
    });
    if (call.state === 'connecting') { call.state = 'active'; call.startedAt = call.startedAt || Date.now(); startCallTimer(); }
    renderCall();
  };
  pc.onicecandidate = (ev) => {
    if (ev.candidate && call) {
      wsSend({ type: 'call_signal', callId: call.id, signal: { candidate: ev.candidate.toJSON() } });
    }
  };
  // Perfect negotiation: callee is "polite" and rolls back on glare.
  pc.onnegotiationneeded = async () => {
    if (!call || call.pc !== pc || call.state === 'ringing' || call.state === 'calling') return;
    try {
      call.makingOffer = true;
      await pc.setLocalDescription();
      if (call && call.pc === pc) {
        wsSend({ type: 'call_signal', callId: call.id, signal: { sdp: pc.localDescription } });
      }
    } catch { /* renegotiation will retry on next change */ } finally {
      if (call) call.makingOffer = false;
    }
  };
  pc.oniceconnectionstatechange = () => {
    if (!call || call.pc !== pc) return;
    if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
      call.iceRestarts = 0;
      if (call.state === 'connecting') { call.state = 'active'; call.startedAt = call.startedAt || Date.now(); startCallTimer(); }
      renderCall();
    } else if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
      // Brief network drop: try an ICE restart before giving up.
      if (call.iceRestarts < 2) {
        call.iceRestarts += 1;
        $('callStatus').textContent = L('সংযোগ আবার চেষ্টা হচ্ছে…', 'Reconnecting call…');
        setTimeout(async () => {
          if (!call || call.pc !== pc) return;
          try {
            const offer = await pc.createOffer({ iceRestart: true });
            await pc.setLocalDescription(offer);
            wsSend({ type: 'call_signal', callId: call.id, signal: { sdp: pc.localDescription } });
          } catch { /* fall through to end below */ }
        }, 1200);
      } else {
        toast(L('কলের সংযোগ ছিন্ন হয়েছে।', 'The call connection was lost.'));
        endCallLocal('ice_failed', true);
      }
    } else if (pc.iceConnectionState === 'closed') {
      renderCall();
    }
  };
  return pc;
}
function startCallTimer() {
  if (!call || call.timer) return;
  const tick = () => {
    if (call && call.startedAt) $('callTimer').textContent = fmtCallTime(Date.now() - call.startedAt);
  };
  tick();
  call.timer = setInterval(tick, 1000);
}

async function startFriendCall(user, kind) {
  if (!user) return;
  circleChatWith = circleChatWith || user;
  await startCall(kind, user);
}
async function startCall(kind, friendUser) {
  if (!friendUser && (state !== 'chatting' || !partner)) return;
  if (call) { toast(L('ইতিমধ্যে একটা কল চলছে।', 'A call is already in progress.')); return; }
  let local;
  try {
    local = await getCallMedia(kind);
  } catch (err) {
    toast(mediaErrorText(err));
    return;
  }
  if (!friendUser && (state !== 'chatting' || !partner)) { local.getTracks().forEach((tr) => tr.stop()); return; }
  call = {
    id: (crypto.randomUUID ? crypto.randomUUID() : 'call' + Date.now()),
    kind, role: 'caller', state: 'calling', local, pc: null, remote: null,
    muted: false, camOff: kind !== 'video', startedAt: 0, iceRestarts: 0,
    makingOffer: false, ignoreOffer: false, pendingCandidates: [],
    friendId: friendUser ? friendUser.id : null,
    friendName: friendUser ? friendUser.displayName : null,
  };
  renderCall();
  startRingTone();
  wsSend({ type: 'call_invite', callId: call.id, kind, ...(friendUser ? { to: friendUser.id } : {}) });
  call.ringTimer = setTimeout(() => {
    if (call && call.state === 'calling') {
      wsSend({ type: 'call_cancel', callId: call.id });
      toast(L('অপরজন কল ধরেননি।', 'They did not answer.'));
      sysLine(L('কল ধরা হয়নি।', 'Call not answered.'));
      endCallLocal('timeout');
    }
  }, CALL_RING_MS);
}
function onCallInvite(msg) {
  if (!msg.from && (state !== 'chatting' || !partner)) return;
  if (call) { wsSend({ type: 'call_decline', callId: msg.callId, reason: 'busy' }); return; }
  call = {
    id: msg.callId, kind: msg.kind === 'video' ? 'video' : 'voice',
    role: 'callee', state: 'ringing', local: null, pc: null, remote: null,
    muted: false, camOff: msg.kind !== 'video', startedAt: 0, iceRestarts: 0,
    makingOffer: false, ignoreOffer: false, pendingCandidates: [],
    friendId: msg.from ? msg.from.id : null,
    friendName: msg.from ? msg.from.displayName : null,
  };
  if (msg.from) { circleChatWith = msg.from; }
  renderCall();
  startRingTone();
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  call.ringTimer = setTimeout(() => {
    if (call && call.state === 'ringing') {
      wsSend({ type: 'call_decline', callId: call.id, reason: 'declined' });
      sysLine(L('কলটা ধরা হয়নি।', 'You missed the call.'));
      endCallLocal('timeout');
    }
  }, CALL_RING_MS);
}
async function acceptCall() {
  if (!call || call.state !== 'ringing') return;
  stopRingTone();
  clearTimeout(call.ringTimer);
  let local;
  try {
    local = await getCallMedia(call.kind);
  } catch (err) {
    wsSend({ type: 'call_decline', callId: call.id, reason: 'media_denied' });
    toast(mediaErrorText(err));
    endCallLocal('media_denied');
    return;
  }
  if (!call) { local.getTracks().forEach((tr) => tr.stop()); return; }
  call.local = local;
  call.state = 'connecting';
  createPeer();
  renderCall();
  wsSend({ type: 'call_accept', callId: call.id });
}
async function onCallAccepted(msg) {
  if (!call || call.id !== msg.callId || call.role !== 'caller') return;
  stopRingTone();
  clearTimeout(call.ringTimer);
  call.state = 'connecting';
  const pc = createPeer();
  renderCall();
  try {
    call.makingOffer = true;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    wsSend({ type: 'call_signal', callId: call.id, signal: { sdp: pc.localDescription } });
  } catch {
    toast(L('কল শুরু করা যায়নি। আবার চেষ্টা করো।', 'The call could not start. Please try again.'));
    endCallLocal('offer_failed', true);
  } finally {
    if (call) call.makingOffer = false;
  }
}
async function onCallSignal(msg) {
  if (!call || call.id !== msg.callId || !msg.signal) return;
  if (!call.pc) createPeer();
  const pc = call.pc;
  try {
    if (msg.signal.sdp) {
      const desc = msg.signal.sdp;
      const polite = call.role === 'callee';
      const offerCollision = desc.type === 'offer'
        && (call.makingOffer || pc.signalingState !== 'stable');
      call.ignoreOffer = !polite && offerCollision;
      if (call.ignoreOffer) return;
      await pc.setRemoteDescription(desc);
      // Flush ICE candidates that arrived before the remote description.
      const queued = call.pendingCandidates.splice(0);
      for (const cand of queued) { try { await pc.addIceCandidate(cand); } catch { /* stale */ } }
      if (desc.type === 'offer') {
        await pc.setLocalDescription();
        wsSend({ type: 'call_signal', callId: call.id, signal: { sdp: pc.localDescription } });
      }
      if (call.state === 'connecting' && pc.signalingState === 'stable') {
        call.startedAt = call.startedAt || Date.now();
      }
    } else if (msg.signal.candidate) {
      if (!pc.remoteDescription) { call.pendingCandidates.push(msg.signal.candidate); return; }
      try { await pc.addIceCandidate(msg.signal.candidate); } catch (err) {
        if (!call.ignoreOffer) throw err;
      }
    }
  } catch {
    // A bad/stale signal must not kill the chat; ICE restart may recover.
  }
  renderCall();
}
function onCallDeclined(msg) {
  if (!call || call.id !== msg.callId) return;
  toast(msg.reason === 'media_denied'
    ? L('অপরজনের ক্যামেরা/মাইক্রোফোনের অনুমতি নেই, তাই কল হয়নি।', 'They have no camera/microphone permission, so the call could not start.')
    : msg.reason === 'busy'
      ? L('অপরজন এখন ব্যস্ত আছেন।', 'They are busy right now.')
      : L('অপরজন কলটা ধরতে চাননি।', 'They declined the call.'));
  sysLine(L('কলটা ধরা হয়নি।', 'Call declined.'));
  endCallLocal('declined');
}
function onCallCancelled(msg) {
  if (!call || call.id !== msg.callId) return;
  sysLine(L('অপরজন কলটা বাতিল করেছেন।', 'They cancelled the call.'));
  endCallLocal('cancelled');
}
function onCallEnded(msg) {
  if (!call || call.id !== msg.callId) return;
  const dur = call.startedAt ? fmtCallTime(Date.now() - call.startedAt) : null;
  sysLine(dur ? L(`কল শেষ হয়েছে · ${dur}`, `Call ended · ${dur}`) : L('কল শেষ হয়েছে।', 'Call ended.'));
  endCallLocal('ended');
}
function onCallError(msg) {
  if (msg.code === 'busy') toast(L('ইতিমধ্যে একটা কল চলছে।', 'A call is already in progress.'));
  else if (msg.code === 'rate') toast(L('অনেকবার কল করা হয়েছে। একটু পরে আবার চেষ্টা করো।', 'Too many call attempts. Try again in a little while.'));
  else if (msg.code === 'offline') toast(L('বন্ধু এখন অনলাইনে নেই। পরে আবার কল করো।', 'Your friend is offline right now. Try again later.'));
  else if (msg.code === 'not_friend') toast(L('শুধু বন্ধুদেরই কল করা যায়।', 'You can only call friends.'));
  else if (msg.code === 'not_matched') toast(L('কল করতে আগে একজন অচেনা মানুষের সাথে চ্যাটে থাকতে হবে।', 'You need to be in a one-to-one chat to call.'));
  if (call && (!msg.callId || msg.callId === call.id)
      && ['busy', 'rate', 'not_matched', 'no_call', 'offline', 'not_friend'].includes(msg.code)
      && call.state !== 'active') {
    endCallLocal('error');
  }
}
// notify=true also tells the partner (call_end / call_cancel).
function recordCallHistory(c, reason) {
  try {
    const hist = store.get('ochena_call_history', []);
    hist.unshift({ name: callPartnerName(), kind: c.kind, role: c.role, reason,
      duration: c.startedAt ? Math.round((Date.now() - c.startedAt) / 1000) : 0, ts: Date.now() });
    store.set('ochena_call_history', hist.slice(0, 30));
  } catch { /* ignore */ }
}
function renderCallHistory() {
  const box = $('callHistoryList');
  if (!box) return;
  const hist = store.get('ochena_call_history', []);
  box.innerHTML = '';
  if (!hist.length) { box.innerHTML = '<p class="empty-row">' + L('এখনো কোনো কল নেই।', 'No calls yet.') + '</p>'; return; }
  hist.forEach((h) => {
    const row = document.createElement('div');
    row.className = 'circle-row';
    const grow = document.createElement('div'); grow.className = 'grow';
    const b = document.createElement('b');
    b.innerHTML = icon(h.kind === 'video' ? 'video' : 'phone', 15) + '<span></span>';
    b.querySelector('span').textContent = h.name;
    const small = document.createElement('small');
    small.textContent = (h.role === 'caller' ? L('আউটগোয়িং', 'Outgoing') : L('ইনকামিং', 'Incoming'))
      + (h.duration ? ' · ' + fmtCallTime(h.duration * 1000) : ' · ' + L('ধরা হয়নি', 'missed/declined'));
    grow.append(b, small);
    const time = document.createElement('small');
    time.textContent = fmtTime(h.ts);
    row.append(grow, time);
    box.appendChild(row);
  });
}
function endCallLocal(reason, notify = false) {
  if (!call) return;
  const c = call;
  recordCallHistory(c, reason);
  call = null;
  stopRingTone();
  clearTimeout(c.ringTimer);
  if (c.timer) clearInterval(c.timer);
  if (notify) {
    wsSend({ type: c.state === 'calling' ? 'call_cancel' : 'call_end', callId: c.id });
  }
  if (c.local) c.local.getTracks().forEach((tr) => { try { tr.stop(); } catch { /* noop */ } });
  if (c.remote) c.remote.getTracks().forEach((tr) => { try { tr.stop(); } catch { /* noop */ } });
  if (c.pc) { try { c.pc.close(); } catch { /* noop */ } }
  $('localVideo').srcObject = null;
  $('remoteVideo').srcObject = null;
  $('callOverlay').hidden = true;
}

$('voiceCallBtn').addEventListener('click', () => startCall('voice'));
$('videoCallBtn').addEventListener('click', () => startCall('video'));
$('callAcceptBtn').addEventListener('click', acceptCall);
$('callDeclineBtn').addEventListener('click', () => {
  if (!call) return;
  wsSend({ type: 'call_decline', callId: call.id, reason: 'declined' });
  sysLine(L('কলটা ধরা হয়নি।', 'Call declined.'));
  endCallLocal('declined');
});
$('callEndBtn').addEventListener('click', () => {
  if (!call) return;
  const dur = call.startedAt ? fmtCallTime(Date.now() - call.startedAt) : null;
  endCallLocal('ended', true);
  sysLine(dur ? L(`কল শেষ হয়েছে · ${dur}`, `Call ended · ${dur}`) : L('কল শেষ হয়েছে।', 'Call ended.'));
});
$('callSpeakerBtn').addEventListener('click', async () => {
  const v = $('remoteVideo');
  call.speaker = !call.speaker;
  $('callSpeakerBtn').classList.toggle('is-off', !call.speaker);
  if (v.setSinkId) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const speaker = devices.find((d) => d.kind === 'audiooutput' && /speaker/i.test(d.label));
      await v.setSinkId(call.speaker && speaker ? speaker.deviceId : '');
      toast(call.speaker ? L('স্পিকার চালু', 'Speaker on') : L('স্পিকার বন্ধ', 'Speaker off'));
      return;
    } catch { /* fall through */ }
  }
  v.volume = call.speaker ? 1 : 0.45;
  toast(L('এই ব্রাউজারে স্পিকার বদলানো যায় না — ভলিউম ঠিক করা হয়েছে।', 'Speaker switching is not supported here — volume adjusted instead.'));
});
$('callSwitchBtn').addEventListener('click', async () => {
  if (!call || !call.pc) return;
  call.facing = call.facing === 'environment' ? 'user' : 'environment';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: call.facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    const track = stream.getVideoTracks()[0];
    const sender = call.pc.getSenders().find((sd) => sd.track && sd.track.kind === 'video');
    if (sender) await sender.replaceTrack(track);
    const old = call.local.getVideoTracks()[0];
    if (old) { call.local.removeTrack(old); old.stop(); }
    call.local.addTrack(track);
    $('localVideo').srcObject = call.local;
    $('localVideo').style.transform = call.facing === 'user' ? 'scaleX(-1)' : 'none';
    renderCall();
  } catch {
    toast(L('ক্যামেরা বদলানো যায়নি।', 'Could not switch camera.'));
  }
});
$('callMuteBtn').addEventListener('click', () => {
  if (!call || !call.local) return;
  call.muted = !call.muted;
  call.local.getAudioTracks().forEach((tr) => { tr.enabled = !call.muted; });
  renderCall();
});
$('callCamBtn').addEventListener('click', async () => {
  if (!call || !call.local) return;
  const videoTracks = call.local.getVideoTracks();
  if (videoTracks.length) {
    call.camOff = !call.camOff;
    videoTracks.forEach((tr) => { tr.enabled = !call.camOff; });
    if (!call.camOff) call.kind = 'video';
    renderCall();
    return;
  }
  // Voice call -> turn camera on: add a video track and renegotiate.
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    if (!call) { stream.getTracks().forEach((tr) => tr.stop()); return; }
    const track = stream.getVideoTracks()[0];
    call.local.addTrack(track);
    call.kind = 'video';
    call.camOff = false;
    if (call.pc) call.pc.addTrack(track, call.local); // fires negotiationneeded
    $('localVideo').srcObject = call.local;
    renderCall();
  } catch (err) {
    toast(mediaErrorText(err));
  }
});


// ---------- interests, pinned, disappearing, themes, icebreaker, photo editor ----------
const INTEREST_LIST = [
  ['music','গান','Music'],['movies','সিনেমা','Movies'],['cricket','ক্রিকেট','Cricket'],
  ['football','ফুটবল','Football'],['travel','ভ্রমণ','Travel'],['food','খাবার','Food'],
  ['books','বই','Books'],['gaming','গেমিং','Gaming'],['photography','ছবি তোলা','Photography'],
  ['poetry','কবিতা','Poetry'],['tech','টেক','Tech'],['nature','প্রকৃতি','Nature'],
];
function interestLabel(id) {
  const f = INTEREST_LIST.find((x) => x[0] === id);
  return f ? L(f[1], f[2]) : id;
}
function renderInterestChips(selected) {
  const box = $('interestChips'); if (!box) return;
  box.innerHTML = '';
  INTEREST_LIST.forEach(([id]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tag-chip' + (selected.includes(id) ? ' is-active' : '');
    b.dataset.interest = id; b.textContent = interestLabel(id);
    b.addEventListener('click', () => {
      const active = box.querySelectorAll('.tag-chip.is-active').length;
      if (!b.classList.contains('is-active') && active >= 6) { toast(L('সর্বোচ্চ ৬টা আগ্রহ', 'Up to 6 interests')); return; }
      b.classList.toggle('is-active');
    });
    box.appendChild(b);
  });
}
let circlePinnedId = null;
let circleDisappearMs = 0;
function disappearLabel() {
  const map = { 0: L('মুছে যাওয়া মেসেজ: বন্ধ', 'Disappearing messages: off'),
    3600000: L('মেসেজ ১ ঘণ্টা পর মুছবে', 'Messages disappear after 1 hour'),
    86400000: L('মেসেজ ২৪ ঘণ্টা পর মুছবে', 'Messages disappear after 24 hours'),
    604800000: L('মেসেজ ৭ দিন পর মুছবে', 'Messages disappear after 7 days') };
  return map[circleDisappearMs] || map[0];
}
function renderPinned() {
  const bar = $('pinnedBar'); if (!bar) return;
  if (!circlePinnedId) { bar.hidden = true; return; }
  const wrap = $('circleMessages').querySelector(`[data-id="${CSS.escape(circlePinnedId)}"]`);
  bar.hidden = false;
  $('pinnedText').textContent = wrap && wrap._msg ? (wrap._msg.text || L('ছবি/ভয়েস', 'Photo/voice')) : L('পিন করা মেসেজ', 'Pinned message');
  bar.onclick = () => { if (wrap) wrap.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
}
const ICE_PROMPTS = [
  ['আজকের সবচেয়ে ভালো মুহূর্ত কোনটা ছিল?', 'What was the best moment of your day?'],
  ['ছোটবেলার কোন স্মৃতিটা এখনো হাসায়?', 'Which childhood memory still makes you smile?'],
  ['চা নাকি কফি — আর কেন?', 'Tea or coffee — and why?'],
  ['সুযোগ পেলে কোন শহরে এক সপ্তাহ কাটাতে?', 'Which city would you spend a week in?'],
  ['শেষ কোন গানটা বারবার শুনেছ?', 'What song have you had on repeat?'],
  ['একটা নতুন জিনিস শিখতে চাইলে কী শিখতে?', 'What new skill would you learn instantly?'],
  ['বৃষ্টির দিনে প্রিয় কাজ কী?', 'Favourite rainy-day thing to do?'],
  ['কোন খাবারে বাড়ির কথা মনে পড়ে?', 'Which food reminds you of home?'],
];
$('circleIceBtn').addEventListener('click', () => {
  closeCircleChatMenu();
  const q = ICE_PROMPTS[Math.floor(Math.random() * ICE_PROMPTS.length)];
  $('circleInput').value = L(q[0], q[1]);
  $('circleInput').focus();
});
$('circleDisappearBtn').addEventListener('click', async () => {
  closeCircleChatMenu();
  if (!circleChatWith) return;
  const opts = [0, 3600000, 86400000, 604800000];
  const next = opts[(opts.indexOf(circleDisappearMs) + 1) % opts.length];
  try {
    const data = await api('/api/messages/' + circleChatWith.id + '/settings', { method: 'POST', body: { disappearMs: next } });
    circleDisappearMs = data.disappearMs;
    toast(disappearLabel());
  } catch { toast(L('সেট করা যায়নি।', 'Could not set that.')); }
});
$('circleThemeBtn').addEventListener('click', () => {
  closeCircleChatMenu();
  if (!circleChatWith) return;
  const themes = ['', 'rose', 'ocean', 'forest', 'sunset'];
  const cur = $('circleMessages').dataset.theme || '';
  const next = themes[(themes.indexOf(cur) + 1) % themes.length];
  $('circleMessages').dataset.theme = next;
  store.set('ochena_theme_' + circleChatWith.id, next);
  toast(next ? L('থিম: ', 'Theme: ') + next : L('থিম: ডিফল্ট', 'Theme: default'));
});
$('circleVoiceCallBtn').addEventListener('click', () => startFriendCall(circleChatWith, 'voice'));
$('circleVideoCallBtn').addEventListener('click', () => startFriendCall(circleChatWith, 'video'));
// photo editor: filters + square crop, applied on canvas before send
let photoEditFile = null;
let photoFilter = 'none';
const PHOTO_FILTERS = [
  ['none','আসল','Original','none'],['warm','উষ্ণ','Warm','sepia(.35) saturate(1.3)'],
  ['cool','ঠান্ডা','Cool','hue-rotate(15deg) saturate(1.1)'],['mono','সাদা-কালো','Mono','grayscale(1)'],
  ['vivid','উজ্জ্বল','Vivid','saturate(1.6) contrast(1.1)'],
];
let photoEditDataUrl = null;
async function openPhotoEditor(file) {
  photoEditFile = file; photoFilter = 'none'; photoEditDataUrl = null;
  $('photoSquare').checked = false;
  const img = $('photoEditorImg');
  img.removeAttribute('src'); img.style.filter = 'none';
  $('photoSendBtn').disabled = true;
  const row = $('photoFilterRow'); row.innerHTML = '';
  PHOTO_FILTERS.forEach(([id, bn, en, css]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tag-chip' + (id === 'none' ? ' is-active' : '');
    b.textContent = L(bn, en);
    b.addEventListener('click', () => {
      photoFilter = id; img.style.filter = css;
      row.querySelectorAll('.tag-chip').forEach((c) => c.classList.toggle('is-active', c === b));
    });
    row.appendChild(b);
  });
  $('photoEditor').hidden = false; // show preview sheet immediately
  try {
    const decoded = await decodePhoto(file);
    if (photoEditFile !== file) return; // cancelled / replaced meanwhile
    photoEditDataUrl = decoded.dataUrl;
    img.src = decoded.dataUrl;
    $('photoSendBtn').disabled = false;
  } catch {
    closePhotoEditor();
    toast(L('এই ছবিটা খোলা যাচ্ছে না। JPG/PNG ছবি দাও।', 'Could not open that photo. Try a JPG/PNG.'));
  }
}
function closePhotoEditor() {
  $('photoEditor').hidden = true;
  $('photoEditorImg').removeAttribute('src');
  photoEditFile = null; photoEditDataUrl = null;
  if (onceArmed) { onceArmed = false; $('circleOnceBtn').classList.remove('recording'); }
}
$('photoCancelBtn').addEventListener('click', closePhotoEditor);
$('photoSendBtn').addEventListener('click', async () => {
  if (!photoEditFile || !photoEditDataUrl) return;
  const wasOnce = onceArmed;
  const btn = $('photoSendBtn'); btn.disabled = true;
  try {
    const img = await loadImageSrc(photoEditDataUrl);
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if ($('photoSquare').checked) {
      const side = Math.min(img.width, img.height);
      sx = (img.width - side) / 2; sy = (img.height - side) / 2; sw = sh = side;
    }
    const f = PHOTO_FILTERS.find((x) => x[0] === photoFilter);
    let media = null;
    for (const [maxSide, quality] of [[720, 0.72], [640, 0.62], [512, 0.55], [400, 0.48]]) {
      const scale = Math.min(1, maxSide / Math.max(sw, sh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(sw * scale)); canvas.height = Math.max(1, Math.round(sh * scale));
      const ctx = canvas.getContext('2d');
      if (f && f[3] !== 'none') { try { ctx.filter = f[3]; } catch { /* filter unsupported */ } }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      media = canvas.toDataURL('image/jpeg', quality);
      if (media.length <= 420000) break;
    }
    const ok = await sendCirclePayload({ kind: wasOnce ? 'once' : 'image', media });
    if (ok) { closePhotoEditor(); toast(L('ছবি পাঠানো হয়েছে', 'Photo sent')); }
    else btn.disabled = false; // keep preview so user can retry
  } catch {
    btn.disabled = false;
    toast(L('ছবিটা পাঠানো যায়নি। আবার Send চাপো।', 'Photo could not be sent. Tap Send again.'));
  }
});

/* ---------- PWA: installable app ----------
   Service worker caches only the static shell (see /sw.js); chat/API
   traffic always goes to the network. The Install button is always shown
   (except once installed / on iOS Safari): Chrome does not always fire
   beforeinstallprompt promptly, so hiding the button until then left
   users with nothing to tap. With a captured prompt the tap opens the
   native install dialog; without one it shows the manual Chrome-menu
   steps. iOS Safari has no prompt, so it gets the Add to Home Screen hint. */
(function initPwa() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const btn = $('installBtn');
  const hint = $('installHint');
  let deferredPrompt = null;

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => { /* app still works without it */ });
    });
  }

  if (standalone) return; // already installed — no button, no hint

  const ua = navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);

  function showHint(key) {
    if (!hint) return;
    hint.dataset.i18n = key;
    hint.textContent = t(key);
    hint.hidden = false;
  }

  if (isIos && isSafari) {
    showHint('installHintIos');
  } else if (btn) {
    btn.hidden = false; // always tappable; prompt may arrive later
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (btn) btn.hidden = false;
    if (hint) hint.hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (btn) btn.hidden = true;
    if (hint) hint.hidden = true;
  });
  if (btn) {
    btn.addEventListener('click', async () => {
      if (!deferredPrompt) {
        // Chrome has not offered its prompt (yet) — manual steps instead.
        showHint('installHintChrome');
        return;
      }
      const promptEvent = deferredPrompt;
      deferredPrompt = null; // a prompt event can only be used once
      promptEvent.prompt();
      let outcome = null;
      try { outcome = (await promptEvent.userChoice).outcome; } catch { /* dismissed */ }
      if (outcome === 'accepted') {
        btn.hidden = true;
        if (hint) hint.hidden = true;
      }
      // Dismissed: keep the button — next tap shows the manual steps.
    });
  }
})();
