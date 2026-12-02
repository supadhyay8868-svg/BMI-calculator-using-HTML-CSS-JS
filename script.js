/* Vitalis BMI Calculator — vanilla JS */
(() => {
  'use strict';

  // ---------- Config ----------
  const STORE_KEY = 'vitalis_bmi_history';
  const MIN_BMI = 10, MAX_BMI = 40;           // gauge scale
  const CATS = [
    { key: 'under', name: 'Underweight',   max: 18.5, color: '#38bdf8',
      title: 'Slightly below the typical range',
      text: 'Your BMI suggests you may be underweight. This can be perfectly normal for some people, but it is worth checking in with a professional if it is unexpected.',
      tips: ['Add nutrient-dense foods like nuts, dairy, legumes and whole grains.', 'Eat regular meals with healthy snacks in between.', 'Include strength training to build lean muscle.', 'Talk to a doctor if you have lost weight without trying.'] },
    { key: 'ok', name: 'Normal Weight', max: 25, color: '#34d399',
      title: 'You are in the healthy range',
      text: 'Great news — your BMI falls within the standard healthy range for adults. Keep up the habits that support your wellbeing.',
      tips: ['Aim for 150 minutes of moderate activity each week.', 'Keep a balanced diet rich in vegetables, fruit and protein.', 'Sleep 7–9 hours and stay hydrated.', 'Recheck occasionally to stay on track.'] },
    { key: 'over', name: 'Overweight',  max: 30, color: '#fbbf24',
      title: 'A little above the typical range',
      text: 'Your BMI is slightly above the healthy range. Small, steady lifestyle changes can make a meaningful difference over time.',
      tips: ['Walk daily and build up to regular exercise.', 'Swap sugary drinks and ultra-processed snacks for whole foods.', 'Watch portion sizes and eat mindfully.', 'Consider a check-up to review blood pressure and cholesterol.'] },
    { key: 'obese', name: 'Obese',     max: Infinity, color: '#f87171',
      title: 'Well above the typical range',
      text: 'Your BMI is in the obese range, which is linked to higher risk of some health conditions. Support is available and gradual progress counts.',
      tips: ['Speak with a doctor or dietitian about a plan that suits you.', 'Start with low-impact activity such as walking or swimming.', 'Set small, realistic goals rather than drastic changes.', 'Track habits like sleep, meals and movement.'] }
  ];

  // ---------- Element helpers ----------
  const $ = id => document.getElementById(id);
  const el = {
    form: $('bmiForm'), age: $('age'), cm: $('heightCm'), ft: $('heightFt'), inch: $('heightIn'),
    weight: $('weight'), wUnit: $('weightUnit'), calc: $('calcBtn'), reset: $('resetBtn'),
    hMetric: $('heightMetric'), hImp: $('heightImperial'),
    empty: $('empty'), dash: $('dash'), val: $('bmiVal'), badge: $('catBadge'),
    needle: $('needle'), marker: $('marker'), prog: $('progFill'), arcs: $('arcs'),
    wRange: $('wRange'), wDiff: $('wDiff'), diffLbl: $('diffLbl'),
    msgTitle: $('msgTitle'), msgText: $('msgText'), tips: $('tips'), ageNote: $('ageNote'),
    histList: $('histList'), histEmpty: $('histEmpty'), clear: $('clearBtn')
  };
  const units = { height: 'cm', weight: 'kg' };

  // ---------- Pure helpers ----------
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const getCat = bmi => CATS.find(c => bmi < c.max);
  const calcBMI = (kg, m) => kg / (m * m);
  const bmiToAngle = bmi => ((clamp(bmi, MIN_BMI, MAX_BMI) - MIN_BMI) / (MAX_BMI - MIN_BMI)) * 180;
  const fmtW = kg => units.weight === 'kg' ? `${kg.toFixed(1)} kg` : `${(kg * 2.20462).toFixed(1)} lb`;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Gauge arcs (SVG) ----------
  const polar = (a, r = 100) => {                 // angle 0 = left, 180 = right
    const rad = Math.PI - (a * Math.PI) / 180;
    return [120 + r * Math.cos(rad), 120 - r * Math.sin(rad)];
  };
  function drawArcs() {
    const stops = [MIN_BMI, 18.5, 25, 30, MAX_BMI];
    el.arcs.innerHTML = CATS.map((c, i) => {
      const gap = 1.5;
      const [x1, y1] = polar(bmiToAngle(stops[i]) + gap);
      const [x2, y2] = polar(bmiToAngle(stops[i + 1]) - gap);
      return `<path d="M${x1} ${y1} A100 100 0 0 1 ${x2} ${y2}" stroke="${c.color}" opacity=".9"/>`;
    }).join('');
  }

  // ---------- Validation ----------
  function setErr(id, msg) {
    const e = $(id + 'Err');
    e.textContent = msg || '';
    e.closest('.field').classList.toggle('bad', !!msg);
  }
  function readInputs() {
    let ok = true, heightCm, kg;
    const age = parseFloat(el.age.value);
    if (!el.age.value || isNaN(age) || age < 2 || age > 120 || !Number.isInteger(age)) {
      setErr('age', 'Enter a whole-number age between 2 and 120.'); ok = false;
    } else setErr('age');

    if (units.height === 'cm') heightCm = parseFloat(el.cm.value);
    else {
      const f = parseFloat(el.ft.value), i = parseFloat(el.inch.value || 0);
      heightCm = (isNaN(f) || isNaN(i) || i < 0 || i >= 12) ? NaN : (f * 12 + i) * 2.54;
    }
    if (isNaN(heightCm) || heightCm < 50 || heightCm > 272) {
      setErr('height', units.height === 'cm' ? 'Enter a height between 50 and 272 cm.' : 'Enter feet (2–8) and inches (0–11.9).'); ok = false;
    } else setErr('height');

    kg = parseFloat(el.weight.value);
    if (!isNaN(kg) && units.weight === 'lb') kg /= 2.20462;
    if (isNaN(kg) || kg < 10 || kg > 500) {
      setErr('weight', units.weight === 'kg' ? 'Enter a weight between 10 and 500 kg.' : 'Enter a weight between 22 and 1100 lb.'); ok = false;
    } else setErr('weight');

    return ok ? { age, kg, heightCm, gender: document.querySelector('input[name=gender]:checked').value } : null;
  }

  // ---------- Unit conversion ----------
  function setUnit(type, val) {
    if (units[type] === val) return;
    if (type === 'height') {
      if (val === 'ft') {                          // cm -> ft/in
        const cm = parseFloat(el.cm.value);
        if (!isNaN(cm)) { const t = cm / 2.54; el.ft.value = Math.floor(t / 12); el.inch.value = (t % 12).toFixed(1); }
      } else {                                     // ft/in -> cm
        const f = parseFloat(el.ft.value);
        if (!isNaN(f)) el.cm.value = ((f * 12 + (parseFloat(el.inch.value) || 0)) * 2.54).toFixed(1);
      }
      el.hMetric.hidden = val !== 'cm'; el.hImp.hidden = val !== 'ft';
    } else {
      const w = parseFloat(el.weight.value);
      if (!isNaN(w)) el.weight.value = (val === 'lb' ? w * 2.20462 : w / 2.20462).toFixed(1);
      el.wUnit.textContent = val; el.weight.placeholder = val === 'kg' ? 'e.g. 68' : 'e.g. 150';
    }
    units[type] = val;
    document.querySelectorAll(`[data-unit=${type}]`).forEach(b => b.classList.toggle('active', b.dataset.val === val));
    setErr(type);
  }

  // ---------- Animations ----------
  function countUp(target, ms = 1500) {
    const t0 = performance.now();
    const step = now => {
      const p = clamp((now - t0) / ms, 0, 1), eased = 1 - Math.pow(1 - p, 3);
      el.val.textContent = (target * eased).toFixed(2);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- Render result ----------
  function showResult(d) {
    const bmi = calcBMI(d.kg, d.heightCm / 100);
    const cat = getCat(bmi), m = d.heightCm / 100;
    document.documentElement.style.setProperty('--accent', cat.color);

    el.empty.hidden = true; el.dash.hidden = false;
    el.dash.classList.remove('reveal'); void el.dash.offsetWidth; el.dash.classList.add('reveal');

    // Reset then animate gauge, marker and progress bar
    el.needle.style.transform = 'rotate(0deg)'; el.marker.style.left = '0%'; el.prog.style.width = '0%';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.needle.style.transform = `rotate(${bmiToAngle(bmi)}deg)`;
      const pct = (clamp(bmi, MIN_BMI, MAX_BMI) - MIN_BMI) / (MAX_BMI - MIN_BMI) * 100;
      el.marker.style.left = pct + '%'; el.prog.style.width = pct + '%';
    }));
    countUp(bmi);
    el.badge.textContent = cat.name;

    // Healthy weight range for BMI 18.5–24.9
    const lo = 18.5 * m * m, hi = 24.9 * m * m;
    el.wRange.textContent = `${fmtW(lo)} – ${fmtW(hi)}`;
    if (d.kg < lo) { el.diffLbl.textContent = 'To reach healthy range'; el.wDiff.textContent = `+${fmtW(lo - d.kg)}`; }
    else if (d.kg > hi) { el.diffLbl.textContent = 'To reach healthy range'; el.wDiff.textContent = `−${fmtW(d.kg - hi)}`; }
    else { el.diffLbl.textContent = 'Status'; el.wDiff.textContent = 'Within range ✓'; }

    el.msgTitle.textContent = cat.title; el.msgText.textContent = cat.text;
    el.tips.innerHTML = cat.tips.map(t => `<li>${esc(t)}</li>`).join('');
    el.ageNote.hidden = d.age >= 18;
    if (d.age < 18) el.ageNote.textContent = 'Note: for children and teens (under 18), BMI is interpreted using age- and sex-specific percentiles, so the adult categories above may not apply. Please ask a paediatrician.';

    saveHistory({ bmi: +bmi.toFixed(2), cat: cat.name, color: cat.color, age: d.age, gender: d.gender, date: new Date().toISOString() });
    if (window.innerWidth <= 860) el.dash.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- History (localStorage) ----------
  const loadHistory = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch { return []; } };
  function saveHistory(entry) {
    const list = loadHistory(); list.unshift(entry);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, 20))); } catch { /* storage unavailable */ }
    renderHistory();
  }
  function renderHistory() {
    const list = loadHistory();
    el.histEmpty.hidden = list.length > 0; el.clear.hidden = list.length === 0;
    el.histList.innerHTML = list.map((h, i) => {
      const d = new Date(h.date);
      const when = isNaN(d) ? '' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
      return `<li style="animation-delay:${i * 40}ms">
        <span class="h-bmi" style="color:${esc(h.color)}">${Number(h.bmi).toFixed(2)}</span>
        <span class="h-meta"><b>${esc(when)}</b><br>${esc(h.gender)}, age ${esc(h.age)}</span>
        <span class="h-cat" style="color:${esc(h.color)};background:${esc(h.color)}22">${esc(h.cat)}</span></li>`;
    }).join('');
  }

  // ---------- Events ----------
  document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => setUnit(b.dataset.unit, b.dataset.val)));

  el.form.addEventListener('submit', e => {
    e.preventDefault();
    const data = readInputs();
    if (!data) { const bad = el.form.querySelector('.field.bad input'); if (bad) bad.focus(); return; }
    el.calc.classList.add('loading'); el.calc.querySelector('.lbl').textContent = 'Calculating…';
    setTimeout(() => {                                   // short loading animation
      el.calc.classList.remove('loading'); el.calc.querySelector('.lbl').textContent = 'Calculate BMI';
      showResult(data);
    }, 1100);
  });

  el.reset.addEventListener('click', () => {
    el.form.reset();
    ['age', 'height', 'weight'].forEach(k => setErr(k));
    setUnit('height', 'cm'); setUnit('weight', 'kg');
    el.dash.hidden = true; el.empty.hidden = false;
    el.needle.style.transform = 'rotate(0deg)';
    document.documentElement.style.setProperty('--accent', '#34d399');
  });

  el.clear.addEventListener('click', () => {
    if (!confirm('Clear all saved BMI history?')) return;
    try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
    renderHistory();
  });

  // Clear an error as soon as the user edits the field
  [['age', el.age], ['height', el.cm], ['height', el.ft], ['height', el.inch], ['weight', el.weight]]
    .forEach(([k, i]) => i.addEventListener('input', () => setErr(k)));

  // ---------- Init ----------
  drawArcs();
  renderHistory();
})();