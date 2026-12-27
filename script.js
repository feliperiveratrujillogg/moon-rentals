// Footer year
document.getElementById('year').textContent = new Date().getFullYear();

// Mobile nav
const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');
navToggle.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  navToggle.setAttribute('aria-expanded', open);
});
navLinks.querySelectorAll('a').forEach(a => a.addEventListener('click', () => navLinks.classList.remove('open')));

// Request Services modal
const modal = document.getElementById('quoteModal');
let lastFocused = null;

function openModal() {
  lastFocused = document.activeElement;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  navLinks.classList.remove('open');
  const first = modal.querySelector('input:not([type=hidden]):not([tabindex="-1"])');
  if (first) first.focus();
}

function closeModal() {
  modal.hidden = true;
  document.body.classList.remove('modal-open');
  if (lastFocused) lastFocused.focus();
}

document.querySelectorAll('[data-modal-open]').forEach(b => b.addEventListener('click', openModal));
document.querySelectorAll('[data-modal-close]').forEach(b => b.addEventListener('click', closeModal));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.hidden) closeModal();
  // Trap focus inside the modal
  if (e.key === 'Tab' && !modal.hidden) {
    const f = [...modal.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea')]
      .filter(el => !el.disabled && el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

// Item checkboxes enable their qty field
document.querySelectorAll('[data-item]').forEach(cb => {
  const qty = cb.closest('.item-row').querySelector('.qty');
  cb.addEventListener('change', () => {
    qty.disabled = !cb.checked;
    if (cb.checked) { qty.value = qty.value || 1; qty.focus(); } else { qty.value = ''; }
  });
});

// Decoration services → reveal the "vibe" textarea
const decorCheck = document.getElementById('decorCheck');
const decorWrap = document.getElementById('decorFieldWrap');
if (decorCheck && decorWrap) {
  decorCheck.addEventListener('change', () => {
    decorWrap.hidden = !decorCheck.checked;
    if (decorCheck.checked) decorWrap.querySelector('textarea').focus();
  });
}

// Any "Request Decoration" button auto-ticks the decoration box after modal opens
document.querySelectorAll('[data-prefill-decor]').forEach(b => {
  b.addEventListener('click', () => {
    setTimeout(() => {
      if (decorCheck && !decorCheck.checked) {
        decorCheck.checked = true;
        decorCheck.dispatchEvent(new Event('change'));
      }
    }, 30);
  });
});

// Date min = today
const dateInput = document.getElementById('date');
dateInput.min = new Date().toISOString().split('T')[0];

// Copy the request into the lead tracker (/tracker). Never blocks or breaks the form.
function sendToTracker(data) {
  try {
    const val = k => String(data.get(k) || '').trim();
    const items = [], lines = [];
    const known = ['Name', 'Email', 'Event Date', 'Event Location'];
    for (const [k, v] of data.entries()) {
      if (k.startsWith('_') || known.includes(k) || typeof v !== 'string' || !v.trim()) continue;
      if (k.endsWith('(qty)')) items.push(v + ' × ' + k.replace(' (qty)', ''));
      else lines.push(k + ': ' + v.trim());
    }
    if (val('Decoration Services')) items.push('Decoration');
    const q = new URLSearchParams(location.search);
    fetch('/api/intake', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({
        name: val('Name'), email: val('Email'), eventDate: val('Event Date'), location: val('Event Location'),
        service: items.join(', '), scope: lines.join('\n'), page: location.href,
        utm_source: q.get('utm_source') || '', fbclid: q.get('fbclid') || '', gclid: q.get('gclid') || '',
        _gotcha: val('_gotcha')
      })
    }).catch(() => {});
  } catch (_) {}
}

// Form submit (AJAX to Formspree so the user stays on the page)
const form = document.getElementById('inquiryForm');
const msg = document.getElementById('formMsg');
const submitBtn = document.getElementById('submitBtn');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.className = 'form-msg';
  msg.textContent = '';

  // Validate required fields
  let valid = true;
  form.querySelectorAll('[required]').forEach(el => {
    const bad = !el.value
      || (el.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.value))
      || (el.type === 'tel' && el.value.replace(/\D/g, '').length < 10);
    el.classList.toggle('invalid', bad);
    if (bad) valid = false;
  });
  const items = form.querySelector('.items');
  const anyRental = [...form.querySelectorAll('[data-item]')].some(cb => cb.checked);
  const anyDecor = !!(decorCheck && decorCheck.checked);
  const anyItem = anyRental || anyDecor;
  items.classList.toggle('invalid', !anyItem);
  if (!anyItem) valid = false;

  if (!valid) {
    msg.className = 'form-msg err';
    msg.textContent = 'Please fill in the required fields and pick at least one item or decoration.';
    form.querySelector('.invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Sending…';

  try {
    const data = new FormData(form);
    // Drop empty qty fields so the email stays clean
    [...data.keys()].forEach(k => { if (k.includes('(qty)') && !data.get(k)) data.delete(k); });
    const res = await fetch(form.action, {
      method: 'POST',
      headers: { 'Accept': 'application/json' },
      body: data
    });
    if (!res.ok) throw new Error('Request failed');
    sendToTracker(data);
    form.reset();
    form.querySelectorAll('.qty').forEach(q => { q.disabled = true; });
    msg.className = 'form-msg ok';
    msg.innerHTML = 'Request sent! We&rsquo;ll get back to you shortly with availability and pricing. Want a faster reply? <a href="sms:+19124776959">Text us at (912) 477-6959</a>.';
  } catch (err) {
    msg.className = 'form-msg err';
    msg.textContent = 'Something went wrong. Please text us at (912) 477-6959.';
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Send Request';
  }
});

// Party planner
(function () {
  const range = document.getElementById('guestRange');
  if (!range) return;
  const out = document.getElementById('guestOut');
  const list = document.getElementById('plannerList');
  const note = document.getElementById('plannerNote');
  const tent = document.getElementById('plannerTent');
  const styleRadios = document.querySelectorAll('input[name="tableStyle"]');
  let plan = {};

  function calc() {
    const guests = +range.value;
    const round = document.querySelector('input[name="tableStyle"]:checked').value === 'round';
    const tables = Math.ceil(guests / (round ? 8 : 6));
    plan = { guests, chairs: guests, tables, round, tent: tent.checked };
    out.textContent = guests;
    range.setAttribute('aria-valuetext', guests + ' guests');
    const rows = [
      ['White resin chairs', guests],
      [round ? '60" round tables' : '6-ft banquet tables', tables]
    ];
    if (tent.checked) rows.push(['32 × 20 ft tent', 1]);
    list.innerHTML = rows.map(r => '<li><span>' + r[0] + '</span><strong>' + r[1] + '</strong></li>').join('');
    let text = 'Estimate based on ' + (round ? '8 guests per round table' : '6 guests per 6-ft table') + '. We confirm exact quantities, availability, and pricing when we quote.';
    if (tent.checked && guests > 60) text = 'Our tent seats about 60 guests. For a bigger group, text us and we\'ll work out options. ' + text;
    else if (guests >= 85) text = 'For an event this size, text us early so we can confirm availability. ' + text;
    note.textContent = text;
  }

  function prefillForm() {
    document.querySelectorAll('[data-item]').forEach(cb => {
      cb.checked = false;
      const q = cb.closest('.item-row').querySelector('.qty');
      q.disabled = true; q.value = '';
    });
    const set = (name, n) => {
      const q = document.querySelector('input[name="' + name + '"]');
      const cb = q.closest('.item-row').querySelector('[data-item]');
      cb.checked = true; q.disabled = false; q.value = n;
    };
    set('White Resin Chairs (qty)', plan.chairs);
    set(plan.round ? '60in Round Tables (qty)' : '6-ft Banquet Tables (qty)', plan.tables);
    if (plan.tent) set('32x20 Tent (qty)', 1);
    document.getElementById('guests').value = plan.guests;
    document.querySelector('.items').classList.remove('invalid');
    openModal();
  }

  range.addEventListener('input', calc);
  tent.addEventListener('change', calc);
  styleRadios.forEach(r => r.addEventListener('change', calc));
  document.getElementById('plannerRequest').addEventListener('click', prefillForm);
  calc();
})();
