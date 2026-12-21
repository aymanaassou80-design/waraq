/* حسِبات — مولّد السيرة الذاتية
   بيانات محلية فقط (localStorage)، بلا حساب، بلا سيرفر.
   الطباعة تمرّ عبر محرّك المتصفح (@media print) لضمان تشكيل عربي سليم. */
'use strict';

const KEY = 'hasibat_cv_v1';
const TEMPLATES = ['classic','modern','minimal','timeline','sidebar','photo','band','executive','swiss','bento'];
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

/* ---------- ثوابت النصوص ---------- */
const MONTHS = {
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'],
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
};

const T = {
  ar: {
    summary: 'نبذة مهنية', experience: 'الخبرة المهنية', education: 'التكوين الدراسي',
    skills: 'المهارات', languages: 'اللغات', projects: 'مشاريع وإنجازات',
    present: 'حتى الآن', contact: 'معلومات التواصل', profile: 'الملف'
  },
  fr: {
    summary: 'Profil', experience: 'Expérience professionnelle', education: 'Formation',
    skills: 'Compétences', languages: 'Langues', projects: 'Projets et réalisations',
    present: "Aujourd'hui", contact: 'Contact', profile: 'Profil'
  },
  en: {
    summary: 'Profile', experience: 'Experience', education: 'Education',
    skills: 'Skills', languages: 'Languages', projects: 'Projects',
    present: 'Present', contact: 'Contact', profile: 'Profile'
  }
};

const LEVELS = [
  { v: 'native', ar: 'لغة أم', fr: 'Langue maternelle', en: 'Native' },
  { v: 'c2', ar: 'متقدّم جداً (C2)', fr: 'Maîtrise (C2)', en: 'Proficient (C2)' },
  { v: 'c1', ar: 'متقدّم (C1)', fr: 'Avancé (C1)', en: 'Advanced (C1)' },
  { v: 'b2', ar: 'جيّد جداً (B2)', fr: 'Courant (B2)', en: 'Upper intermediate (B2)' },
  { v: 'b1', ar: 'جيّد (B1)', fr: 'Intermédiaire (B1)', en: 'Intermediate (B1)' },
  { v: 'a2', ar: 'مبتدئ (A2)', fr: 'Élémentaire (A2)', en: 'Elementary (A2)' },
  { v: 'a1', ar: 'مبتدئ جداً (A1)', fr: 'Débutant (A1)', en: 'Beginner (A1)' }
];

const UI = {
  personal: 'المعلومات الشخصية', summary: 'نبذة مهنية', experience: 'الخبرة المهنية',
  education: 'التكوين الدراسي', skills: 'المهارات', languages: 'اللغات', projects: 'مشاريع وإنجازات',
  nameAr: 'الاسم الكامل', nameIntl: 'الاسم بالحروف اللاتينية', titleAr: 'المسمى أو التخصص',
  titleIntl: 'المسمى بالفرنسية/الإنجليزية', phone: 'الهاتف', email: 'البريد الإلكتروني',
  cityAr: 'المدينة', cityIntl: 'المدينة (لاتيني)', photo: 'صورة شخصية (اختياري)',
  summaryPh: 'سطران أو ثلاثة تلخّص من أنت وما تبحث عنه. مثال: طالب في السنة الثانية علوم اقتصادية، مهتم بالمحاسبة والتحليل المالي، أبحث عن تدريب صيفي.',
  expPh: 'سطر لكل مهمة أو إنجاز. مثال:\nتدبير صندوق النقد اليومي\nإعداد تقارير المبيعات الشهرية',
  eduPh: 'التخصص، المعدل، أو أي تفاصيل مفيدة.',
  projPh: 'وصف مختصر للمشروع أو الإنجاز.',
  roleAr: 'المسمى/المنصب', roleIntl: 'المسمى (لاتيني)', orgAr: 'المؤسسة', orgIntl: 'المؤسسة (لاتيني)',
  degreeAr: 'الشهادة أو التخصص', degreeIntl: 'الشهادة (لاتيني)', schoolAr: 'المؤسسة التعليمية',
  schoolIntl: 'المؤسسة (لاتيني)', from: 'من', to: 'إلى', current: 'ما زلت هنا',
  desc: 'التفاصيل', addExp: '+ إضافة خبرة', addEdu: '+ إضافة تكوين', addLang: '+ إضافة لغة',
  addProj: '+ إضافة مشروع', addLink: '+ إضافة رابط', linkLabel: 'الوصف (مثال: LinkedIn)', linkUrl: 'الرابط',
  skillsPh: 'اكتب مهارة واضغط Enter (مثال: Excel)', langNameAr: 'اللغة', langNameIntl: 'اللغة (لاتيني)',
  level: 'المستوى', remove: 'حذف', up: 'تحريك لأعلى', down: 'تحريك لأسفل', entry: 'عنصر',
  months: 'الشهر', year: 'السنة', saved: 'تم الحفظ', savedLocal: 'يُحفظ تلقائياً في هذا المتصفح',
  resetConfirm: 'سيُحذف كل ما كتبته في هذا المتصفح. هل أنت متأكد؟',
  photoHint: 'تُقصّ تلقائياً إلى مربع. اتركها فارغة إن لم ترغب فيها.'
};

/* ---------- الحالة ---------- */
function blankState() {
  return {
    v: 1, output: 'ar', template: 'classic', edit: 'ar',
    person: {
      name: { ar: '', intl: '' }, title: { ar: '', intl: '' },
      phone: '', email: '', city: { ar: '', intl: '' },
      links: [], photo: ''
    },
    summary: { ar: '', intl: '' },
    experience: [], education: [], skills: [], languages: [], projects: []
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blankState();
    const s = JSON.parse(raw);
    return sanitize(merge(blankState(), s));
  } catch (e) { return blankState(); }
}

/* الحالة المحفوظة قد تكون من نسخة أقدم أو ناقصة: نُصلحها بدل أن نتعطّل */
function sanitize(st) {
  const list = v => (Array.isArray(v) ? v : []);
  const objs = (v, kind) => list(v).filter(o => o && typeof o === 'object' && !Array.isArray(o))
    .map(o => merge(newEntry(kind), o));
  st.skills = list(st.skills).filter(x => typeof x === 'string').map(x => x.trim()).filter(Boolean);
  st.experience = objs(st.experience, 'experience');
  st.education = objs(st.education, 'education');
  st.languages = objs(st.languages, 'languages');
  st.projects = objs(st.projects, 'projects');
  st.person.links = list(st.person.links).filter(o => o && typeof o === 'object').map(o => ({
    label: typeof o.label === 'string' ? o.label : '',
    url: typeof o.url === 'string' ? o.url : ''
  }));
  if (typeof st.person.photo !== 'string') st.person.photo = '';
  if (!['ar', 'fr', 'en'].includes(st.output)) st.output = 'ar';
  if (!['ar', 'intl'].includes(st.edit)) st.edit = 'ar';
  if (!TEMPLATES.includes(st.template)) st.template = 'classic';
  return st;
}

function merge(base, saved) {
  if (Array.isArray(base)) {
    if (!Array.isArray(saved)) return base;
    if (!base.length) return saved.slice();
    return saved.map(item => merge(base[0], item));
  }
  if (!saved || typeof saved !== 'object') {
    return typeof saved === typeof base ? saved : base;
  }
  if (!Object.keys(base).length) return saved;
  const out = Object.assign({}, base);
  for (const k of Object.keys(base)) {
    if (saved[k] === undefined) continue;
    if (Array.isArray(base[k])) out[k] = merge(base[k], saved[k]);
    else if (base[k] && typeof base[k] === 'object') out[k] = merge(base[k], saved[k]);
    else out[k] = saved[k];
  }
  return out;
}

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

/* ---------- مساعدات ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pathId = p => 'f-' + String(p).replace(/[^a-zA-Z0-9]/g, '-');

function getPath(path) {
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), state);
}
function setPath(path, val) {
  const parts = path.split('.');
  let o = state;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts[parts.length - 1]] = val;
}

function toast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function fmtPeriod(item, lang) {
  const m = (val, i) => val && i ? MONTHS[lang][i - 1] + ' ' + val : (val || '');
  const a = m(item.start && item.start.y, item.start && item.start.m);
  const b = item.current ? T[lang].present : m(item.end && item.end.y, item.end && item.end.m);
  if (a && b) return a + ' — ' + b;
  return a || b || '';
}

/* نصوص الحقول ثنائية اللغة */
function bi(obj, lang) {
  if (!obj) return '';
  if (lang === 'ar') return obj.ar || '';
  return obj.intl || obj.ar || '';
}
function hasLatin() {
  return ['name', 'title'].some(k => state.person[k].intl) || state.summary.intl;
}

/* ================= الاستمارة ================= */
function fInput(label, path, o = {}) {
  const id = pathId(path), v = getPath(path) || '';
  const dir = o.dir || (path.endsWith('.intl') ? 'ltr' : '');
  return `<div class="f${o.full ? ' full' : ''}"><label for="${id}">${label}</label>
    <input id="${id}" type="${o.type || 'text'}" data-path="${path}" value="${esc(v)}"
      placeholder="${esc(o.ph || '')}"${dir ? ` dir="${dir}"` : ''}${o.auto ? ' autocomplete="off"' : ''}></div>`;
}

function fText(label, path, o = {}) {
  const id = pathId(path), v = getPath(path) || '';
  const dir = o.dir || (path.endsWith('.intl') ? 'ltr' : '');
  return `<div class="f${o.full === false ? '' : ' full'}"><label for="${id}">${label}</label>
    <textarea id="${id}" data-path="${path}" rows="${o.rows || 3}" placeholder="${esc(o.ph || '')}"${dir ? ` dir="${dir}"` : ''}>${esc(v)}</textarea>
    ${o.sub ? `<span class="sub">${o.sub}</span>` : ''}</div>`;
}

function fSelect(label, path, opts, o = {}) {
  const id = pathId(path), v = String(getPath(path) ?? '');
  const html = opts.map(op => `<option value="${esc(op.v)}"${String(op.v) === v ? ' selected' : ''}>${esc(op.t)}</option>`).join('');
  return `<div class="f${o.full ? ' full' : ''}"><label for="${id}">${label}</label>
    <select id="${id}" data-path="${path}">${html}</select></div>`;
}

/* حقل نصي ثنائي اللغة يتبع تبويب «لغة الكتابة» */
function biInput(base, labelAr, labelIntl, o = {}) {
  const k = state.edit === 'ar' ? 'ar' : 'intl';
  return fInput(state.edit === 'ar' ? labelAr : labelIntl, base + '.' + k, o);
}
function biText(base, labelAr, labelIntl, o = {}) {
  const k = state.edit === 'ar' ? 'ar' : 'intl';
  return fText(state.edit === 'ar' ? labelAr : labelIntl, base + '.' + k, o);
}

function periodHTML(base, item) {
  const lang = state.output;
  const now = new Date().getFullYear();
  const years = [{ v: '', t: '—' }];
  for (let y = now + 1; y >= 1975; y--) years.push({ v: String(y), t: String(y) });
  const months = [{ v: '', t: '—' }].concat(MONTHS[lang].map((m, i) => ({ v: String(i + 1), t: m })));
  const sel = (path, opts, val) => `<select data-path="${path}">${opts.map(op => `<option value="${esc(op.v)}"${String(op.v) === String(val ?? '') ? ' selected' : ''}>${esc(op.t)}</option>`).join('')}</select>`;
  return `<div class="range">
    <div class="f"><label>${UI.from}</label><div class="range2">
      ${sel(base + '.start.m', months, item.start && item.start.m)}
      ${sel(base + '.start.y', years, item.start && item.start.y)}
    </div></div>
    <div class="f"><label>${UI.to}</label><div class="range2">
      ${sel(base + '.end.m', months, item.end && item.end.m)}
      ${sel(base + '.end.y', years, item.end && item.end.y)}
    </div></div>
  </div>
  <label class="check"><input type="checkbox" data-path="${base}.current"${item.current ? ' checked' : ''}> ${UI.current}</label>`;
}

function entryBox(kind, i, title, body) {
  return `<div class="entry">
    <div class="entry-head">
      <span class="entry-title">${esc(title)}</span>
      <button type="button" class="icon-btn" data-act="up" data-k="${kind}" data-i="${i}" title="${UI.up}" aria-label="${UI.up}">↑</button>
      <button type="button" class="icon-btn" data-act="down" data-k="${kind}" data-i="${i}" title="${UI.down}" aria-label="${UI.down}">↓</button>
      <button type="button" class="icon-btn del" data-act="del" data-k="${kind}" data-i="${i}" title="${UI.remove}" aria-label="${UI.remove}">×</button>
    </div>${body}</div>`;
}

function sec(n, title, body, open = true) {
  return `<details class="fs"${open ? ' open' : ''}><summary><span class="fs-num">${n}</span>${title}</summary><div class="fs-body">${body}</div></details>`;
}

function sectionPersonal() {
  let html = `<div class="grid">
    ${biInput('person.name', UI.nameAr, UI.nameIntl, { ph: state.edit === 'ar' ? 'مثال: أيمن عاسو' : 'Ex : Aymane Aassou', auto: true })}
    ${biInput('person.title', UI.titleAr, UI.titleIntl, { ph: state.edit === 'ar' ? 'مثال: محاسب مبتدئ' : 'Ex : Comptable junior' })}
    ${fInput(UI.phone, 'person.phone', { type: 'tel', dir: 'ltr', ph: '+212 6 12 34 56 78' })}
    ${fInput(UI.email, 'person.email', { type: 'email', dir: 'ltr', ph: 'nom@exemple.com' })}
    ${biInput('person.city', UI.cityAr, UI.cityIntl, { ph: state.edit === 'ar' ? 'مثال: الناظور' : 'Ex : Nador' })}
    <div class="f"><label>${UI.photo}</label>
      <div class="photo-row">
        <label class="file-btn"><input id="photo-input" type="file" accept="image/*" hidden>${state.person.photo ? 'تغيير الصورة' : 'اختيار صورة'}</label>
        ${state.person.photo ? `<img src="${state.person.photo}" alt="" style="width:34px;height:34px;border-radius:8px;object-fit:cover;flex:none">
          <button type="button" class="icon-btn del" data-act="del-photo" title="${UI.remove}">×</button>` : ''}
      </div>
      <span class="sub">${UI.photoHint}</span>
    </div>
  </div>`;

  const links = state.person.links.map((l, i) => `<div class="linkrow">
      ${fInput(UI.linkLabel, `person.links.${i}.label`, { ph: 'LinkedIn' })}
      ${fInput(UI.linkUrl, `person.links.${i}.url`, { dir: 'ltr', ph: 'linkedin.com/in/…' })}
      <button type="button" class="icon-btn del" data-act="del-link" data-i="${i}" title="${UI.remove}">×</button>
    </div>`).join('');
  html += links + `<button type="button" class="add-btn" data-act="add-link" style="margin-top:10px">${UI.addLink}</button>`;
  return sec(1, UI.personal, html);
}

function sectionSummary() {
  return sec(2, UI.summary, biText('summary', 'النص', 'Texte', { ph: UI.summaryPh, rows: 5, sub: state.edit === 'ar' ? '' : 'اتركه فارغاً لاستعمال النص العربي.' }), true);
}

function sectionExp() {
  let body = state.experience.map((it, i) => entryBox('experience', i, (bi(it.role, state.edit === 'ar' ? 'ar' : 'intl') || UI.entry + ' ' + (i + 1)), `
    <div class="grid">${biInput(`experience.${i}.role`, UI.roleAr, UI.roleIntl)}${biInput(`experience.${i}.org`, UI.orgAr, UI.orgIntl)}</div>
    ${periodHTML(`experience.${i}`, it)}
    ${biText(`experience.${i}.desc`, UI.desc, 'Détails', { ph: UI.expPh, rows: 4, sub: 'سطر جديد = نقطة في السيرة.' })}
  `)).join('');
  if (!state.experience.length) body = `<p class="hint" style="margin:0 0 10px">لا خبرة بعد؟ أضف تطوّعاً أو تدريباً أو عملاً حراً — كلها تُحتسب.</p>`;
  body += `<button type="button" class="add-btn" data-act="add" data-k="experience">${UI.addExp}</button>`;
  return sec(3, UI.experience, body);
}

function sectionEdu() {
  let body = state.education.map((it, i) => entryBox('education', i, (bi(it.degree, state.edit === 'ar' ? 'ar' : 'intl') || UI.entry + ' ' + (i + 1)), `
    <div class="grid">${biInput(`education.${i}.degree`, UI.degreeAr, UI.degreeIntl)}${biInput(`education.${i}.school`, UI.schoolAr, UI.schoolIntl)}</div>
    ${periodHTML(`education.${i}`, it)}
    ${biText(`education.${i}.desc`, UI.desc, 'Détails', { ph: UI.eduPh, rows: 2 })}
  `)).join('');
  body += `<button type="button" class="add-btn" data-act="add" data-k="education">${UI.addEdu}</button>`;
  return sec(4, UI.education, body);
}

function sectionSkills() {
  const chips = state.skills.map((s, i) => `<span class="chip">${esc(s)}<button type="button" data-act="del-skill" data-i="${i}" aria-label="${UI.remove}">×</button></span>`).join('');
  return sec(5, UI.skills, `
    <div class="f"><label for="skill-input">أضف مهارة</label>
      <input id="skill-input" type="text" placeholder="${UI.skillsPh}" autocomplete="off"></div>
    <div class="chips" id="chips">${chips}</div>`);
}

function sectionLangs() {
  let body = state.languages.map((it, i) => `
    <div class="entry"><div class="entry-head">
      <span class="entry-title">${esc(bi(it.name, state.edit === 'ar' ? 'ar' : 'intl') || UI.entry + ' ' + (i + 1))}</span>
      <button type="button" class="icon-btn del" data-act="del" data-k="languages" data-i="${i}" title="${UI.remove}">×</button>
    </div>
    <div class="grid">
      ${biInput(`languages.${i}.name`, UI.langNameAr, UI.langNameIntl, { ph: state.edit === 'ar' ? 'العربية' : 'Arabe' })}
      ${fSelect(UI.level, `languages.${i}.level`, LEVELS.map(l => ({ v: l.v, t: l[state.output === 'ar' ? 'ar' : state.output] })), { full: true })}
    </div></div>`).join('');
  body += `<button type="button" class="add-btn" data-act="add" data-k="languages">${UI.addLang}</button>`;
  return sec(6, UI.languages, body);
}

function sectionProjects() {
  let body = state.projects.map((it, i) => entryBox('projects', i, (bi(it.title, state.edit === 'ar' ? 'ar' : 'intl') || UI.entry + ' ' + (i + 1)), `
    <div class="grid">${biInput(`projects.${i}.title`, 'العنوان', 'Titre')}${fInput('الرابط (اختياري)', `projects.${i}.link`, { dir: 'ltr', ph: 'github.com/…' })}</div>
    ${biText(`projects.${i}.desc`, UI.desc, 'Détails', { ph: UI.projPh, rows: 3 })}
  `)).join('');
  body += `<button type="button" class="add-btn" data-act="add" data-k="projects">${UI.addProj}</button>`;
  return sec(7, UI.projects, body);
}

function renderForm() {
  const el = $('#form');
  if (!el) return;
  el.innerHTML = sectionPersonal() + sectionSummary() + sectionExp() + sectionEdu() + sectionSkills() + sectionLangs() + sectionProjects();
  const hint = $('#edit-hint');
  if (hint) hint.textContent = state.edit === 'ar'
    ? 'تكتب الآن النسخة العربية. الحقول اللاتينية اختيارية — تُستعمل تلقائياً إن اخترت سيرة بالفرنسية أو الإنجليزية.'
    : 'تكتب الآن النسخة اللاتينية (فرنسية/إنجليزية). ما تتركه فارغاً سيُعوَّض بالنص العربي.';
}

/* ================= بناء السيرة ================= */
const isEmpty = () => !state.person.name.ar && !state.person.name.intl && !state.person.title.ar &&
  !state.summary.ar && !state.summary.intl && !state.experience.length && !state.education.length &&
  !state.skills.length && !state.languages.length && !state.projects.length;

const lines = txt => String(txt || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
const paras = txt => lines(txt).map(l => `<p>${esc(l)}</p>`).join('');
const bullets = txt => { const l = lines(txt); return l.length ? `<ul class="cv-list">${l.map(x => `<li><span dir="auto">${esc(x)}</span></li>`).join('')}</ul>` : ''; };

function contactItems(lang) {
  const p = state.person, out = [];
  if (p.phone) out.push(`<bdi dir="ltr">${esc(p.phone)}</bdi>`);
  if (p.email) out.push(`<bdi dir="ltr">${esc(p.email)}</bdi>`);
  const city = bi(p.city, lang); if (city) out.push(esc(city));
  (p.links || []).forEach(l => { if (l.url || l.label) out.push(`<bdi dir="ltr">${esc(l.label || l.url)}</bdi>`); });
  return out.map(x => `<li><span dir="auto">${x}</span></li>`).join('');
}

function secSummary(lang) {
  const s = bi(state.summary, lang).trim();
  if (!s) return '';
  return `<section class="cv-sec"><h2>${T[lang].summary}</h2><div class="cv-body" dir="auto">${paras(s)}</div></section>`;
}

function secExp(lang) {
  const list = state.experience.filter(it => bi(it.role, lang) || bi(it.org, lang) || bi(it.desc, lang));
  if (!list.length) return '';
  const items = list.map(it => {
    const role = esc(bi(it.role, lang)), org = esc(bi(it.org, lang)), per = esc(fmtPeriod(it, lang));
    return `<div class="cv-item">
      <div class="cv-item-top"><div>${role ? `<p class="cv-item-title" dir="auto">${role}</p>` : ''}${org ? `<p class="cv-item-sub" dir="auto">${org}</p>` : ''}</div>${per ? `<span class="cv-item-date">${per}</span>` : ''}</div>
      ${bullets(bi(it.desc, lang))}</div>`;
  }).join('');
  return `<section class="cv-sec"><h2>${T[lang].experience}</h2>${items}</section>`;
}

function secEdu(lang) {
  const list = state.education.filter(it => bi(it.degree, lang) || bi(it.school, lang));
  if (!list.length) return '';
  const items = list.map(it => {
    const deg = esc(bi(it.degree, lang)), sch = esc(bi(it.school, lang)), per = esc(fmtPeriod(it, lang));
    return `<div class="cv-item">
      <div class="cv-item-top"><div>${deg ? `<p class="cv-item-title" dir="auto">${deg}</p>` : ''}${sch ? `<p class="cv-item-sub" dir="auto">${sch}</p>` : ''}</div>${per ? `<span class="cv-item-date">${per}</span>` : ''}</div>
      ${bi(it.desc, lang) ? `<p class="cv-item-desc" dir="auto">${esc(bi(it.desc, lang))}</p>` : ''}</div>`;
  }).join('');
  return `<section class="cv-sec"><h2>${T[lang].education}</h2>${items}</section>`;
}

function secSkills(lang) {
  if (!state.skills.length) return '';
  return `<section class="cv-sec"><h2>${T[lang].skills}</h2><div class="cv-skills">${state.skills.map(s => `<span dir="auto">${esc(s)}</span>`).join('')}</div></section>`;
}

function secLangs(lang) {
  if (!state.languages.length) return '';
  const rows = state.languages.map(it => {
    const name = esc(bi(it.name, lang));
    const lv = LEVELS.find(l => l.v === it.level);
    if (!name) return '';
    return `<span dir="auto"><b>${name}</b>${lv ? ` <span>— ${esc(lv[lang] || lv.en)}</span>` : ''}</span>`;
  }).join('');
  return rows ? `<section class="cv-sec"><h2>${T[lang].languages}</h2><div class="cv-langs">${rows}</div></section>` : '';
}

function secProjects(lang) {
  const list = state.projects.filter(it => bi(it.title, lang) || bi(it.desc, lang));
  if (!list.length) return '';
  const items = list.map(it => {
    const t = esc(bi(it.title, lang));
    return `<div class="cv-item">
      <div class="cv-item-top"><div>${t ? `<p class="cv-item-title" dir="auto">${t}</p>` : ''}${it.link ? `<p class="cv-item-sub"><bdi dir="ltr">${esc(it.link)}</bdi></p>` : ''}</div></div>
      ${bi(it.desc, lang) ? `<p class="cv-item-desc" dir="auto">${esc(bi(it.desc, lang))}</p>` : ''}</div>`;
  }).join('');
  return `<section class="cv-sec"><h2>${T[lang].projects}</h2>${items}</section>`;
}


/* ---------- عناصر الخط الزمني (قالب مساري) ---------- */
function fmtPeriodTL(item, lang) {
  const m = (v, i) => (v && i ? MONTHS[lang][i - 1] + ' ' + v : (v || ''));
  const s = m(item.start && item.start.y, item.start && item.start.m);
  const e = item.current ? T[lang].present : m(item.end && item.end.y, item.end && item.end.m);
  if (s && e) return `${s}<br>${e}`;
  return s || e || '';
}

function tlExp(lang) {
  const list = state.experience.filter(it => bi(it.role, lang) || bi(it.org, lang) || bi(it.desc, lang));
  if (!list.length) return '';
  const items = list.map(it => `<div class="tl-item">
    <div class="tl-date">${fmtPeriodTL(it, lang)}</div>
    <div class="tl-body">
      ${bi(it.role, lang) ? `<p class="cv-item-title" dir="auto">${esc(bi(it.role, lang))}</p>` : ''}
      ${bi(it.org, lang) ? `<p class="cv-item-sub" dir="auto">${esc(bi(it.org, lang))}</p>` : ''}
      ${bullets(bi(it.desc, lang))}
    </div></div>`).join('');
  return `<section class="cv-sec"><h2>${T[lang].experience}</h2><div class="tl">${items}</div></section>`;
}

function tlEdu(lang) {
  const list = state.education.filter(it => bi(it.degree, lang) || bi(it.school, lang));
  if (!list.length) return '';
  const items = list.map(it => `<div class="tl-item">
    <div class="tl-date">${fmtPeriodTL(it, lang)}</div>
    <div class="tl-body">
      ${bi(it.degree, lang) ? `<p class="cv-item-title" dir="auto">${esc(bi(it.degree, lang))}</p>` : ''}
      ${bi(it.school, lang) ? `<p class="cv-item-sub" dir="auto">${esc(bi(it.school, lang))}</p>` : ''}
      ${bi(it.desc, lang) ? `<p class="cv-item-desc" dir="auto">${esc(bi(it.desc, lang))}</p>` : ''}
    </div></div>`).join('');
  return `<section class="cv-sec"><h2>${T[lang].education}</h2><div class="tl">${items}</div></section>`;
}

function headPhoto(lang) {
  const p = state.person;
  const name = esc(bi(p.name, lang));
  const role = esc(bi(p.title, lang));
  const contact = contactItems(lang);
  const initial = (bi(p.name, lang) || p.name.ar || '•').trim().charAt(0);
  const pic = p.photo
    ? `<img class="cv-photo" src="${p.photo}" alt="">`
    : `<div class="monogram" aria-hidden="true">${esc(initial)}</div>`;
  return `<header class="cv-head">${pic}${name ? `<h1 class="cv-name" dir="auto">${name}</h1>` : ''}${role ? `<p class="cv-role" dir="auto">${role}</p>` : ''}${contact ? `<ul class="cv-contact">${contact}</ul>` : ''}</header>`;
}


function headCentered(lang) {
  const name = esc(bi(state.person.name, lang)), role = esc(bi(state.person.title, lang));
  const contact = contactItems(lang);
  return `<header class="cv-head">${name ? `<h1 class="cv-name" dir="auto">${name}</h1>` : ''}${role ? `<p class="cv-role" dir="auto">${role}</p>` : ''}${contact ? `<ul class="cv-contact">${contact}</ul>` : ''}</header>`;
}

function headBento(lang) {
  const p = state.person;
  const name = esc(bi(p.name, lang)), role = esc(bi(p.title, lang));
  const initial = (bi(p.name, lang) || p.name.ar || '•').trim().charAt(0);
  const pic = p.photo ? `<img class="cv-photo" src="${p.photo}" alt="">` : `<div class="monogram" aria-hidden="true">${esc(initial)}</div>`;
  const contact = contactItems(lang);
  return `<header class="cv-head">${pic}<div style="min-width:0">${name ? `<h1 class="cv-name" dir="auto">${name}</h1>` : ''}${role ? `<p class="cv-role" dir="auto">${role}</p>` : ''}${contact ? `<ul class="cv-contact">${contact}</ul>` : ''}</div></header>`;
}

function numHeadings(html) {
  let n = 0;
  return html.replace(/<h2>/g, () => `<h2 data-num="${String(++n).padStart(2, '0')}">`);
}
const span2 = html => html.replace('<section class="cv-sec">', '<section class="cv-sec span2">');

function headHTML(lang) {
  const p = state.person;
  const name = esc(bi(p.name, lang)) || esc(p.name.ar || '');
  const role = esc(bi(p.title, lang));
  const contact = contactItems(lang);
  const photo = p.photo ? `<img class="cv-photo" src="${p.photo}" alt="">` : '';
  return `<header class="cv-head"><div style="display:flex;gap:8mm;align-items:center">
    ${photo}<div style="min-width:0;flex:1">
      ${name ? `<h1 class="cv-name" dir="auto">${name}</h1>` : ''}
      ${role ? `<p class="cv-role" dir="auto">${role}</p>` : ''}
    </div></div>
    ${contact ? `<ul class="cv-contact">${contact}</ul>` : ''}</header>`;
}

function pageHTML(lang, opts = {}) {
  const tpl = state.template;
  const cls = `page tpl-${tpl}${opts.cont ? ' cont' : ''}`;
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  if (isEmpty() && !opts.cont) {
    return `<div class="${cls}" lang="${lang}" dir="${dir}"><div class="page-inner" style="align-items:center;justify-content:center;text-align:center;color:#9aa6a4">
      <div style="max-width:110mm">
        <p style="font-size:15pt;font-weight:600;margin:0 0 6pt">سيرتك تظهر هنا</p>
        <p style="font-size:11pt;margin:0">املأ الاستمارة على الجانب، وستُبنى الصفحة مباشرة. كل ما تكتبه يبقى في متصفحك وحدك.</p>
      </div></div></div>`;
  }

  const mainSections = [secSummary(lang), secExp(lang), secEdu(lang), secProjects(lang)].join('');
  const sideSections = [secSkills(lang), secLangs(lang)].join('');

  if (tpl === 'modern' && !opts.cont) {
    const side = `<aside class="side">
      ${state.person.photo ? `<img class="cv-photo" src="${state.person.photo}" alt="">` : ''}
      <h3>${T[lang].contact}</h3><ul class="cv-contact">${contactItems(lang)}</ul>
      ${sideSections}</aside>`;
    return `<div class="${cls}" lang="${lang}" dir="${dir}">${side}<div class="page-inner">${headHTML(lang)}${mainSections}</div></div>`;
  }

  if (tpl === 'modern' && opts.cont) {
    return `<div class="${cls}" lang="${lang}" dir="${dir}"><div class="page-inner">
      <div class="cont-head">${esc(bi(state.person.name, lang))} — ${T[lang].summary ? '…' : ''}</div>${mainSections}</div></div>`;
  }

  if (tpl === 'sidebar' && !opts.cont) {
    const nm = esc(bi(state.person.name, lang)), rl = esc(bi(state.person.title, lang));
    const ci = contactItems(lang);
    const aside = `<aside class="sb">
      <div class="sb-name">${nm ? `<h1 dir="auto">${nm}</h1>` : ''}${rl ? `<p dir="auto">${rl}</p>` : ''}</div>
      <div class="sb-body">${ci ? `<h3>${T[lang].contact}</h3><ul class="cv-contact">${ci}</ul>` : ''}${sideSections}</div>
    </aside>`;
    return `<div class="${cls}" lang="${lang}" dir="${dir}">${aside}<div class="page-inner">${mainSections}</div></div>`;
  }

  if (tpl === 'timeline') {
    const tlSections = [secSummary(lang), tlExp(lang), tlEdu(lang), secSkills(lang), secLangs(lang), secProjects(lang)].join('');
    return `<div class="${cls}" lang="${lang}" dir="${dir}"><div class="page-inner">${headHTML(lang)}${tlSections}</div></div>`;
  }

  if (tpl === 'photo') {
    const phSections = [secSummary(lang), secExp(lang), secEdu(lang), secSkills(lang), secLangs(lang), secProjects(lang)].join('');
    return `<div class="${cls}" lang="${lang}" dir="${dir}"><div class="page-inner">${headPhoto(lang)}${phSections}</div></div>`;
  }

  if (tpl === 'band' && !opts.cont) {
    const nm = esc(bi(state.person.name, lang)), rl = esc(bi(state.person.title, lang));
    const ci = contactItems(lang);
    const initial = (bi(state.person.name, lang) || state.person.name.ar || '•').trim().charAt(0);
    const pic = state.person.photo ? `<img class="band-photo" src="${state.person.photo}" alt="">` : `<div class="band-mono" aria-hidden="true">${esc(initial)}</div>`;
    return `<div class="${cls}" lang="${lang}" dir="${dir}">
      <div class="band"><div class="band-id">${nm ? `<h1 dir="auto">${nm}</h1>` : ''}${rl ? `<p dir="auto">${rl}</p>` : ''}</div>${pic}</div>
      <div class="band-body"><div class="page-inner">${mainSections}</div>
        <aside class="band-side">${ci ? `<h3>${T[lang].contact}</h3><ul class="cv-contact">${ci}</ul>` : ''}${sideSections}</aside>
      </div></div>`;
  }

  if (tpl === 'executive') {
    const exSections = [secSummary(lang), secExp(lang), secEdu(lang), secSkills(lang), secLangs(lang), secProjects(lang)].join('');
    return `<div class="${cls}" lang="${lang}" dir="${dir}"><div class="page-inner">${headCentered(lang)}${exSections}</div></div>`;
  }

  if (tpl === 'swiss') {
    const sw = numHeadings([secSummary(lang), secExp(lang), secEdu(lang), secSkills(lang), secLangs(lang), secProjects(lang)].join(''));
    return `<div class="${cls}" lang="${lang}" dir="${dir}"><div class="page-inner">${headHTML(lang)}${sw}</div></div>`;
  }

  if (tpl === 'bento') {
    const bt = span2(secSummary(lang)) + secExp(lang) + secEdu(lang) + secSkills(lang) + secLangs(lang) + span2(secProjects(lang));
    return `<div class="${cls}" lang="${lang}" dir="${dir}"><div class="page-inner">${headBento(lang)}${bt}</div></div>`;
  }

  const single = [secSummary(lang), secExp(lang), secEdu(lang), secSkills(lang), secLangs(lang), secProjects(lang)].join('');
  return `<div class="${cls}" lang="${lang}" dir="${dir}"><div class="page-inner">${headHTML(lang)}${single}</div></div>`;
}

/* ---------- تقسيم على صفحات A4 ---------- */
function paginate() {
  const pagesEl = $('#pages');
  if (!pagesEl) return;
  const lang = state.output;
  let guard = 0;
  while (guard++ < 12) {
    const page = pagesEl.lastElementChild;
    if (!page) break;
    const holder = page.querySelector('.page-inner');
    if (!holder) break;
    if (holder.scrollHeight <= holder.clientHeight + 2) break;
    const secs = Array.from(holder.querySelectorAll(':scope > .cv-sec'));
    if (secs.length <= 1) { page.style.height = 'auto'; page.style.minHeight = '297mm'; break; }
    const last = secs[secs.length - 1];
    let next = pagesEl.querySelector('.page.next');
    if (!next) {
      next = document.createElement('div');
      next.className = `page tpl-${state.template} cont next`;
      next.lang = lang; next.dir = lang === 'ar' ? 'rtl' : 'ltr';
      next.innerHTML = `<div class="page-inner"><div class="cont-head">${esc(bi(state.person.name, lang))}</div></div>`;
      pagesEl.appendChild(next);
    }
    next.querySelector('.page-inner').appendChild(last);
  }
  pagesEl.querySelectorAll('.page.next').forEach(p => p.classList.remove('next'));
}

function fitZoom() {
  const vp = $('#viewport'), pagesEl = $('#pages');
  if (!vp || !pagesEl) return;
  const page = pagesEl.firstElementChild;
  if (!page) return;
  const avail = vp.clientWidth - 2;
  const w = page.offsetWidth || 794;
  const z = Math.max(0.2, Math.min(1, avail / w));
  pagesEl.style.zoom = z;
  vp.style.height = '';
}

function updateCount() {
  const el = $('#page-count');
  if (!el) return;
  const n = $('#pages').children.length;
  el.textContent = n === 1 ? 'صفحة واحدة' : n === 2 ? 'صفحتان' : `${n} صفحات`;
}

function renderPreview() {
  const el = $('#pages');
  if (!el) return;
  el.innerHTML = pageHTML(state.output);
  paginate();
  fitZoom();
  updateCount();
}

/* ================= أحداث ================= */
let renderTimer = null;
function schedulePreview() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderPreview, 140);
}

function newEntry(kind) {
  const base = { start: { m: '', y: '' }, end: { m: '', y: '' }, current: false };
  if (kind === 'languages') return { name: { ar: '', intl: '' }, level: 'b2' };
  if (kind === 'experience') return Object.assign(base, { role: { ar: '', intl: '' }, org: { ar: '', intl: '' }, desc: { ar: '', intl: '' } });
  if (kind === 'education') return Object.assign(base, { degree: { ar: '', intl: '' }, school: { ar: '', intl: '' }, desc: { ar: '', intl: '' } });
  return { title: { ar: '', intl: '' }, desc: { ar: '', intl: '' }, link: '' };
}

function move(arr, i, dir) {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
}

document.addEventListener('input', e => {
  const t = e.target;
  if (!t.matches('[data-path]')) return;
  const path = t.dataset.path;
  const val = t.type === 'checkbox' ? t.checked : t.value;
  setPath(path, val);
  save(); schedulePreview();
  if (t.type === 'checkbox' || t.tagName === 'SELECT') renderForm();
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'photo-input' && t.files && t.files[0]) handlePhoto(t.files[0]);
});

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, k = b.dataset.k, i = Number(b.dataset.i);
  if (act === 'add') { state[k].push(newEntry(k)); renderForm(); schedulePreview(); save(); scrollLastIntoView(k); }
  else if (act === 'del') { state[k].splice(i, 1); renderForm(); schedulePreview(); save(); }
  else if (act === 'up') { move(state[k], i, -1); renderForm(); schedulePreview(); save(); }
  else if (act === 'down') { move(state[k], i, 1); renderForm(); schedulePreview(); save(); }
  else if (act === 'del-skill') { state.skills.splice(i, 1); renderForm(); schedulePreview(); save(); }
  else if (act === 'add-link') { state.person.links.push({ label: '', url: '' }); renderForm(); save(); }
  else if (act === 'del-link') { state.person.links.splice(i, 1); renderForm(); schedulePreview(); save(); }
  else if (act === 'del-photo') { state.person.photo = ''; renderForm(); schedulePreview(); save(); }
});

function scrollLastIntoView(kind) {
  const boxes = $$(`[data-k="${kind}"]`).map(el => el.closest('.entry')).filter(Boolean);
  const last = boxes[boxes.length - 1];
  if (last) last.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/* إضافة مهارة */
document.addEventListener('keydown', e => {
  if (e.target.id !== 'skill-input') return;
  if (e.key !== 'Enter' && e.key !== ',') return;
  e.preventDefault();
  const v = e.target.value.trim().replace(/,$/, '');
  if (!v) return;
  if (!state.skills.some(s => s.toLowerCase() === v.toLowerCase())) state.skills.push(v);
  e.target.value = '';
  renderForm(); schedulePreview(); save();
  const inp = $('#skill-input'); if (inp) inp.focus();
});

/* صورة شخصية: تصغير ثم تخزين */
function handlePhoto(file) {
  if (!file.type.startsWith('image/')) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const S = 320;
    const c = document.createElement('canvas'); c.width = S; c.height = S;
    const ctx = c.getContext('2d');
    const side = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
    state.person.photo = c.toDataURL('image/jpeg', 0.82);
    URL.revokeObjectURL(url);
    renderForm(); schedulePreview(); save();
    toast('أُضيفت الصورة');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('تعذّر قراءة الصورة'); };
  img.src = url;
}

/* أزرار الإعدادات */
$$('[data-seg]').forEach(seg => {
  seg.addEventListener('click', e => {
    const b = e.target.closest('button[data-val]');
    if (!b) return;
    const key = seg.dataset.seg;
    $$('button', seg).forEach(x => x.classList.toggle('on', x === b));
    state[key] = b.dataset.val;
    save();
    if (key === 'edit') { renderForm(); } else { renderPreview(); }
    if (key === 'output') { /* اللغة تغيّر العناوين فقط */ }
  });
});

$$('.tab').forEach(tab => tab.addEventListener('click', () => {
  $$('.tab').forEach(t => t.classList.toggle('on', t === tab));
  document.body.dataset.tab = tab.dataset.tab;
  if (tab.dataset.tab === 'preview') setTimeout(fitZoom, 30);
}));

$('#btn-print').addEventListener('click', () => {
  if (isEmpty()) { toast('املأ الاستمارة أولاً'); return; }
  renderPreview();
  setTimeout(() => window.print(), 120);
});

$('#btn-sample').addEventListener('click', () => {
  if (!isEmpty() && !confirm('سيُستبدل ما كتبته بمثال جاهز. هل تريد المتابعة؟')) return;
  state = merge(blankState(), sample());
  state.output = $('#pages') && document.querySelector('[data-seg="output"] .on') ? document.querySelector('[data-seg="output"] .on').dataset.val : 'ar';
  state.template = document.querySelector('[data-seg="template"] .on').dataset.val;
  syncSegs(); renderForm(); renderPreview(); save();
  toast('مثال جاهز — عدّله كما تريد');
});

$('#btn-reset').addEventListener('click', () => {
  if (!confirm(UI.resetConfirm)) return;
  state = blankState(); syncSegs(); renderForm(); renderPreview(); save();
  toast('مُسحت البيانات');
});

function syncSegs() {
  $$('[data-seg]').forEach(seg => {
    const key = seg.dataset.seg;
    $$('button', seg).forEach(b => b.classList.toggle('on', b.dataset.val === state[key]));
  });
}

window.addEventListener('resize', () => { clearTimeout(window._rz); window._rz = setTimeout(fitZoom, 120); });

/* ================= مثال ================= */
function sample() {
  return {
    v: 1, output: 'ar', template: 'classic', edit: 'ar',
    person: {
      name: { ar: 'يوسف العلمي', intl: 'Youssef Alami' },
      title: { ar: 'طالب هندسة برمجيات، باحث عن تدريب', intl: 'Étudiant en génie logiciel, à la recherche d\'un stage' },
      phone: '+212 6 12 34 56 78', email: 'youssef.alami@exemple.com',
      city: { ar: 'الناظور', intl: 'Nador' },
      links: [{ label: 'linkedin.com/in/youssef-alami', url: 'linkedin.com/in/youssef-alami' }],
      photo: ''
    },
    summary: {
      ar: 'طالب في السنة الثانية هندسة برمجيات، مهتم بتطوير الويب وتجربة المستخدم. أبحث عن تدريب صيفي أطبّق فيه ما تعلّمته وأتعلّم من فريق حقيقي.',
      intl: 'Étudiant en 2e année de génie logiciel, passionné par le développement web et l\'expérience utilisateur. Je cherche un stage d\'été pour appliquer mes acquis au sein d\'une équipe.'
    },
    experience: [
      {
        role: { ar: 'متطوّع — تنظيم ورقمنة', intl: 'Bénévole — organisation et numérisation' },
        org: { ar: 'جمعية شباب الناظور', intl: 'Association Jeunesse de Nador' },
        start: { m: '6', y: '2025' }, end: { m: '9', y: '2025' }, current: false,
        desc: { ar: 'تنظيم حملة تنظيف الشاطئ بمشاركة 40 متطوّعاً\nإعداد جداول المشاركين ومعالجة التسجيلات على Excel', intl: '' }
      },
      {
        role: { ar: 'بائع مساعد (عمل موسمي)', intl: 'Vendeur assistant (saisonnier)' },
        org: { ar: 'مكتبة الأمل — الناظور', intl: 'Librairie Al Amal — Nador' },
        start: { m: '7', y: '2024' }, end: { m: '8', y: '2024' }, current: false,
        desc: { ar: 'خدمة الزبائن وتدبير المخزون اليومي\nإعداد جرد نهاية الموسم', intl: '' }
      }
    ],
    education: [
      {
        degree: { ar: 'بكالوريا علوم رياضية — بميزة', intl: 'Baccalauréat sciences mathématiques — mention' },
        school: { ar: 'ثانوية عبد الكريم الخطابي، الناظور', intl: 'Lycée Abdelkrim El Khattabi, Nador' },
        start: { m: '', y: '2024' }, end: { m: '', y: '2025' }, current: false,
        desc: { ar: 'معدل 16,45', intl: '' }
      }
    ],
    skills: ['HTML / CSS', 'JavaScript', 'Python', 'Excel', 'تنظيم الوقت', 'العمل الجماعي'],
    languages: [
      { name: { ar: 'العربية', intl: 'Arabe' }, level: 'native' },
      { name: { ar: 'الأمازيغية', intl: 'Amazigh' }, level: 'native' },
      { name: { ar: 'الفرنسية', intl: 'Français' }, level: 'b1' },
      { name: { ar: 'الإنجليزية', intl: 'Anglais' }, level: 'a2' }
    ],
    projects: [
      {
        title: { ar: 'تطبيق ويب لتدبير المهام الدراسية', intl: 'Application web de gestion des tâches' },
        desc: { ar: 'بنيتُه بـHTML وJavaScript، يخزّن المهام محلياً ويعمل دون اتصال.', intl: '' },
        link: 'github.com/youssef-alami/tasks'
      }
    ]
  };
}

/* ================= تشغيل ================= */
(function init() {
  const q = new URLSearchParams(location.search);
  if (q.get('demo') === '1') state = merge(blankState(), sample());
  if (q.get('tpl')) state.template = q.get('tpl');
  if (q.get('lang')) state.output = q.get('lang');
  if (q.get('edit')) state.edit = q.get('edit');
  if (q.get('preview') === '1') document.body.classList.add('preview-only');
  document.body.dataset.tab = 'form';
  syncSegs();
  renderForm();
  renderPreview();
  requestAnimationFrame(fitZoom);
  window.addEventListener('load', () => { fitZoom(); renderPreview(); });
})();
