/* ورق — مولّد رسالة التحفيز
   كل شيء كيدار فالمتصفح: البيانات كتبقى فـlocalStorage، ما كاين لا سيرفر لا رفع.
   التصدير PDF كيدار بالطباعة ديال المتصفح (@media print فـprint.css)
   باش يبقى تشكيل العربية ووصل الحروف سليمين. */
'use strict';

const KEY = 'waraq_lettre_v1';
const LANGS = ['ar', 'fr', 'en'];
const TONES = ['formel', 'direct', 'chaleureux'];
const SOURCES = ['', 'linkedin', 'annonce', 'site', 'reco', 'spontane', 'autre'];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const MONTHS = {
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'],
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};

/* النصوص اللي كتظهر بين قوسين ملي كيكون الحقل خاوي. ما كنخترعوش قيمة. */
const PH = {
  ar: { name: 'الاسم الكامل', poste: 'المسمى الوظيفي' },
  fr: { name: 'Nom complet', poste: 'Intitulé du poste' },
  en: { name: 'Full name', poste: 'Job title' }
};
const ph = (lang, key) => `<span class="ph">[${esc(PH[lang][key])}]</span>`;

const SRC_LABELS = [
  { v: '', t: '— اختر —' },
  { v: 'linkedin', t: 'إعلان على LinkedIn' },
  { v: 'annonce', t: 'إعلان منشور (موقع، مجموعة، جريدة…)' },
  { v: 'site', t: 'موقع الشركة الإلكتروني' },
  { v: 'reco', t: 'توصية من شخص داخل الشركة' },
  { v: 'spontane', t: 'ترشّح تلقائي، بلا إعلان' },
  { v: 'autre', t: 'مكان آخر / ما عرفتش' }
];

/* ================= الحالة ================= */
function blankState() {
  return {
    edit: 'ar', out: 'ar', tone: 'formel', sexe: 'm', variant: 0,
    d: {
      poste: { ar: '', intl: '' }, ent: { ar: '', intl: '' }, ville: { ar: '', intl: '' },
      source: '', ou: '',
      name: { ar: '', intl: '' }, mville: { ar: '', intl: '' }, tel: '', mail: '',
      date: todayISO(),
      hl: [{ ar: '', intl: '' }, { ar: '', intl: '' }, { ar: '', intl: '' }]
    },
    text: { ar: '', fr: '', en: '' },
    edited: { ar: false, fr: false, en: false }
  };
}

function todayISO() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function merge(base, saved) {
  if (Array.isArray(base)) {
    if (!Array.isArray(saved)) return base;
    if (!base.length) return saved.slice();
    return saved.map(item => merge(base[0], item));
  }
  if (!saved || typeof saved !== 'object') return typeof saved === typeof base ? saved : base;
  const out = Object.assign({}, base);
  for (const k of Object.keys(base)) {
    if (saved[k] === undefined) continue;
    if (Array.isArray(base[k])) out[k] = merge(base[k], saved[k]);
    else if (base[k] && typeof base[k] === 'object') out[k] = merge(base[k], saved[k]);
    else out[k] = saved[k];
  }
  return out;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blankState();
    const st = merge(blankState(), JSON.parse(raw));
    return sanitize(st);
  } catch (e) { return blankState(); }
}

/* حالة محفوظة من نسخة قديمة أو ناقصة: نُصلحها بدل ما نتعطّل */
function sanitize(st) {
  if (!LANGS.includes(st.out)) st.out = 'ar';
  if (!['ar', 'intl'].includes(st.edit)) st.edit = st.out === 'ar' ? 'ar' : 'intl';
  if (!TONES.includes(st.tone)) st.tone = 'formel';
  if (!['m', 'f'].includes(st.sexe)) st.sexe = 'm';
  if (!SOURCES.includes(st.d.source)) st.d.source = '';
  st.variant = Number.isFinite(+st.variant) ? Math.abs(+st.variant) % 3 : 0;
  if (!Array.isArray(st.d.hl)) st.d.hl = [];
  while (st.d.hl.length < 3) st.d.hl.push({ ar: '', intl: '' });
  st.d.hl = st.d.hl.slice(0, 3).map(h => ({ ar: String(h && h.ar || ''), intl: String(h && h.intl || '') }));
  for (const k of ['poste', 'ent', 'ville', 'name', 'mville']) {
    if (!st.d[k] || typeof st.d[k] !== 'object') st.d[k] = { ar: '', intl: '' };
  }
  for (const k of ['tel', 'mail', 'ou', 'date']) if (typeof st.d[k] !== 'string') st.d[k] = k === 'date' ? todayISO() : '';
  for (const l of LANGS) {
    if (typeof st.text[l] !== 'string') st.text[l] = '';
    st.edited[l] = !!st.edited[l];
  }
  return st;
}

let state = load();

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      const el = $('#save-state');
      if (el) { el.textContent = 'تم الحفظ ✓'; el.classList.add('saved'); }
    } catch (e) {
      const el = $('#save-state');
      if (el) el.textContent = 'تعذّر الحفظ في هذا المتصفح';
    }
  }, 250);
}

function toast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2400);
}

function getPath(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), state); }
function setPath(path, val) {
  const parts = path.split('.');
  let o = state;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts[parts.length - 1]] = val;
}

/* ================= محرّك النص ================= */
/* أرقام ورموز لاتينية وسط نص عربي: عزل LTR باش ما تنقلبش المجموعات */
const num = v => `<span class="num" dir="ltr">${v}</span>`;

const pick = (arr, k) => arr[((k % arr.length) + arr.length) % arr.length];
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

function fmtDate(iso, lang) {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!y || !mo || !d || mo > 12) return '';
  if (lang === 'ar') return `${d} ${MONTHS.ar[mo - 1]} ${y}`;
  if (lang === 'fr') return `${d} ${MONTHS.fr[mo - 1]} ${y}`;
  return `${d} ${MONTHS.en[mo - 1]} ${y}`;
}

function joinFacts(a, lang) {
  if (!a.length) return '';
  if (a.length === 1) return a[0];
  if (lang === 'ar') return a.join('، و');
  if (lang === 'fr') return a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1];
  return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
}

/* ---------- كيفاش وصل صاحب الطلب للعرض ---------- */
function srcAr(c) {
  const ou = c.ou;
  switch (c.source) {
    case 'linkedin':
      return { np: 'الإعلان الذي نشرتموه على LinkedIn', vp: 'قرأت إعلانكم على LinkedIn', ad: true };
    case 'annonce':
      return ou
        ? { np: `الإعلان الذي نشرتموه في ${ou}`, vp: `قرأت إعلانكم في ${ou}`, ad: true }
        : { np: 'الإعلان الذي نشرتموه', vp: 'قرأت إعلانكم', ad: true };
    case 'site':
      return { np: 'الإعلان المنشور على موقعكم الإلكتروني', vp: 'قرأت الإعلان على موقعكم الإلكتروني', ad: true };
    case 'reco':
      return {
        np: c.ent ? `توصية من أحد معارفي داخل ${c.ent}` : 'توصية من أحد معارفي داخل الشركة',
        vp: 'نصحني أحد معارفي بالتقدم إليكم', ad: false
      };
    default:
      return { np: null, vp: null, ad: false };
  }
}

function srcFr(c) {
  const ou = c.ou;
  switch (c.source) {
    case 'linkedin':
      return { np: "l'annonce que vous avez publiée sur LinkedIn", vp: "j'ai lu votre annonce sur LinkedIn", ad: true };
    case 'annonce':
      return ou
        ? { np: `l'annonce parue dans ${ou}`, vp: `j'ai lu votre annonce dans ${ou}`, ad: true }
        : { np: 'votre annonce', vp: "j'ai lu votre annonce", ad: true };
    case 'site':
      return { np: "l'annonce publiée sur votre site", vp: "j'ai lu l'annonce sur votre site", ad: true };
    case 'reco':
      return {
        np: c.ent ? `la recommandation d'une connaissance qui travaille chez ${c.ent}` : "la recommandation d'une connaissance qui travaille chez vous",
        vp: "une connaissance m'a conseillé de vous écrire", ad: false
      };
    default:
      return { np: null, vp: null, ad: false };
  }
}

function srcEn(c) {
  const ou = c.ou;
  switch (c.source) {
    case 'linkedin':
      return { np: 'the advert you posted on LinkedIn', vp: 'I saw your advert on LinkedIn', ad: true };
    case 'annonce':
      return ou
        ? { np: `the advert published in ${ou}`, vp: `I saw your advert in ${ou}`, ad: true }
        : { np: 'your advert', vp: 'I saw your advert', ad: true };
    case 'site':
      return { np: 'the advert on your website', vp: 'I saw the advert on your website', ad: true };
    case 'reco':
      return {
        np: c.ent ? `a recommendation from someone who works at ${c.ent}` : 'a recommendation from someone who works at your company',
        vp: 'someone I know suggested I write to you', ad: false
      };
    default:
      return { np: null, vp: null, ad: false };
  }
}

/* ---------- العربية ---------- */
function buildAr(c) {
  const poste = c.poste || ph('ar', 'poste');
  const entOr = c.ent || 'شركتكم';
  const src = srcAr(c);
  const v = c.v;
  const ragheb = c.sexe === 'f' ? 'راغبة' : 'راغباً';
  const motah = c.sexe === 'f' ? 'متاحة' : 'متاح';
  const said = c.sexe === 'f' ? 'سعيدة' : 'سعيد';
  const saidAcc = c.sexe === 'f' ? 'سعيدةً' : 'سعيداً';
  const motahAcc = c.sexe === 'f' ? 'متاحةً' : 'متاحاً';
  const mosta3id = c.sexe === 'f' ? 'مستعدة' : 'مستعد';

  const sender = [c.name || ph('ar', 'name')];
  if (c.ville) sender.push(c.ville);
  if (c.tel) sender.push('الهاتف: ' + num(c.tel));
  if (c.mail) sender.push('البريد: ' + num(c.mail));

  const dt = fmtDate(c.date, 'ar');
  const dateLine = dt ? (c.ville ? `${c.ville}، ${dt}` : dt) : '';

  const recip = [pick([
    'إلى السيد مدير الموارد البشرية',
    'إلى المسؤول عن التوظيف بشركتكم',
    'إلى قسم الموارد البشرية'
  ], v)];
  if (c.ent) recip.push(c.ent);
  if (c.vEnt) recip.push(c.vEnt);

  const greet = { formel: 'تحية طيبة وبعد،', direct: 'تحية طيبة،', chaleureux: 'السلام عليكم ورحمة الله،' }[c.tone];

  /* --- الفقرة الأولى: الطلب ومن أين وصلت الفرصة --- */
  let p1;
  if (c.source === 'spontane') {
    p1 = pick([
      `أتوجه إليكم مباشرة، ودون أن يكون هناك إعلان منشور، بطلب العمل في منصب ${poste} لدى ${entOr}.`,
      `أكتب إليكم دون أن يكون هناك إعلان مفتوح، ${ragheb} في العمل مع ${entOr} في منصب ${poste}.`,
      `أرغب في العمل مع ${entOr} في منصب ${poste}، وأتقدم إليكم بهذا الطلب من تلقاء نفسي.`
    ], v);
  } else if (c.source === 'reco') {
    p1 = pick([
      `نصحني أحد معارفي داخل ${entOr} بالتقدم إليكم، وها أنا أضع ملفي بين أيديكم لمنصب ${poste}.`,
      `بعد توصية من أحد معارفي داخل ${entOr}، أتقدم إليكم بطلبي هذا في منصب ${poste}.`,
      `تحدث إليّ أحد معارفي عن ${entOr}، ونصحني بالتقدم إلى منصب ${poste}، وهذا ملفي.`
    ], v);
  } else if (!src.ad) {
    p1 = pick([
      `أتقدم إليكم بطلبي هذا في منصب ${poste} لدى ${entOr}.`,
      `أضع بين أيديكم ملفي لمنصب ${poste} لدى ${entOr}.`,
      `أرغب في الانضمام إلى ${entOr} في منصب ${poste}، وأتقدم إليكم بطلبي هذا.`
    ], v);
  } else if (c.tone === 'formel') {
    p1 = pick([
      `اطلعت على ${src.np} بخصوص منصب ${poste}، وأتقدم إليكم بطلبي هذا ${ragheb} في الانضمام إلى ${entOr}.`,
      `بلغني ${src.np} لمنصب ${poste}، وأغتنم هذه الفرصة لأضع ملفي بين أيديكم، ${ragheb} في العمل مع ${entOr}.`,
      `تقدمت إليّ فرصة منصب ${poste} من خلال ${src.np}، فآثرت أن أتوجه إليكم مباشرة، ${ragheb} في الانضمام إلى فريق ${entOr}.`
    ], v);
  } else if (c.tone === 'direct') {
    p1 = pick([
      `أتقدم بطلب التوظيف في منصب ${poste} لدى ${entOr}، بعد أن اطلعت على ${src.np}.`,
      `أرغب في العمل معكم في منصب ${poste}. ${cap(src.vp)}، فرأيت أن أرسل ملفي إليكم.`,
      `أتقدم إليكم لمنصب ${poste} لدى ${entOr}. ${cap(src.vp)}، وهذا ملفي بين أيديكم.`
    ], v);
  } else {
    p1 = pick([
      `أكتب إليكم بخصوص منصب ${poste} في ${entOr}، بعد أن ${src.vp}. يسرّني أن أضع ملفي بين أيديكم.`,
      `لفت انتباهي ${src.np} لمنصب ${poste}، فرأيت أن أتقدم إليكم ${ragheb} في العمل معكم.`,
      `وصلني ${src.np} لمنصب ${poste}، ولم أتردد في الكتابة إليكم.`
    ], v);
  }

  /* --- الفقرة الثانية: النقاط اللي عطاها صاحب الطلب، بلا زيادة --- */
  let p2 = null;
  if (c.hl.length) {
    const facts = joinFacts(c.hl, 'ar');
    let lead, tail;
    if (c.tone === 'formel') {
      lead = pick([
        'وأود أن ألفت انتباهكم، في هذا السياق، إلى ما يلي:',
        'وفي ما يتصل بما أقدمه، أذكر ما يلي:',
        'أما عن العناصر التي أعتقد أنها تخدم المنصب، فهي:'
      ], v);
      tail = src.ad
        ? pick([
          'وأرى أن هذه العناصر تتلاءم مع ما يتطلبه المنصب.',
          'وهي عناصر قريبة مما ورد في الإعلان.',
          'وأعتقد أن هذا قريب مما تبحثون عنه في هذا المنصب.'
        ], v + 1)
        : pick([
          'وأرى أن هذه العناصر تخدم المنصب.',
          'وأعتقد أنها ستكون مفيدة للفريق الذي سأعمل معه.'
        ], v + 1);
    } else if (c.tone === 'direct') {
      lead = pick(['ملفي في سطرين:', 'ما أقدمه باختصار:', 'خلاصة ملفي:'], v);
      tail = pick(['وهي نقاط تخص ما يطلبه المنصب.', 'هذا ما أضيفه.'], v + 1);
    } else {
      lead = pick(['ما أحمله معي إلى هذا المنصب:', 'أضيف إلى ما سبق:', 'وهذه أمور أعتقد أنها تفيد الفريق:'], v);
      tail = pick([
        'وأظن أن هذه العناصر ستساعدني على الاندماج في فريقكم بسرعة.',
        'وأعتقد أنها ستكون مفيدة لكم من اليوم الأول.'
      ], v + 1);
    }
    p2 = `${lead} ${facts}. ${tail}`;
  }

  /* --- الفقرة الثالثة: الخاتمة --- */
  let p3;
  if (c.tone === 'formel') {
    p3 = pick([
      'يسعدني أن أحظى بفرصة مقابلة لمناقشة ملفي بتفصيل أكبر، وأضع نفسي رهن إشارتكم في التوقيت الذي يناسبكم.',
      `أبقى ${motahAcc} لمقابلة في التاريخ الذي تختارونه، وأشكركم على الوقت الذي خصصتموه لقراءة طلبي.`,
      `أرجو أن تنال رسالتي اهتمامكم، وأنا ${mosta3id} لتقديم أي توضيح إضافي، أو لحضور مقابلة في الوقت الذي يناسبكم.`
    ], v);
  } else if (c.tone === 'direct') {
    p3 = pick([
      `أنا ${motah} لمقابلة في أي وقت يناسبكم. شكراً على وقتكم.`,
      'أرجو أن تجدوا في ملفي ما يخدم المنصب. أنتظر ردكم بخصوص مقابلة.',
      `إن أردتم مقابلة، فأنا ${motah} في ما يناسبكم.`
    ], v);
  } else {
    p3 = pick([
      `سأكون ${saidAcc} بفرصة نتحدث فيها أكثر، في أي وقت يناسبكم.`,
      `أترك ملفي بين أيديكم، وأنا ${motah} لأي سؤال أو مقابلة.`,
      `سأكون ${saidAcc} لو تحدثنا أكثر عن المنصب وعن ما يمكنني أن أضيفه.`
    ], v);
  }

  const closing = {
    formel: 'وتفضلوا بقبول فائق عبارات التقدير والاحترام.',
    direct: 'مع تحياتي.',
    chaleureux: 'مع أطيب التحيات.'
  }[c.tone];

  return {
    sender, dateLine, recip,
    objet: `الموضوع: طلب توظيف في منصب ${poste}`,
    greet, paras: [p1, p2, p3].filter(Boolean), closing,
    sign: c.name || ph('ar', 'name')
  };
}

/* ---------- Français ---------- */
function buildFr(c) {
  const poste = c.poste || ph('fr', 'poste');
  const entOr = c.ent || 'votre entreprise';
  const src = srcFr(c);
  const v = c.v;
  const hx = c.sexe === 'f' ? 'heureuse' : 'heureux';
  const rv = c.sexe === 'f' ? 'ravie' : 'ravi';
  const dispo = c.sexe === 'f' ? 'disponible' : 'disponible';

  const sender = [c.name || ph('fr', 'name')];
  if (c.ville) sender.push(c.ville);
  if (c.tel) sender.push('Tél. : ' + num(c.tel));
  if (c.mail) sender.push('Courriel : ' + num(c.mail));

  const dt = fmtDate(c.date, 'fr');
  const dateLine = dt ? (c.ville ? `${c.ville}, le ${dt}` : `Le ${dt}`) : '';

  const recip = [pick([
    'À l\'attention du service recrutement',
    'À la direction des ressources humaines',
    'Au service des ressources humaines'
  ], v)];
  if (c.ent) recip.push(c.ent);
  if (c.vEnt) recip.push(c.vEnt);

  const greet = { formel: 'Madame, Monsieur,', direct: 'Bonjour,', chaleureux: 'Bonjour,' }[c.tone];

  let p1;
  if (c.source === 'spontane') {
    p1 = pick([
      `Je prends l'initiative de vous écrire pour vous proposer ma candidature au poste de ${poste} chez ${entOr}, sans annonce préalable de votre part.`,
      `Je vous adresse ma candidature au poste de ${poste} chez ${entOr}, sans qu'un poste ait été publié, parce que votre entreprise m'intéresse.`
    ], v);
  } else if (c.source === 'reco') {
    p1 = pick([
      `Une connaissance qui travaille chez ${entOr} m'a conseillé de vous écrire, et je vous adresse ma candidature au poste de ${poste}.`,
      `À la suite de la recommandation d'une connaissance qui travaille chez vous, je vous adresse ma candidature au poste de ${poste}.`
    ], v);
  } else if (!src.ad) {
    p1 = pick([
      `Je vous adresse ma candidature au poste de ${poste} chez ${entOr}.`,
      `Je souhaite rejoindre ${entOr} au poste de ${poste}, et je vous adresse mon dossier.`,
      `Je me permets de vous proposer ma candidature au poste de ${poste} chez ${entOr}.`
    ], v);
  } else if (c.tone === 'formel') {
    p1 = pick([
      `Je me permets de vous adresser ma candidature au poste de ${poste}, à la suite de ${src.np}.`,
      `Votre annonce pour le poste de ${poste} a retenu mon attention ; je vous adresse aujourd'hui ma candidature pour rejoindre ${entOr}.`,
      `Je vous écris pour vous proposer ma candidature au poste de ${poste}, après ${src.np}.`
    ], v);
  } else if (c.tone === 'direct') {
    p1 = pick([
      `Je vous adresse ma candidature pour le poste de ${poste} chez ${entOr}, après ${src.np}.`,
      `Je postule au poste de ${poste} chez ${entOr}. ${cap(src.vp)}.`,
      `Candidature au poste de ${poste} chez ${entOr} : ${src.vp}.`
    ], v);
  } else {
    p1 = pick([
      `Je vous écris au sujet du poste de ${poste} chez ${entOr}, après ${src.np}. Je serais ${rv} de rejoindre votre équipe.`,
      `Votre annonce pour le poste de ${poste} m'a donné envie de vous écrire, et de rejoindre ${entOr} si l'occasion se présente.`,
      `${cap(src.vp)}, et je me suis dit que le poste de ${poste} chez ${entOr} pouvait être le bon endroit pour la suite.`
    ], v);
  }

  let p2 = null;
  if (c.hl.length) {
    const facts = joinFacts(c.hl, 'fr');
    let lead, tail;
    if (c.tone === 'formel') {
      lead = pick([
        'Mon parcours peut se résumer ainsi :',
        'Les éléments suivants me semblent utiles au poste :',
        'Pour vous situer mon profil :'
      ], v);
      tail = src.ad
        ? pick([
          'Ces éléments me semblent proches de ce que le poste demande.',
          'Ils correspondent, je crois, aux exigences annoncées.',
          'J\'ai le sentiment qu\'ils répondent à ce que vous cherchez.'
        ], v + 1)
        : pick([
          'Ces éléments me semblent utiles au poste.',
          'J\'ai le sentiment qu\'ils peuvent servir votre équipe.'
        ], v + 1);
    } else if (c.tone === 'direct') {
      lead = pick(['En bref :', 'Ce que j\'apporte :', 'L\'essentiel de mon profil :'], v);
      tail = pick(['Directement en lien avec le poste.', 'C\'est ce que j\'ajoute à mon dossier.'], v + 1);
    } else {
      lead = pick(['Ce que j\'apporte :', 'Ce que je mets sur la table :', 'Quelques éléments que je crois utiles :'], v);
      tail = pick([
        'J\'ai le sentiment que ces éléments peuvent servir votre équipe.',
        'Je crois qu\'ils pourraient vous être utiles dès le départ.'
      ], v + 1);
    }
    p2 = `${lead} ${facts}. ${tail}`;
  }

  let p3;
  if (c.tone === 'formel') {
    p3 = pick([
      `Je serais ${hx} de vous rencontrer pour vous présenter mon parcours plus en détail, et je reste ${dispo} au moment qui vous conviendra.`,
      `Je me tiens à votre disposition pour un entretien, à la date qui vous arrangera, et vous remercie du temps consacré à ma candidature.`,
      `Je vous remercie de l'attention portée à ma candidature et reste ${dispo} pour tout complément d'information.`
    ], v);
  } else if (c.tone === 'direct') {
    p3 = pick([
      'Je suis disponible pour un entretien quand vous le souhaitez. Merci pour votre temps.',
      'Je peux vous rencontrer à la date qui vous convient. Dans l\'attente de votre réponse, merci.',
      'Un entretien me permettrait d\'aller plus loin. Je suis joignable quand vous voulez.'
    ], v);
  } else {
    p3 = pick([
      `Je serais ${rv} d'échanger avec vous, quand cela vous arrange.`,
      `Ce sera un plaisir de discuter du poste avec vous, à votre convenance.`,
      `Je reste joignable pour un échange, si le courant passe de votre côté aussi.`
    ], v);
  }

  const closing = {
    formel: 'Je vous prie d\'agréer, Madame, Monsieur, l\'expression de mes salutations distinguées.',
    direct: 'Cordialement,',
    chaleureux: 'Bien à vous,'
  }[c.tone];

  return {
    sender, dateLine, recip,
    objet: `Objet : candidature au poste de ${poste}`,
    greet, paras: [p1, p2, p3].filter(Boolean), closing,
    sign: c.name || ph('fr', 'name')
  };
}

/* ---------- English ---------- */
function buildEn(c) {
  const poste = c.poste || ph('en', 'poste');
  const entOr = c.ent || 'your company';
  const src = srcEn(c);
  const v = c.v;

  const sender = [c.name || ph('en', 'name')];
  if (c.ville) sender.push(c.ville);
  if (c.tel) sender.push('Phone: ' + num(c.tel));
  if (c.mail) sender.push('Email: ' + num(c.mail));

  const dt = fmtDate(c.date, 'en');
  const dateLine = dt ? (c.ville ? `${c.ville}, ${dt}` : dt) : '';

  const recip = [pick([
    'To the hiring team',
    'To the recruitment team',
    'To the human resources department'
  ], v)];
  if (c.ent) recip.push(c.ent);
  if (c.vEnt) recip.push(c.vEnt);

  const greet = { formel: 'Dear Hiring Manager,', direct: 'Hello,', chaleureux: 'Dear Hiring Manager,' }[c.tone];

  let p1;
  if (c.source === 'spontane') {
    p1 = pick([
      `I am writing to you directly, without an advertised vacancy, to offer my application for the ${poste} position at ${entOr}.`,
      `No position has been advertised, but I would like to apply for the ${poste} role at ${entOr}.`
    ], v);
  } else if (c.source === 'reco') {
    p1 = pick([
      `Someone I know who works at ${entOr} suggested I write to you, and I am applying for the ${poste} position.`,
      `Following a recommendation from someone who works at your company, I am applying for the ${poste} position.`
    ], v);
  } else if (!src.ad) {
    p1 = pick([
      `I am applying for the ${poste} position at ${entOr}.`,
      `I would like to join ${entOr} as ${poste}, and I am sending you my application.`,
      `I am writing to offer my application for the ${poste} position at ${entOr}.`
    ], v);
  } else if (c.tone === 'formel') {
    p1 = pick([
      `I am writing to apply for the ${poste} position at ${entOr}, after ${src.np}.`,
      `Your advert for the ${poste} position caught my attention, and I am writing to apply for a place at ${entOr}.`,
      `I would like to apply for the ${poste} position at ${entOr}, having seen ${src.np}.`
    ], v);
  } else if (c.tone === 'direct') {
    p1 = pick([
      `I am applying for the ${poste} position at ${entOr}, after ${src.np}.`,
      `I am applying for the ${poste} position at ${entOr}. ${cap(src.vp)}.`,
      `${cap(poste)} position at ${entOr}: ${src.vp}.`
    ], v);
  } else {
    p1 = pick([
      `I am writing about the ${poste} position at ${entOr}, after ${src.np}. I would be glad to join your team.`,
      `Your advert for the ${poste} position made me want to write to you, and to join ${entOr} if the chance comes.`,
      `${cap(src.vp)}, and I thought the ${poste} position at ${entOr} could be the right next step.`
    ], v);
  }

  let p2 = null;
  if (c.hl.length) {
    const facts = joinFacts(c.hl, 'en');
    let lead, tail;
    if (c.tone === 'formel') {
      lead = pick(['In short:', 'My background comes down to this:', 'The relevant points are these:'], v);
      tail = src.ad
        ? pick([
          'I believe these match what the role asks for.',
          'They correspond, I think, to what the advert describes.',
          'I have the sense that they answer what you are looking for.'
        ], v + 1)
        : pick(['I believe these are useful for the role.', 'I have the sense that they can help your team.'], v + 1);
    } else if (c.tone === 'direct') {
      lead = pick(['In short:', 'What I bring:', 'The essentials:'], v);
      tail = pick(['Directly relevant to the role.', 'That is what I add.'], v + 1);
    } else {
      lead = pick(['What I bring:', 'What I would bring with me:', 'A few things I think would help:'], v);
      tail = pick([
        'I think these would help your team from the start.',
        'I believe they could be useful to you straight away.'
      ], v + 1);
    }
    p2 = `${lead} ${facts}. ${tail}`;
  }

  let p3;
  if (c.tone === 'formel') {
    p3 = pick([
      'I would welcome the chance to discuss my application in more detail, and I am available whenever suits you.',
      'I would be glad to meet you at a time that suits you, and I thank you for the time you have given my application.',
      'I remain available for any further information, and I thank you for considering my application.'
    ], v);
  } else if (c.tone === 'direct') {
    p3 = pick([
      'I am available for an interview whenever you like. Thank you for your time.',
      'I can meet at whatever date suits you. I look forward to your reply.',
      'An interview would let us go further. You can reach me any time.'
    ], v);
  } else {
    p3 = pick([
      'I would be glad to talk further, whenever it suits you.',
      'It would be a pleasure to discuss the role with you, at your convenience.',
      'I am happy to talk whenever it works for you.'
    ], v);
  }

  const closing = {
    formel: 'Yours faithfully,',
    direct: 'Best regards,',
    chaleureux: 'Kind regards,'
  }[c.tone];

  return {
    sender, dateLine, recip,
    objet: `Re: application for the ${poste} position`,
    greet, paras: [p1, p2, p3].filter(Boolean), closing,
    sign: c.name || ph('en', 'name')
  };
}

/* ---------- سياق التوليد ---------- */
function ctxFor(lang) {
  const d = state.d;
  const k = lang === 'ar' ? 'ar' : 'intl';
  const g = o => (o && typeof o === 'object' ? String(o[k] || '').trim() : '');
  return {
    lang, tone: state.tone, sexe: state.sexe, v: state.variant,
    poste: esc(g(d.poste)), ent: esc(g(d.ent)), vEnt: esc(g(d.ville)),
    name: esc(g(d.name)), ville: esc(g(d.mville)),
    tel: esc(d.tel.trim()), mail: esc(d.mail.trim()),
    date: d.date, source: d.source, ou: esc(d.ou.trim()),
    hl: d.hl.map(h => esc(String(h[k] || '').trim())).filter(Boolean)
  };
}

function buildSheet(lang) {
  const c = ctxFor(lang);
  const L = lang === 'ar' ? buildAr(c) : lang === 'fr' ? buildFr(c) : buildEn(c);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const sender = L.sender.map((s, i) => (i === 0 ? `<b>${s}</b>` : `<span>${s}</span>`)).join('');
  return `<div class="sheet" dir="${dir}" lang="${lang}" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="نص الرسالة، قابل للتعديل">
<div class="l-head"><div class="l-sender">${sender}</div>${L.dateLine ? `<div class="l-date">${L.dateLine}</div>` : ''}</div>
<div class="l-recip">${L.recip.map(s => `<span>${s}</span>`).join('')}</div>
<p class="l-objet">${L.objet}</p>
<p class="l-greet">${L.greet}</p>
${L.paras.map(p => `<p class="l-p">${p}</p>`).join('\n')}
<div class="l-close"><p class="l-closing">${L.closing}</p><p class="l-sign">${L.sign}</p></div>
</div>`;
}

/* ================= الاستمارة ================= */
function pathId(p) { return 'f-' + String(p).replace(/[^a-zA-Z0-9]/g, '-'); }

function inp(label, path, ph, o = {}) {
  const id = pathId(path), v = getPath(path) || '';
  const dir = o.dir || '';
  return `<div class="f${o.full ? ' full' : ''}">
    <label for="${id}">${label}</label>
    <input id="${id}" type="${o.type || 'text'}" data-path="${path}" value="${esc(v)}"
      placeholder="${esc(ph || '')}"${dir ? ` dir="${dir}"` : ''}${o.inputmode ? ` inputmode="${o.inputmode}"` : ''} autocomplete="off">
    ${o.sub ? `<span class="sub">${o.sub}</span>` : ''}
  </div>`;
}

function renderForm() {
  const ar = state.edit === 'ar';
  const t = (a, i) => (ar ? a : i);
  const p = base => `${base}.${ar ? 'ar' : 'intl'}`;
  const dir = ar ? '' : 'ltr';

  const job = `
    <details class="fs" open>
      <summary><span class="fs-num">1</span>المنصب</summary>
      <div class="fs-body">
        <div class="grid one">
          ${inp(t('المسمى الوظيفي', 'Intitulé du poste'), p('d.poste'), t('محاسب، مساعد إداري، تقني إعلاميات…', 'Comptable, assistant administratif…'), { dir })}
          ${inp(t('الشركة', 'Entreprise'), p('d.ent'), t('شركة النور للتجارة', 'Société Annour'), { dir })}
          ${inp(t('مدينة الشركة', 'Ville de l’entreprise'), p('d.ville'), t('الدار البيضاء', 'Casablanca'), { dir })}
          <div class="f">
            <label for="f-source">${t('كيف عرفت بالمنصب؟', 'Comment avez-vous connu le poste ?')}</label>
            <select id="f-source" data-path="d.source">
              ${SRC_LABELS.map(s => `<option value="${s.v}"${state.d.source === s.v ? ' selected' : ''}>${esc(s.t)}</option>`).join('')}
            </select>
          </div>
          <div class="f"${state.d.source === 'annonce' || state.d.source === 'autre' ? '' : ' hidden'}>
            <label for="f-ou">${t('وين؟ (اسم الموقع أو المنصة)', 'Où ? (site, journal, groupe…)')}</label>
            <input id="f-ou" type="text" data-path="d.ou" value="${esc(state.d.ou)}"
              placeholder="${esc(t('فيسبوك، Marocannonces، جريدة…', 'Facebook, Marocannonces, journal…'))}" autocomplete="off">
          </div>
        </div>
      </div>
    </details>`;

  const me = `
    <details class="fs" open>
      <summary><span class="fs-num">2</span>أنت</summary>
      <div class="fs-body">
        <div class="grid">
          <div class="f full">
            ${inp(t('الاسم الكامل', 'Nom complet'), p('d.name'), t('الاسم اللي كيتكتب فالسيرة', 'Nom tel qu’il figure sur le CV'), { dir })}
          </div>
          <div class="f full">
            <label id="sexe-label">${t('صيغة المخاطبة فالعربية', 'Forme grammaticale (arabe)')}</label>
            <div class="seg-items small" data-seg="sexe" role="group" aria-labelledby="sexe-label">
              <button type="button" data-val="m"${state.sexe === 'm' ? ' class="on"' : ''}>${t('ذكر', 'Masculin')}</button>
              <button type="button" data-val="f"${state.sexe === 'f' ? ' class="on"' : ''}>${t('أنثى', 'Féminin')}</button>
            </div>
            <span class="sub">${t('غيرها غير فالعربية: راغب/راغبة، متاح/متاحة.', 'Ne change que l’arabe (accords).')}</span>
          </div>
          ${inp(t('مدينتك', 'Votre ville'), p('d.mville'), t('وجدة', 'Oujda'), { dir })}
          ${inp(t('الهاتف', 'Téléphone'), 'd.tel', '06 12 34 56 78', { type: 'tel', dir: 'ltr', inputmode: 'tel' })}
          ${inp(t('البريد الإلكتروني', 'Courriel'), 'd.mail', 'nom@exemple.com', { type: 'email', dir: 'ltr', inputmode: 'email' })}
          ${inp(t('تاريخ الرسالة', 'Date de la lettre'), 'd.date', '', { type: 'date', dir: 'ltr' })}
        </div>
      </div>
    </details>`;

  const hlRows = state.d.hl.map((h, i) => {
    const id = `f-hl-${i}`;
    return `<div class="f full">
      <label for="${id}">${t('نقطة', 'Point')} ${i + 1}${i === 0 ? ` — ${t('على الأقل وحدة', 'au moins un')}` : ` <span style="font-weight:400">${t('(اختياري)', '(facultatif)')}</span>`}</label>
      <input id="${id}" type="text" data-path="${p(`d.hl.${i}`)}" value="${esc(h[ar ? 'ar' : 'intl'] || '')}"
        placeholder="${esc(t(
          ['سنتان من الخبرة في مسك المحاسبة اليومية', 'إتقان Excel وبرنامج Sage', 'تدبير التصاريح الضريبية الشهرية'][i] || 'نقطة أخرى',
          ['Deux ans d’expérience en comptabilité quotidienne', 'Maîtrise d’Excel et de Sage', 'Gestion des déclarations fiscales mensuelles'][i] || 'Autre point'
        ))}"${dir ? ' dir="ltr"' : ''} autocomplete="off">
    </div>`;
  }).join('');

  const points = `
    <details class="fs" open>
      <summary><span class="fs-num">3</span>نقاط بغيتي تذكرهن</summary>
      <div class="fs-body">
        <div class="grid one">
          <p class="sub" style="margin:0 0 4px">${t(
            'كتب كل نقطة كعبارة قصيرة، بحال: سنتان في تدبير المخزون. اللي كتبتيه هو اللي غادي يبان فالرسالة، بلا زيادة وبلا تنميق.',
            'Écrivez chaque point en une phrase courte. La lettre reprend vos mots, sans rien ajouter.'
          )}</p>
          ${hlRows}
        </div>
      </div>
    </details>`;

  $('#form').innerHTML = job + me + points;
  $('#edit-hint').textContent = ar
    ? 'هادي هي النسخة العربية. باش تعمّر النسخة الفرنسية ولا الإنجليزية، بدّل «لغة الكتابة» من فوق، ورد على نفس الحقول.'
    : 'Vous remplissez ici la version française / anglaise. Elle ne change pas la version arabe.';
  syncSegs();
}

function syncSegs() {
  $$('[data-seg]').forEach(g => {
    const key = g.dataset.seg;
    const cur = key === 'sexe' ? state.sexe : key === 'tone' ? state.tone : key === 'out' ? state.out : state.edit;
    $$('button', g).forEach(b => b.classList.toggle('on', b.dataset.val === cur));
  });
}

/* ================= المعاينة ================= */
function updateEditedBar() {
  const ed = state.edited[state.out];
  const bar = $('#edited-bar');
  if (bar) bar.hidden = !ed;
  const msg = $('#edited-msg');
  if (msg && ed) {
    msg.textContent = {
      ar: 'عدّلت النص يدوياً، فالاستمارة ما كتغيّرش فيه.',
      fr: 'Vous avez modifié le texte : le formulaire ne le change plus.',
      en: 'You edited the text: the form no longer changes it.'
    }[state.out];
  }
  const rb = $('#btn-regen');
  if (rb) rb.textContent = {
    ar: 'رجّع الصياغة الآلية', fr: 'Revenir au texte généré', en: 'Back to the generated text'
  }[state.out];
  const cp = $('#btn-copy');
  if (cp) cp.textContent = { ar: 'نسخ النص', fr: 'Copier le texte', en: 'Copy text' }[state.out];
  const vr = $('#btn-variant');
  if (vr) vr.textContent = { ar: 'صياغة أخرى', fr: 'Autre formulation', en: 'Another version' }[state.out];
  const pc = $('#pv-count');
  if (pc) pc.textContent = { ar: 'رسالة واحدة · A4', fr: 'Une lettre · A4', en: 'One letter · A4' }[state.out];
  const ph = $('#print-hint');
  if (ph) ph.textContent = {
    ar: 'في نافذة الطباعة اختر «حفظ كـ PDF» (Save as PDF)، والمقاس A4.',
    fr: 'Dans la fenêtre d’impression, choisissez « Enregistrer au format PDF », format A4.',
    en: 'In the print dialog, choose “Save as PDF”, paper size A4.'
  }[state.out];
}

/* حقول لاتينية ناقصة فوقتاش الرسالة فرنسية أو إنجليزية */
function updateWarn() {
  const el = $('#warn-chip');
  if (!el) return;
  if (state.out === 'ar') { el.hidden = true; return; }
  const d = state.d;
  const pairs = [d.poste, d.ent, d.ville, d.name, d.mville, ...d.hl];
  const missing = pairs.filter(o => String(o.ar || '').trim() && !String(o.intl || '').trim()).length;
  el.hidden = missing === 0;
  if (missing) {
    el.textContent = state.out === 'fr'
      ? `${missing} champ(s) latin(s) manquant(s) : la lettre affichera des crochets.`
      : `${missing} Latin field(s) missing: the letter will show brackets.`;
  }
}

function fit() {
  const vp = $('#viewport'), pages = $('#pages');
  if (!vp || !pages) return;
  const page = $('.page', pages);
  if (!page) return;
  const avail = vp.clientWidth - 2;
  if (avail < 60) return; /* التبويب مخفي ولا ما زال ما تحسبش: ما نمسّوش */
  pages.style.zoom = 1;
  const pw = page.offsetWidth || 794;
  const z = Math.min(1, avail / pw);
  pages.style.zoom = z > 0 ? z : 1;
}

function paint() {
  $('#pages').innerHTML = `<div class="page">${state.text[state.out]}</div>`;
  updateEditedBar();
  updateWarn();
  fit();
}

function regen() {
  state.edited[state.out] = false;
  state.text[state.out] = buildSheet(state.out);
  paint();
  save();
}

function showCurrent() {
  if (!state.text[state.out]) state.text[state.out] = buildSheet(state.out);
  paint();
}

/* ================= أحداث ================= */
document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches && t.matches('[data-path]')) {
    setPath(t.dataset.path, t.value);
    save();
    if (!state.edited[state.out]) regen();
  }
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches && t.matches('select[data-path]')) {
    setPath(t.dataset.path, t.value);
    save();
    renderForm();
    if (!state.edited[state.out]) regen();
  }
});

document.addEventListener('click', e => {
  const seg = e.target.closest('[data-seg] button');
  if (seg) {
    const key = seg.closest('[data-seg]').dataset.seg;
    const val = seg.dataset.val;
    if (key === 'tone') { state.tone = val; syncSegs(); regen(); }
    else if (key === 'out') {
      state.out = val;
      state.edit = val === 'ar' ? 'ar' : 'intl';
      syncSegs(); renderForm(); showCurrent(); save();
    } else if (key === 'edit') {
      state.edit = val;
      syncSegs(); renderForm(); save();
    } else if (key === 'sexe') {
      state.sexe = val;
      syncSegs();
      if (!state.edited[state.out]) regen(); else save();
    }
    return;
  }

  const tab = e.target.closest('.tab');
  if (tab) {
    document.body.dataset.tab = tab.dataset.tab;
    $$('.tab').forEach(b => b.classList.toggle('on', b === tab));
    fit();
    return;
  }
});

/* التعديل المباشر فالورقة */
$('#pages').addEventListener('input', e => {
  const sh = e.target.closest('.sheet');
  if (!sh) return;
  state.text[state.out] = sh.innerHTML;
  if (!state.edited[state.out]) {
    state.edited[state.out] = true;
    updateEditedBar();
  }
  save();
});

$('#btn-print').addEventListener('click', () => {
  const d = state.d;
  const any = ['poste', 'ent', 'name'].some(k => (d[k].ar || d[k].intl || '').trim());
  if (!any) { toast('عمّر على الأقل المسمى الوظيفي والاسم'); return; }
  setTimeout(() => window.print(), 120);
});

$('#btn-variant').addEventListener('click', () => {
  state.variant = (state.variant + 1) % 3;
  regen();
  toast('صياغة جديدة');
});

$('#btn-regen').addEventListener('click', () => { regen(); toast('رجع النص للصياغة الآلية'); });

$('#btn-copy').addEventListener('click', async () => {
  const sh = $('.sheet');
  if (!sh) return;
  const txt = sh.innerText.replace(/\n{3,}/g, '\n\n').trim();
  try {
    await navigator.clipboard.writeText(txt);
    toast('تنسخ النص');
  } catch (err) {
    const ta = document.createElement('textarea');
    ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('تنسخ النص'); } catch (e2) { toast('ما قدرتش ننسخ'); }
    ta.remove();
  }
});

$('#btn-sample').addEventListener('click', () => {
  fillSample();
  renderForm();
  regen();
  toast('مثال جاهز — بدّلو كما تريد');
});

$('#btn-reset').addEventListener('click', () => {
  if (!confirm('غادي يتمسح كلشي فالاستمارة والرسالة. متأكد؟')) return;
  const keep = { out: state.out, edit: state.edit, tone: state.tone };
  state = blankState();
  Object.assign(state, keep);
  renderForm();
  regen();
  toast('مُسحت البيانات');
});

function fillSample() {
  const d = state.d;
  d.poste = { ar: 'محاسب', intl: 'Comptable' };
  d.ent = { ar: 'شركة النور للتجارة', intl: 'Société Annour' };
  d.ville = { ar: 'الدار البيضاء', intl: 'Casablanca' };
  d.source = 'linkedin';
  d.ou = '';
  d.name = { ar: 'يوسف العلمي', intl: 'Youssef El Alami' };
  d.mville = { ar: 'وجدة', intl: 'Oujda' };
  d.tel = '06 12 34 56 78';
  d.mail = 'youssef.elalami@example.com';
  d.date = todayISO();
  d.hl = [
    { ar: 'سنتان من الخبرة في مسك المحاسبة اليومية', intl: 'deux ans d’expérience en comptabilité quotidienne' },
    { ar: 'إتقان Excel وبرنامج Sage', intl: 'la maîtrise d’Excel et de Sage' },
    { ar: 'تدبير التصاريح الضريبية الشهرية', intl: 'la gestion des déclarations fiscales mensuelles' }
  ];
}

/* ================= البداية ================= */
(function init() {
  const q = new URLSearchParams(location.search);
  if (q.get('demo')) {
    fillSample();
    const tone = q.get('demo');
    if (TONES.includes(tone)) state.tone = tone;
    if (LANGS.includes(q.get('out'))) { state.out = q.get('out'); state.edit = state.out === 'ar' ? 'ar' : 'intl'; }
    if (q.get('v')) state.variant = Math.abs(+q.get('v')) % 3;
    state.text = { ar: '', fr: '', en: '' };
    state.edited = { ar: false, fr: false, en: false };
    renderForm();
    regen();
  } else {
    renderForm();
    showCurrent();
  }
  document.body.dataset.tab = 'form';
  syncSegs();

  let rz = null;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(fit, 120);
  });
  if (window.ResizeObserver) {
    try { new ResizeObserver(() => fit()).observe($('#viewport')); } catch (e) {}
  }
  window.addEventListener('beforeprint', () => { $('#pages').style.zoom = 1; });
  window.addEventListener('afterprint', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  setTimeout(fit, 60);
})();
