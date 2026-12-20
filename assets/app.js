/* حاسبة الأجر الصافي — المغرب 2026
 * القواعد: المدونة العامة للضرائب 2026 (المواد 59، 73، 74)، نسب CNSS وAMO.
 */
(function () {
  'use strict';

  var RULES = {
    year: 2026,
    cnssRate: 0.0448,       // 0,52% + 3,96%
    cnssCeiling: 6000,      // درهم في الشهر
    amoRate: 0.0226,
    fpRateLow: 0.35,        // الأجر السنوي <= 78.000
    fpRateHigh: 0.25,
    fpThresholdAnnual: 78000,
    fpCapAnnual: 35000,
    familyPerYear: 600,     // لكل شخص متحمَّل
    familyMax: 6,
    // جدول سنوي (المادة 73)
    brackets: [
      { upTo: 40000, rate: 0 },
      { upTo: 60000, rate: 0.10 },
      { upTo: 80000, rate: 0.20 },
      { upTo: 100000, rate: 0.30 },
      { upTo: 180000, rate: 0.34 },
      { upTo: Infinity, rate: 0.37 }
    ]
  };

  function irAnnual(taxableAnnual) {
    var tax = 0, floor = 0;
    for (var i = 0; i < RULES.brackets.length; i++) {
      var b = RULES.brackets[i];
      if (taxableAnnual > floor) {
        tax += (Math.min(taxableAnnual, b.upTo) - floor) * b.rate;
      }
      floor = b.upTo;
    }
    return Math.max(0, tax);
  }

  function compute(grossMonthly, dependants) {
    var gross = Math.max(0, Number(grossMonthly) || 0);
    var deps = Math.min(RULES.familyMax, Math.max(0, Math.round(Number(dependants) || 0)));

    var cnss = RULES.cnssRate * Math.min(gross, RULES.cnssCeiling);
    var amo = RULES.amoRate * gross;

    var grossAnnual = gross * 12;
    var fpRate = grossAnnual <= RULES.fpThresholdAnnual ? RULES.fpRateLow : RULES.fpRateHigh;
    var fp = Math.min(gross * fpRate, RULES.fpCapAnnual / 12);

    var taxable = Math.max(0, gross - cnss - amo - fp);
    var taxableAnnual = taxable * 12;

    var irGrossAnnual = irAnnual(taxableAnnual);
    var familyAnnual = Math.min(deps, RULES.familyMax) * RULES.familyPerYear;
    var irAnnualNet = Math.max(0, irGrossAnnual - familyAnnual);

    var irGross = irGrossAnnual / 12;
    var family = Math.min(irGrossAnnual, familyAnnual) / 12;
    var ir = irAnnualNet / 12;

    var net = Math.max(0, gross - cnss - amo - ir);

    return {
      gross: gross, cnss: cnss, amo: amo, fp: fp, fpRate: fpRate,
      taxable: taxable, irGross: irGross, family: family, ir: ir, net: net,
      deps: deps
    };
  }

  var nf = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function money(v) { return nf.format(Math.round(v * 100) / 100); }

  var form = document.getElementById('calc-form');
  var result = document.getElementById('result');
  var grossInput = document.getElementById('gross');
  var depsInput = document.getElementById('dependants');

  function set(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }
  function neg(v) { return v > 0.004 ? '- ' + money(v) : money(0); }

  function render() {
    var r = compute(grossInput.value, depsInput.value);

    set('net-value', money(r.net));
    set('net-annual', 'أي ' + money(r.net * 12) + ' درهم في السنة');
    set('row-gross', money(r.gross));
    set('row-cnss', neg(r.cnss));
    set('row-amo', neg(r.amo));
    set('row-fp', neg(r.fp));
    set('row-taxable', money(r.taxable));
    set('row-ir-gross', neg(r.irGross));
    set('row-family', (r.family > 0.004 ? '+ ' : '') + money(r.family));
    set('row-ir', neg(r.ir));
    set('row-net', money(r.net));

    var pct = Math.round(r.fpRate * 100);
    set('fp-note', 'المصاريف المهنية طُبِّقت بنسبة ' + pct + '% ' +
      (r.fpRate === RULES.fpRateLow ? '(الأجر السنوي لا يتجاوز 78.000 درهم)' : '(الأجر السنوي يتجاوز 78.000 درهم)'));

    result.hidden = false;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    render();
  });

  [grossInput, depsInput].forEach(function (el) {
    el.addEventListener('input', function () {
      if (!result.hidden) render();
    });
  });

  // عرض أولي: من رابط المشاركة إن وُجد، وإلا مثال 5.000 درهم وشخص واحد
  try {
    var q = new URLSearchParams(window.location.search);
    if (q.has('gross')) grossInput.value = q.get('gross');
    if (q.has('deps')) depsInput.value = q.get('deps');
  } catch (err) { /* تجاهل */ }
  render();

  window.HasibatCalc = { compute: compute, RULES: RULES };
})();
