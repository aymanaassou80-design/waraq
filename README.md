# waraq · ورق

**ورق** — أدوات مغربية مجانية تعمل داخل المتصفح. لا تسجيل، لا إعلانات، لا تتبع.

Free Arabic tools that run in the browser. No signup, no ads, no tracking.

- **Live:** https://hasibat.web.app (the site moves to waraq.web.app once the PDF tools ship)
- **الأدوات:** أدوات PDF (`/pdf/`) · مولّد السيرة الذاتية (`/cv/`)
- **Stack:** HTML + CSS + vanilla JavaScript. No framework, no build step.
- **Language:** Arabic, RTL, mobile-first (360px and up).

![screenshot](screenshot.png)

## البنية

```
index.html        صفحة الأدوات (الفهرس)
privacy/          سياسة الخصوصية
contact/          الاتصال
assets/           التنسيقات المشتركة (نظام تصميم واحد)
cv/               مولّد السيرة الذاتية
pdf/              أدوات PDF (يُبنى في مسار منفصل)
favicon.svg · icon-*.png · apple-touch-icon.png · og.png · site.webmanifest
```

كل أداة صفحة مستقلة داخل المجلد الخاص بها، وتُضاف أداة جديدة بإضافة مجلدها وبطاقة واحدة في `index.html`.

## أدوات PDF: تنظيم الصفحات وتعبئة النماذج

أُضيفت أداتان داخل `/pdf/` (تبويبان جديدتان، بنفس الترويسة والتنسيق):

- **تنظيم الصفحات** (`/pdf/#organize`): صور مصغّرة لكل صفحة، سحب لإعادة الترتيب، حذف صفحة بزر ×، تراجع، ثم أرقام صفحات (موضع، صيغة، حجم، بداية، تخطّي الغلاف) وعلامة مائية (نص، حجم، زاوية، شفافية، تكرار). التنفيذ بـ pdf-lib.
- **تعبئة النماذج** (`/pdf/#fill`): تقرأ حقول AcroForm من pdf.js، ترسم كل حقل فوق مكانه في الصفحة، تُكتب القيم، ثم يُسطّح النموذج (flatten) ويُحمّل. إن لم يكن للملف حقول، تُعرض رسالة صريحة بدل الفشل الصامت.

ملفات الكود: `pdf/organize.js` و`pdf/fill.js`، مع واجهة مشتركة (`window.WaraqPdf`) يعرضها `pdf/app.js`.

**حدود مقصودة ومعلنة على الصفحة نفسها:**

- أرقام الصفحات نص متجهي (Helvetica)، والعلامة المائية تُرسم كصورة لأن pdf-lib لا يُشكّل الحروف العربية؛ لذلك لا تكون قابلة للتحديد.
- إعادة الترتيب تحذف حقول النماذج التفاعلية من الملف الناتج (تُزال مراجع Widgets حتى لا يبقى الملف بمراجع مكسورة). العمّم النموذج أولاً ثم رتّب.
- في تعبئة النماذج، القيم العربية تُرسم كصورة فوق الحقل (تشكيل صحيح)، والقيم اللاتينية تُكتب نصاً حقيقياً. الناتج مُسطّح دائماً.
- حقول التوقيع غير مدعومة. ملفات XFA قد لا تظهر حقولها.
- لا سيرفر ولا رفع: كل شيء داخل المتصفح.

## التشغيل

```bash
git clone https://github.com/aymanaassou80-design/hasibat.git
cd hasibat
python3 -m http.server 8080   # ثم افتح http://localhost:8080
```

## النشر

Firebase Hosting (موقع `hasibat` في مشروع `focusly-web`):

```bash
git clone https://github.com/aymanaassou80-design/hasibat.git   # دائماً نسخة جديدة من main
cd hasibat
firebase deploy --only hosting:hasibat --project focusly-web
```

انشر دائماً من نسخة جديدة من `main`: الموقع كله يُنشر معاً، ونشر نسخة قديمة يمحو عمل الأدوات الأخرى.

## أداة مسحوبة: حاسبة الأجر الصافي

بدأ الموقع (تحت اسم hasibat) بحاسبة الأجر الصافي (قواعد 2026). سُحبت من الصفحة الرئيسية، والكود ما زال في `assets/app.js` مع طريقة الحساب ومصادرها، للرجوع إليها أو لإعادة نشرها في صفحة مستقلة لاحقاً.

| السطر | القاعدة (2026) |
| --- | --- |
| CNSS | 4,48% من الأجر الخام، على أساس لا يتجاوز 6.000 درهم/شهر (الحد الأقصى 268,80). |
| AMO | 2,26% من الأجر الخام كاملاً، بلا سقف. |
| المصاريف المهنية | 35% إذا لم يتجاوز الأجر السنوي 78.000 درهم، و25% إذا تجاوزه، بسقف 35.000 درهم/سنة. |
| الضريبة على الدخل | 0% حتى 40.000 درهم سنوياً، ثم 10% و20% و30% و34% و37%. |
| الأعباء العائلية | 600 درهم/سنة لكل شخص متحمَّل، في حدود 6. |

المصادر: المديرية العامة للضرائب (https://www.tax.gov.ma/wps/portal/DGI/Vos-impots-procedures/Impots-sur-le-revenu) · المدونة العامة للضرائب 2026 (https://ccme.ma/files/CGI%2B2026%2BFR.pdf) · الوكالة الوطنية للتأمين الصحي (https://www.assurancemaladie.ma/lagence/presentation/la-couverture-medicale-de-base/amo/secteur-prive/) · ACAPS (https://www.acaps.ma/sites/default/files/2025-02/fiche_synthetique_cnss.pdf) · CLEISS (https://www.cleiss.fr/docs/cotisations/maroc.html)
