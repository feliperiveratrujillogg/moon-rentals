'use strict';
// Public lead intake: the website quote form posts here on submit so new leads
// land in the tracker instantly. No auth (it only CREATES a New lead), protected
// by a honeypot, required fields, a rate limit, and dedup on email + event date.
// (The Moon Rentals form has no phone field, so email is the contact key.)
var L = require('./_lib.js');

function clean(v, max) { return (v == null ? '' : String(v)).slice(0, max || 400); }
function slug(s) { return clean(s).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'lead'; }
function cap(s) { s = clean(s, 60); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

module.exports = async function (req, res) {
  if (req.method !== 'POST') return L.json(res, 405, { error: 'method_not_allowed' });
  if (!L.configured()) return L.json(res, 503, { error: 'not_configured' });
  var b = await L.readJson(req);
  // honeypot: real users never fill _gotcha; silently accept and drop
  if (b && clean(b._gotcha)) return L.json(res, 200, { ok: true });

  var name = clean(b.name, 200), phone = clean(b.phone, 40), email = clean(b.email, 200).trim();
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return L.json(res, 400, { error: 'missing_fields' });

  try {
    if (await L.limited(req, 'intake', 20, 3600)) return L.json(res, 429, { error: 'slow_down' });
    var eventDate = clean(b.eventDate, 10), scope = clean(b.scope, 4000);
    var leads = await L.getLeads();
    for (var i = 0; i < leads.length; i++) {
      // same person, same event, same request = a double submit
      if (String(leads[i].email || '').toLowerCase() === email.toLowerCase() &&
          leads[i].timeline === eventDate && leads[i].service === clean(b.service, 200) && leads[i].scope === scope) return L.json(res, 200, { ok: true, dedup: true });
    }
    var page = clean(b.page, 600).toLowerCase(), us = clean(b.utm_source, 60).toLowerCase();
    var src = 'Website';
    if (b.fbclid || /facebook|instagram|fbclid/.test(page) || /facebook|instagram|meta|^fb$|^ig$/.test(us)) src = 'Facebook ad';
    else if (b.gclid || /gclid|gad_source/.test(page) || /google/.test(us)) src = 'Google Ads';
    else if (us) src = cap(us);

    var lead = {
      name: name, status: 'New', phone: phone, service: clean(b.service, 200),
      budgetLabel: '', budgetValue: 0, city: clean(b.location, 200), timeline: eventDate,
      source: src, email: email, address: '', scope: scope,
      nextStep: '', notes: [], dateIn: new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), createdAt: Date.now()
    };
    var id = slug(name) + '-' + Math.random().toString(36).slice(2, 6);
    await L.putLead(id, lead);
    return L.json(res, 200, { ok: true });
  } catch (e) {
    return L.json(res, 500, { error: 'intake_failed' });
  }
};
