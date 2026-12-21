/* CLQ office risk check: one question per screen, quote-style.
   Questions, scoring and report copy all live in this file.
   Sends one JSON payload to window.CLQ.leadEndpoint (see _src/README.md). */
(function () {
  'use strict';
  var CLQ = window.CLQ || {};
  var stage = document.getElementById('flowStage');
  if (!stage) return;
  var bar = document.getElementById('flowBar');
  var stepsEl = document.getElementById('flowSteps');
  var sideList = document.getElementById('sideList');
  var track = window.CLQtrack || function () {};
  var ICON = {};
  var tpl = document.getElementById('flowIcons');
  if (tpl) tpl.content.querySelectorAll('[data-i]').forEach(function (el) { ICON[el.getAttribute('data-i')] = el.innerHTML; });
  var ic = function (n) { return ICON[n] || ''; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ---------- who they are ---------- */
  var SECTORS = {
    medical: { label: 'Dental or medical', short: 'Dental / medical', icon: 'dental', who: 'patients', records: 'patient records', software: 'practice software',
      rule: 'HIPAA and Texas HB 300 already expect one.', binder: 'A HIPAA binder nobody has opened in years', pain: 'e.g. The schedule freezes every morning and the Wi-Fi drops in Op 3.' },
    cpa: { label: 'CPA, tax or bookkeeping', short: 'CPA / tax', icon: 'calculator', who: 'clients', records: 'client tax files', software: 'tax software',
      rule: 'The FTC Safeguards Rule already requires one for tax preparers.', binder: 'An IRS security plan template, half filled in', pain: 'e.g. Every tax season the file server crawls and someone gets locked out.' },
    finance: { label: 'Insurance, mortgage or title', short: 'Insurance / mortgage / title', icon: 'building', who: 'clients', records: 'client financial files', software: 'agency system',
      rule: 'GLBA already expects one.', binder: 'A compliance binder from years ago', pain: 'e.g. We got a fake wire request last month and nearly paid it.' },
    dealer: { label: 'Auto dealer with in-house financing', short: 'Auto dealer', icon: 'car', who: 'customers', records: 'credit applications', software: 'DMS',
      rule: 'The FTC Safeguards Rule already requires one for dealers who arrange financing.', binder: 'A Safeguards checklist from a vendor', pain: 'e.g. The F&I office shares a network with the showroom TVs.' },
    other: { label: 'Something else', short: 'Other office', icon: 'building', who: 'customers', records: 'customer records', software: 'main software',
      rule: '', binder: 'An old policy document somewhere', pain: 'e.g. The internet drops every afternoon and nobody knows why.' }
  };
  var STAFF = { '1-4': { label: '1 to 4', mid: 3 }, '5-15': { label: '5 to 15', mid: 10 }, '16-30': { label: '16 to 30', mid: 23 }, '31-50': { label: '31 to 50', mid: 40 }, '50+': { label: 'More than 50', mid: 60 } };
  var SECTIONS = ['Your office', 'History', 'What-ifs', 'Obligations', 'Priorities'];

  var params = new URLSearchParams(location.search);
  var S;
  try { S = JSON.parse(sessionStorage.getItem('clq_check') || 'null'); } catch (e) { S = null; }
  if (!S || params.get('type') || params.get('zip') || params.get('quick') || params.get('restart')) {
    S = { a: {}, at: 0, quick: params.get('quick') === '1', preset: {}, started: Date.now() };
    if (SECTORS[params.get('type')]) { S.a.type = params.get('type'); S.preset.type = true; }
    if (/^\d{5}$/.test(params.get('zip') || '')) { S.a.zip = params.get('zip'); S.preset.zip = true; }
    history.replaceState(null, '', location.pathname);
  }
  var save = function () { try { sessionStorage.setItem('clq_check', JSON.stringify(S)); } catch (e) {} };

  var sec = function () { return SECTORS[S.a.type] || SECTORS.other; };
  var first = function () { return (S.a.name || '').trim().split(/\s+/)[0] || ''; };
  var biz = function () { return (S.a.company || '').trim() || 'your office'; };
  var dfw = function (z) { return /^(75[0-4]|76[0-2])/.test(z || ''); };

  /* ---------- the questions ----------
     r: risk 0 (good) to 3 (bad). f: finding shown in the report. */
  var Q = [
    { id: 'intro', s: 0, kind: 'intro', skip: function () { return S.preset.type || S.quick; } },
    { id: 'type', s: 0, kind: 'tiles', skip: function () { return S.preset.type; },
      title: function () { return 'What kind of office do you run?'; },
      help: 'We tailor every question after this to your kind of office.',
      opts: function () { return Object.keys(SECTORS).map(function (k) { return { v: k, t: SECTORS[k].label, icon: SECTORS[k].icon }; }); } },
    { id: 'name', s: 0, kind: 'name',
      title: function () { return S.quick ? 'Let\u2019s get you on the calendar. What\u2019s your first name?' : 'First things first. What\u2019s your name?'; },
      help: 'So we know who we\u2019re talking to. No email or phone until the end.' },
    { id: 'zip', s: 0, kind: 'zip', skip: function () { return S.preset.zip || S.quick; },
      title: function () { return 'Nice to meet you, <em>' + esc(first()) + '</em>. Where\u2019s the office?'; },
      help: 'Your office ZIP code.' },
    { id: 'staff', s: 0, kind: 'single',
      title: function () { return 'How many people work there, including you?'; },
      help: 'Texas law scales what\u2019s expected of you by headcount. So do we.',
      opts: function () { return Object.keys(STAFF).map(function (k) { return { v: k, t: STAFF[k].label }; }); } },

    { id: 'incidents', s: 1, kind: 'multi', cat: 'history',
      title: function () { return 'In the last two years, has any of this happened at your office?'; },
      help: 'Pick everything that applies. Most offices have had at least one and filed it under bad luck.',
      why: 'What already happened is the best predictor of what happens next. It also tells us where to look first.',
      opts: function () { return [
        { v: 'ransom', t: 'A screen demanding money to unlock our files', f: { sev: 'red', t: 'You\u2019ve been hit before', d: 'Whoever got in once knows the way back. The gap they used may still be open.', fix: 'Find how they got in, close it, and watch for a return.' } },
        { v: 'email', t: 'Someone\u2019s email was hacked or started sending spam', f: { sev: 'red', t: 'A mailbox has already been taken over', d: 'Whoever had it may have read years of email. The way in may still be open.', fix: 'Phone-code sign-in on every account, and a check for forwarding rules left behind.' } },
        { v: 'wire', t: 'We paid, or almost paid, a fake invoice or wire request', f: { sev: 'red', t: 'Payment fraud already reached you', d: 'Fake invoices and changed wire instructions are aimed at offices like yours. The next one may get through.', fix: 'Email filtering plus a written call-back rule for any payment change.' } },
        { v: 'lost', t: 'A laptop or phone with work on it was lost or stolen', f: { sev: 'amber', t: 'A device walked out the door', d: 'If it wasn\u2019t encrypted, what was on it may count as a breach.', fix: 'Encryption and remote wipe on every work device.' } },
        { v: 'down', t: 'We were down for half a day or more', f: { sev: 'amber', t: 'Outages are already costing you', d: 'Half a day down is a half day of payroll with nothing to show for it.', fix: 'Monitoring that catches failures before your staff do.' } },
        { v: 'wrong', t: 'Records went to the wrong person', f: { sev: 'amber', t: 'Records went to the wrong person', d: 'Depending on what was sent, that can trigger notice obligations.', fix: 'Email safeguards and a written process for handling mistakes.' } },
        { v: 'none', t: 'None that we know of', none: true }
      ]; } },
    { id: 'outage', s: 1, kind: 'single', cat: 'recovery',
      title: function () { return 'When the internet or your main system goes down, what happens to your day?'; },
      opts: function () { return [
        { v: 'stop', t: 'Everything stops. We send ' + sec().who + ' away.', r: 3, f: { sev: 'red', t: 'One outage stops the whole office', d: 'When the system goes down, ' + sec().who + ' get turned away and payroll keeps running.', fix: 'Backup internet and monitored systems, so one dead line or drive doesn\u2019t close you.' } },
        { v: 'paper', t: 'We limp along on paper and catch up later', r: 2, f: { sev: 'amber', t: 'Outages turn into paper days', d: 'Every outage means double entry later, and mistakes in ' + sec().records + '.', fix: 'Backup internet and a tested recovery plan.' } },
        { v: 'fine', t: 'Most work keeps going', r: 0 },
        { v: 'never', t: 'It\u2019s never really happened', r: 1 }
      ]; } },
    { id: 'fixspeed', s: 1, kind: 'single', cat: 'support',
      title: function () { return 'The last time something broke, how long until it was actually fixed?'; },
      opts: function () { return [
        { v: 'same', t: 'Same day', r: 0 },
        { v: 'days', t: 'A couple of days', r: 1 },
        { v: 'week', t: 'A week or more', r: 2, f: { sev: 'amber', t: 'Problems sit for days', d: 'Small problems that wait a week become the way people work.', fix: 'A local tech on a retainer, with someone watching every day.' } },
        { v: 'still', t: 'Honestly, it still isn\u2019t fixed', r: 3, f: { sev: 'red', t: 'Things stay broken', d: 'If a known problem is still open, nobody owns your IT.', fix: 'One accountable partner and a written list of what\u2019s open.' } }
      ]; } },
    { id: 'who', s: 1, kind: 'single', cat: 'support',
      title: function () { return 'Who takes care of your IT today?'; },
      opts: function () { return [
        { v: 'nobody', t: 'Nobody. We figure it out ourselves', r: 3, f: { sev: 'red', t: 'Nobody owns your IT', d: 'When nobody owns it, nobody notices the backup that stopped or the account that should have been closed.', fix: 'One accountable partner, watching every day.' } },
        { v: 'staff', t: 'Someone on staff, on top of their real job', r: 2, f: { sev: 'amber', t: 'IT is somebody\u2019s side job', d: 'They do their best between their real work. Security updates and backup checks are the first things to slip.', fix: 'Take it off their plate. They keep their day job.' } },
        { v: 'friend', t: 'A friend or relative who\u2019s good with computers', r: 3, f: { sev: 'red', t: 'Your IT depends on a favor', d: 'Favors don\u2019t come with monitoring, documentation or a guaranteed callback.', fix: 'A real agreement, with someone accountable.' } },
        { v: 'outside', t: 'An outside IT person or company we call', r: 1 },
        { v: 'inhouse', t: 'Our own full-time IT person', r: 0 }
      ]; } },
    { id: 'callback', s: 1, kind: 'single', cat: 'support', skip: function () { return S.a.who === 'nobody' || S.a.who === 'inhouse' || !S.a.who; },
      title: function () { return 'If you called ' + ({ staff: 'them', friend: 'them', outside: 'your IT company' }[S.a.who] || 'them') + ' right now, when would you hear back?'; },
      opts: function () { return [
        { v: 'hour', t: 'Within the hour', r: 0 },
        { v: 'today', t: 'Later today', r: 1 },
        { v: 'days', t: 'In a few days', r: 2, f: { sev: 'amber', t: 'Help takes days to arrive', d: 'A few days of waiting is a few days of working around the problem.', fix: 'A written response time, and a guarantee behind it.' } },
        { v: 'stopped', t: 'Honestly, we\u2019ve stopped calling', r: 3, f: { sev: 'red', t: 'You\u2019ve stopped asking for help', d: 'When an office stops calling, problems pile up quietly until one of them is a big one.', fix: 'Someone who calls you first.' } }
      ]; } },

    { id: 'server', s: 2, kind: 'single', cat: 'recovery',
      title: function () { return 'Picture this: your main computer or server dies tonight. Does the office open on time tomorrow?'; },
      why: 'Most offices find out how good their backups are on the worst possible day. We\u2019d rather you find out now.',
      opts: function () { return [
        { v: 'tested', t: 'Yes. We\u2019ve tested exactly that', r: 0 },
        { v: 'probably', t: 'Probably, but we\u2019ve never tested it', r: 2, f: { sev: 'amber', t: 'Tomorrow morning is a guess', d: 'Until a recovery has been tested, it\u2019s a hope, not a plan.', fix: 'We test it with you and write down the steps.' } },
        { v: 'unsure', t: 'I honestly don\u2019t know', r: 2, f: { sev: 'red', t: 'Nobody knows how you\u2019d recover', d: 'If the answer is \u201cI don\u2019t know,\u201d the real answer is usually days.', fix: 'A written, tested recovery plan for your key systems.' } },
        { v: 'no', t: 'No. We\u2019d be down for days', r: 3, f: { sev: 'red', t: 'A failure tonight closes you for days', d: 'You already know it. So does anyone who targets offices like yours.', fix: 'Backups you can restore in hours, tested on a schedule.' } }
      ]; } },
    { id: 'restore', s: 2, kind: 'single', cat: 'recovery',
      title: function () { return 'When did anyone last restore a file from backup, just to prove it works?'; },
      help: 'Not \u201cwe have backups.\u201d Actually got something back.',
      opts: function () { return [
        { v: 'recent', t: 'In the last 3 months', r: 0 },
        { v: 'year', t: 'Sometime this year', r: 1 },
        { v: 'never', t: 'Never', r: 3, f: { sev: 'red', t: 'No proof your backups work', d: 'Backups fail silently. Many offices learn theirs stopped months ago on the day they need them.', fix: 'Monitored backups with a restore test every month.' } },
        { v: 'nobackup', t: 'I\u2019m not sure we have backups', r: 3, f: { sev: 'red', t: 'You may not have backups at all', d: 'One failed drive or one ransom screen and your ' + sec().records + ' could be gone.', fix: 'Off-site, encrypted backups, set up this month and tested.' } }
      ]; } },
    { id: 'offboard', s: 2, kind: 'single', cat: 'access',
      title: function () { return 'An employee quits on bad terms today. How fast can you cut off everything they can get into?'; },
      help: 'Email, ' + '<span data-sw></span>' + ', Wi-Fi, the shared drive, the door code.',
      opts: function () { return [
        { v: 'hour', t: 'Within the hour. We have a checklist', r: 0 },
        { v: 'day', t: 'A day or two', r: 1 },
        { v: 'figure', t: 'We\u2019d have to figure out what they had', r: 2, f: { sev: 'amber', t: 'No list of who can get into what', d: 'You can\u2019t close doors you don\u2019t know are open.', fix: 'One inventory of accounts and a written offboarding checklist.' } },
        { v: 'still', t: 'Honestly, they\u2019d still have some access', r: 3, f: { sev: 'red', t: 'Former staff may still have the keys', d: 'Old accounts are one of the most common ways into a small office.', fix: 'Shut off every stale account now, then a checklist for every exit.' } }
      ]; } },
    { id: 'shared', s: 2, kind: 'single', cat: 'access',
      title: function () { return 'Do people share logins? One front-desk password, one account for the ' + sec().software + '?'; },
      opts: function () { return [
        { v: 'no', t: 'No. Everyone has their own', r: 0 },
        { v: 'few', t: 'A few shared accounts', r: 2, f: { sev: 'amber', t: 'Shared logins hide who did what', d: 'If something goes wrong, you can\u2019t tell who did it, or lock out one person without locking out everyone.', fix: 'Individual logins, with a password manager so it stays easy.' } },
        { v: 'yes', t: 'Yes, that\u2019s how we work', r: 3, f: { sev: 'red', t: 'Everyone shares the same keys', d: 'One leaked password opens it for everyone, and there\u2019s no record of who did what.', fix: 'Individual logins, with a password manager so it stays easy.' } }
      ]; } },
    { id: 'mfa', s: 2, kind: 'single', cat: 'access',
      title: function () { return 'When someone signs into work email on a new device, do they need a code from their phone?'; },
      help: 'That\u2019s called multi-factor sign-in.',
      why: 'It stops most stolen-password break-ins cold, and cyber insurers ask about it on almost every application.',
      opts: function () { return [
        { v: 'all', t: 'Yes, everyone', r: 0 },
        { v: 'some', t: 'Some people', r: 2, f: { sev: 'amber', t: 'Some email still opens with a password alone', d: 'Attackers only need the one account without it.', fix: 'Phone-code sign-in on every account. Usually a same-week fix.' } },
        { v: 'no', t: 'No', r: 3, f: { sev: 'red', t: 'One stolen password opens your email', d: 'Without a phone code, a password from one phishing email is all it takes. Email is where ' + sec().records + ' and payment requests live.', fix: 'Phone-code sign-in on every account. Usually a same-week fix.' } },
        { v: 'unsure', t: 'Not sure', r: 2, f: { sev: 'red', t: 'Email sign-in is unverified', d: 'If you\u2019re not sure, it\u2019s usually off for at least some accounts.', fix: 'We check every account on site and switch it on.' } }
      ]; } },
    { id: 'wifi', s: 2, kind: 'single', cat: 'network',
      title: function () { return 'Are guests or ' + sec().who + ' on the same Wi-Fi as your work computers?'; },
      opts: function () { return [
        { v: 'separate', t: 'No, they\u2019re on a separate network', r: 0 },
        { v: 'unsure', t: 'There\u2019s a guest network, but I\u2019m not sure it\u2019s separate', r: 1 },
        { v: 'same', t: 'Yes, it\u2019s all one network', r: 3, f: { sev: 'red', t: 'Guests share your work network', d: 'A phone in your lobby can reach the computers that hold ' + sec().records + '.', fix: 'A separate guest network, walled off at the firewall.' } },
        { v: 'dunno', t: 'I don\u2019t know', r: 2, f: { sev: 'amber', t: 'Nobody has checked who\u2019s on your network', d: 'If you don\u2019t know, assume guests can see more than they should.', fix: 'We map it on site and separate staff, devices and guests.' } }
      ]; } },

    { id: 'program', s: 3, kind: 'single', cat: 'program',
      title: function () { return 'If your insurer, an auditor or the Texas attorney general asked for your written security program tomorrow, what would you hand them?'; },
      why: 'Under Texas SB 2610, a qualifying written program in place at the time of a breach keeps punitive damages off the table for businesses under 250 employees. It limits punitive damages only. Not legal advice.',
      opts: function () {
        var lawLine = (sec().rule ? sec().rule + ' ' : '') + 'Under Texas SB 2610, a qualifying written program is what keeps punitive damages off the table after a breach.';
        return [
          { v: 'current', t: 'A current, written program', r: 0 },
          { v: 'old', t: 'Something written, but out of date', r: 2, f: { sev: 'amber', t: 'Your written program is out of date', d: 'A program has to match what\u2019s actually set up today to count. ' + lawLine, fix: 'Update it to your size tier and keep it current every year.' } },
          { v: 'binder', t: sec().binder, r: 2, f: { sev: 'amber', t: 'The binder isn\u2019t a program', d: 'A template on a shelf isn\u2019t the same as safeguards that are written, in place and current. ' + lawLine, fix: 'We turn it into a real program for your size tier.' } },
          { v: 'nothing', t: 'Nothing. We don\u2019t have one', r: 3, f: { sev: 'red', t: 'No written security program', d: lawLine, fix: 'We write it to your size tier and keep it current.' } }
        ]; } },
    { id: 'insurance', s: 3, kind: 'single', cat: 'program',
      title: function () { return 'Do you carry cyber insurance?'; },
      why: 'Carriers ask about things like phone codes on email and tested backups. If what you checked on the application isn\u2019t in place when something happens, the claim can be denied.',
      opts: function () { return [
        { v: 'proven', t: 'Yes, and we do everything the application says', r: 0 },
        { v: 'unsure', t: 'Yes, but I\u2019m not sure we do everything we checked', r: 2, f: { sev: 'amber', t: 'Your cyber policy may not pay', d: 'If the controls on the application aren\u2019t really in place, a claim can be denied.', fix: 'We match your setup to the application, line by line.' } },
        { v: 'no', t: 'No', r: 2, f: { sev: 'amber', t: 'No cyber insurance', d: 'Without it, the full cost of a breach response lands on you.', fix: 'Get the controls in place first. Coverage is easier and often cheaper after.' } },
        { v: 'dunno', t: 'Not sure', r: 2 }
      ]; } },

    { id: 'worries', s: 4, kind: 'multi', max: 2,
      title: function () { return 'What worries you most right now?'; },
      help: 'Pick up to two.',
      opts: function () { return [
        { v: 'hack', t: 'Getting hacked or held for ransom' },
        { v: 'downtime', t: 'Downtime that stops the schedule' },
        { v: 'legal', t: 'A lawsuit or fine after a breach' },
        { v: 'waste', t: 'Paying for IT that never fixes anything' },
        { v: 'wifi', t: 'Slow or spotty Wi-Fi' },
        { v: 'unknown', t: 'Not knowing what we even have' }
      ]; } },
    { id: 'pain', s: 4, kind: 'text', optional: true,
      title: function () { return 'In your own words, ' + esc(first()) + ': what\u2019s the most frustrating tech problem at the office right now?'; },
      help: 'Optional, but it\u2019s the most useful answer here. Jaheem reads every one.' },
    { id: 'timing', s: 4, kind: 'single',
      title: function () { return 'When do you want this handled?'; },
      opts: function () { return [
        { v: 'now', t: 'Now. Something\u2019s wrong' },
        { v: '30', t: 'In the next 30 days' },
        { v: 'quarter', t: 'This quarter' },
        { v: 'looking', t: 'Just looking for now' }
      ]; } },
    { id: 'contact', s: 4, kind: 'contact' },
    { id: 'results', s: 5, kind: 'results' }
  ];
  if (S.quick) Q = Q.filter(function (q) { return ['type', 'name', 'staff', 'contact', 'results'].indexOf(q.id) > -1; });

  var visible = function () { return Q.filter(function (q) { return !(q.skip && q.skip()); }); };
  var opt = function (q, v) { return (q.opts ? q.opts() : []).filter(function (o) { return o.v === v; })[0]; };

  /* ---------- chrome: progress, section chips, side summary ---------- */
  function chrome(q) {
    var vis = visible(), idx = vis.indexOf(q), counted = vis.filter(function (x) { return x.kind !== 'intro' && x.kind !== 'results'; });
    var done = counted.indexOf(q);
    var pct = q.kind === 'results' ? 100 : q.kind === 'intro' ? 2 : Math.max(4, Math.round(100 * done / counted.length));
    if (bar) bar.style.width = pct + '%';
    if (stepsEl) {
      var names = S.quick ? ['About you', 'Contact'] : SECTIONS;
      var cur = S.quick ? (q.kind === 'contact' ? 1 : 0) : Math.min(q.s, 4);
      stepsEl.innerHTML = names.map(function (n, i) {
        var cls = q.kind === 'results' || i < cur ? 'is-done' : i === cur ? 'is-on' : '';
        return '<span class="' + cls + '">' + n + '</span>';
      }).join('');
    }
    if (sideList) {
      var rows = [
        ['Office', S.a.type ? sec().short : ''],
        ['Location', S.a.zip ? S.a.zip + (dfw(S.a.zip) ? ' \u00b7 DFW' : '') : ''],
        ['Team', S.a.staff ? STAFF[S.a.staff].label + ' people' : ''],
        ['Name', first()]
      ];
      if (S.a.company) rows.push(['Business', S.a.company]);
      var prev = sideList.getAttribute('data-prev') || '';
      var now = JSON.stringify(rows);
      var old = prev ? JSON.parse(prev) : [];
      sideList.innerHTML = rows.map(function (r, i) {
        var isNew = r[1] && (!old[i] || old[i][1] !== r[1]);
        return '<li' + (isNew ? ' class="is-new"' : '') + '><span>' + r[0] + '</span><b' + (r[1] ? '' : ' class="empty"') + '>' + (r[1] ? esc(r[1]) : '\u2014') + '</b></li>';
      }).join('');
      sideList.setAttribute('data-prev', now);
    }
    return { idx: idx, done: done, total: counted.length };
  }

  /* ---------- navigation ---------- */
  var dir = 'fwd';
  function go(id, push) {
    var q = Q.filter(function (x) { return x.id === id; })[0] || visible()[0];
    S.at = q.id; save();
    if (push) history.pushState({ q: q.id }, '', location.pathname);
    render(q);
  }
  function next(from) {
    var vis = visible(), i = vis.indexOf(from);
    dir = 'fwd';
    var n = vis[i + 1];
    if (n) { track('check_step', { step: n.id }); go(n.id, true); }
  }
  function back(from) {
    dir = 'back';
    if (history.state && history.state.q) history.back();
    else { var vis = visible(), i = vis.indexOf(from); if (i > 0) go(vis[i - 1].id, false); }
  }
  window.addEventListener('popstate', function (e) {
    dir = 'back';
    var id = e.state && e.state.q;
    var q = id ? Q.filter(function (x) { return x.id === id; })[0] : visible()[0];
    if (S.done && q.kind !== 'results') { q = Q.filter(function (x) { return x.id === 'results'; })[0]; }
    S.at = q.id; save(); render(q);
  });

  /* ---------- screens ---------- */
  function shell(q, inner, opts) {
    var c = chrome(q);
    var count = q.kind === 'intro' || q.kind === 'results' ? '' :
      '<p class="q-count">' + (q.kind === 'contact' ? 'Last step' : S.quick ? 'Step ' + (c.done + 1) + ' of ' + c.total : SECTIONS[q.s] + ' \u00b7 ' + Math.round(100 * c.done / c.total) + '% done') + '</p>';
    stage.innerHTML = '<div class="q' + (dir === 'back' ? ' back' : '') + '">' + count + inner + '</div>';
    var h = stage.querySelector('h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (opts && opts.focus) { var f = stage.querySelector(opts.focus); if (f && window.innerWidth > 640) f.focus({ preventScroll: true }); }
  }
  var backBtn = function () { return '<button type="button" class="q-back" data-back>' + ic('chevron-left') + ' Back</button>'; };
  var whyBox = function (q) { return q.why ? '<details class="why"><summary>' + ic('help') + ' Why we ask</summary><p>' + q.why + '</p></details>' : ''; };
  var helpTxt = function (q) { return q.help ? '<p class="q-help">' + (typeof q.help === 'function' ? q.help() : q.help).replace('<span data-sw></span>', sec().software) + '</p>' : ''; };

  function render(q) {
    if (q.kind === 'intro') return renderIntro(q);
    if (q.kind === 'tiles' || q.kind === 'single') return renderSingle(q);
    if (q.kind === 'multi') return renderMulti(q);
    if (q.kind === 'name') return renderInput(q, 'name');
    if (q.kind === 'zip') return renderInput(q, 'zip');
    if (q.kind === 'text') return renderText(q);
    if (q.kind === 'contact') return renderContact(q);
    if (q.kind === 'results') return renderResults(q);
  }

  function renderIntro(q) {
    shell(q,
      '<h1 class="q-title">How exposed is your office? Let\u2019s find out.</h1>' +
      '<p class="q-help">A few plain questions about how your office really runs. The kind of things an insurer would ask, minus the jargon.</p>' +
      '<ul class="intro-list">' +
        '<li>' + ic('clock') + ' About 3 minutes</li>' +
        '<li>' + ic('gauge') + ' Your risk score and top fixes at the end</li>' +
        '<li>' + ic('lock') + ' No email or phone until you\u2019re done</li>' +
      '</ul>' +
      '<div class="q-actions" style="margin-top:0"><button type="button" class="btn btn-primary btn-lg" data-go style="margin-left:0">Let\u2019s start ' + ic('arrow-right') + '</button></div>' +
      '<p class="q-fine">Rather skip the questions? <a href="?quick=1">Just book the free diagnostic</a> or call <a href="tel:' + esc(CLQ.phoneTel || '') + '">' + esc(CLQ.phoneDisplay || '') + '</a>.</p>');
    stage.querySelector('[data-go]').addEventListener('click', function () { track('check_begin', {}); next(q); });
  }

  function renderSingle(q) {
    var greet = '';
    if (q.id === 'staff' && S.a.zip && !S.quick) {
      greet = dfw(S.a.zip)
        ? '<div class="q-greet">' + ic('map-pin') + ' Good news: ' + esc(S.a.zip) + ' is in our DFW service area.</div>'
        : '<div class="q-greet out">' + ic('map-pin') + ' ' + esc(S.a.zip) + ' is outside DFW. Keep going: the check works anywhere.</div>';
    }
    var tiles = q.kind === 'tiles';
    var html = greet + '<h1 class="q-title">' + q.title() + '</h1>' + helpTxt(q) +
      '<div class="opts' + (tiles ? ' tiles' : '') + '" role="group" aria-label="Answers">' +
      q.opts().map(function (o, i) {
        var on = S.a[q.id] === o.v;
        return '<button type="button" class="opt" style="--n:' + i + '" data-v="' + o.v + '" aria-pressed="' + on + '">' +
          (o.icon ? '<span class="oi">' + ic(o.icon) + '</span>' : '') + '<span>' + esc(o.t) + '</span></button>';
      }).join('') + '</div>' + whyBox(q) +
      '<div class="q-actions">' + backBtn() + '</div>';
    shell(q, html);
    stage.querySelectorAll('.opt').forEach(function (b) {
      b.addEventListener('click', function () {
        stage.querySelectorAll('.opt').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        S.a[q.id] = b.getAttribute('data-v'); save();
        setTimeout(function () { next(q); }, 260);
      });
    });
    wireBack(q);
  }

  function renderMulti(q) {
    var sel = (S.a[q.id] || []).slice();
    var html = '<h1 class="q-title">' + q.title() + '</h1>' + helpTxt(q) +
      '<div class="opts multi" role="group" aria-label="Answers">' +
      q.opts().map(function (o, i) {
        return '<button type="button" class="opt" style="--n:' + i + '" data-v="' + o.v + '"' + (o.none ? ' data-none' : '') + ' aria-pressed="' + (sel.indexOf(o.v) > -1) + '"><span>' + esc(o.t) + '</span></button>';
      }).join('') + '</div>' + whyBox(q) +
      '<div class="q-actions">' + backBtn() + '<button type="button" class="btn btn-primary" data-next' + (sel.length ? '' : ' disabled') + '>Continue ' + ic('arrow-right') + '</button></div>';
    shell(q, html);
    var nextBtn = stage.querySelector('[data-next]');
    var sync = function () {
      stage.querySelectorAll('.opt').forEach(function (x) { x.setAttribute('aria-pressed', sel.indexOf(x.getAttribute('data-v')) > -1); });
      nextBtn.disabled = !sel.length;
      S.a[q.id] = sel; save();
    };
    stage.querySelectorAll('.opt').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-v'), k = sel.indexOf(v);
        if (b.hasAttribute('data-none')) sel = k > -1 ? [] : [v];
        else {
          sel = sel.filter(function (x) { return !stage.querySelector('[data-v="' + x + '"][data-none]'); });
          if (k > -1) sel.splice(sel.indexOf(v), 1);
          else { if (q.max && sel.length >= q.max) sel.shift(); sel.push(v); }
        }
        sync();
      });
    });
    nextBtn.addEventListener('click', function () { next(q); });
    wireBack(q);
  }

  function renderInput(q, which) {
    var isZip = which === 'zip';
    var val = S.a[which] || '';
    var html = '<h1 class="q-title">' + q.title() + '</h1>' + helpTxt(q) +
      '<form data-f novalidate><label class="field"><span class="sr-only">' + (isZip ? 'Office ZIP code' : 'First name') + '</span>' +
      '<input class="input input-big" name="v" value="' + esc(val) + '" ' +
      (isZip ? 'inputmode="numeric" maxlength="5" autocomplete="postal-code" placeholder="75074"' : 'autocomplete="given-name" placeholder="First name" maxlength="40"') + '></label>' +
      '<p class="field-err" data-err></p>' +
      '<div class="q-actions">' + backBtn() + '<button class="btn btn-primary" type="submit">Continue ' + ic('arrow-right') + '</button></div></form>';
    shell(q, html, { focus: 'input' });
    var f = stage.querySelector('[data-f]'), inp = f.querySelector('input'), err = f.querySelector('[data-err]');
    if (isZip) inp.addEventListener('input', function () { inp.value = inp.value.replace(/\D/g, '').slice(0, 5); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = inp.value.trim();
      var ok = isZip ? /^\d{5}$/.test(v) : v.length >= 2;
      inp.classList.toggle('is-bad', !ok);
      err.textContent = ok ? '' : isZip ? 'Enter a 5-digit ZIP code.' : 'Just your first name is fine.';
      if (!ok) { inp.focus(); return; }
      S.a[which] = v; save();
      if (which === 'name') try { sessionStorage.setItem('clq_first_name', first()); } catch (x) {}
      next(q);
    });
    wireBack(q);
  }

  function renderText(q) {
    var html = '<h1 class="q-title">' + q.title() + '</h1>' + helpTxt(q) +
      '<label class="field"><span class="sr-only">Your answer</span><textarea class="input" maxlength="600" placeholder="' + esc(sec().pain) + '">' + esc(S.a[q.id] || '') + '</textarea></label>' +
      '<div class="q-actions">' + backBtn() + '<button type="button" class="btn btn-primary" data-next>' + (S.a[q.id] ? 'Continue' : 'Skip') + ' ' + ic('arrow-right') + '</button></div>';
    shell(q, html, { focus: 'textarea' });
    var ta = stage.querySelector('textarea'), btn = stage.querySelector('[data-next]');
    ta.addEventListener('input', function () { btn.firstChild.nodeValue = ta.value.trim() ? 'Continue ' : 'Skip '; });
    btn.addEventListener('click', function () { S.a[q.id] = ta.value.trim(); save(); next(q); });
    wireBack(q);
  }

  function renderContact(q) {
    var title = S.quick ? 'Where should Jaheem reach you, ' + esc(first()) + '?' : esc(first()) + ', your results are ready.';
    var help = S.quick ? 'He\u2019ll call to ask a few quick questions and pick a time to come out.' : 'Tell us where to send a copy of your report. You\u2019ll see it on the next screen.';
    var html = '<h1 class="q-title">' + title + '</h1><p class="q-help">' + help + '</p>' +
      '<form data-f novalidate>' +
      '<label class="field"><span>Business name</span><input class="input" name="company" autocomplete="organization" value="' + esc(S.a.company || '') + '" required maxlength="80"></label>' +
      '<label class="field"><span>Work email</span><input class="input" type="email" name="email" autocomplete="email" value="' + esc(S.a.email || '') + '" required maxlength="120"></label>' +
      '<label class="field"><span>Mobile phone</span><input class="input" type="tel" name="phone" autocomplete="tel" value="' + esc(S.a.phone || '') + '" required placeholder="(214) 000-0000" maxlength="20"></label>' +
      '<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>' +
      '<p class="field-err" data-err></p>' +
      '<div class="q-actions">' + backBtn() + '<button class="btn btn-primary btn-lg" type="submit">' + (S.quick ? 'Request my free diagnostic' : 'See my results') + ' ' + ic('arrow-right') + '</button></div>' +
      '<p class="q-fine">No spam, no list. One person reads this: Jaheem. <a href="privacy.html">Privacy</a></p></form>';
    shell(q, html, { focus: 'input' });
    var f = stage.querySelector('[data-f]'), err = f.querySelector('[data-err]');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = [];
      ['company', 'email', 'phone'].forEach(function (n) {
        var el = f.elements[n], v = el.value.trim();
        var ok = n === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) : n === 'phone' ? v.replace(/\D/g, '').length >= 10 : v.length >= 2;
        el.classList.toggle('is-bad', !ok);
        if (!ok) bad.push(el);
      });
      if (bad.length) { err.textContent = 'Please check the highlighted field' + (bad.length > 1 ? 's.' : '.'); bad[0].focus(); return; }
      if (f.elements.website.value) return;   // bot
      S.a.company = f.elements.company.value.trim();
      S.a.email = f.elements.email.value.trim();
      S.a.phone = f.elements.phone.value.trim();
      S.done = true; save();
      var payload = buildPayload(S.quick ? 'diagnostic_request' : 'risk_check');
      track('generate_lead', { form: payload.source, score: payload.score, qualified: payload.qualified });
      if (S.quick) {
        var go2 = function () { try { sessionStorage.removeItem('clq_check'); } catch (x) {} location.href = 'thank-you.html'; };
        window.CLQsend(payload).then(go2, function (er) {
          if (er && er.message === 'no-endpoint') { location.href = mailto(payload); setTimeout(go2, 600); }
          else go2();
        });
        return;
      }
      window.CLQsend(payload).catch(function () {});
      dir = 'fwd';
      next(q);
    });
    wireBack(q);
  }

  function wireBack(q) {
    var b = stage.querySelector('[data-back]');
    if (!b) return;
    var vis = visible();
    if (vis.indexOf(q) === 0) { b.style.visibility = 'hidden'; return; }
    b.addEventListener('click', function () { back(q); });
  }

  /* ---------- scoring ---------- */
  var CATS = [
    ['recovery', 'Recovery', .22], ['access', 'Logins & access', .24], ['network', 'Network', .12],
    ['program', 'Paperwork', .17], ['support', 'Support', .13], ['history', 'Track record', .12]
  ];
  function scoreAll() {
    var raw = {};
    CATS.forEach(function (c) { raw[c[0]] = [0, 0]; });
    visible().forEach(function (q) {
      if (!q.cat || q.kind === 'multi') return;
      var o = opt(q, S.a[q.id]); if (!o || o.r == null) return;
      raw[q.cat][0] += o.r; raw[q.cat][1] += 3;
    });
    var inc = (S.a.incidents || []).filter(function (v) { return v !== 'none'; }).length;
    raw.history = [Math.min(3, inc), 3];
    var cats = {}, total = 0, wsum = 0;
    CATS.forEach(function (c) {
      var r = raw[c[0]];
      if (!r[1]) return;
      cats[c[0]] = Math.round(100 * (1 - r[0] / r[1]));
      total += cats[c[0]] * c[2]; wsum += c[2];
    });
    var score = wsum ? Math.round(total / wsum) : 0;
    return { score: score, cats: cats, incidents: inc };
  }
  var band = function (s) { return s < 40 ? ['Exposed', 'red'] : s < 65 ? ['At risk', 'amber'] : s < 85 ? ['Holding up', 'blue'] : ['Well protected', 'green']; };
  var color = function (s) { return s < 40 ? 'var(--red)' : s < 65 ? 'var(--amber)' : s < 85 ? 'var(--blue)' : 'var(--green)'; };
  function findings() {
    var out = [];
    visible().forEach(function (q) {
      if (!q.opts) return;
      var a = S.a[q.id];
      (Array.isArray(a) ? a : [a]).forEach(function (v) { var o = opt(q, v); if (o && o.f) out.push(o.f); });
    });
    var seen = {};
    out = out.filter(function (f) { if (seen[f.t]) return false; seen[f.t] = 1; return true; });
    out.sort(function (a, b) { return (a.sev === 'red' ? 0 : 1) - (b.sev === 'red' ? 0 : 1); });
    return out;
  }
  var tier = function () {
    var s = S.a.staff;
    if (s === '16-30') return { sb: 'You\u2019re right around the line. Under 20 employees: password policies and staff training. 20 or more: the CIS Controls starter set (Implementation Group 1).', plan: 'Command', planWhy: 'Built for busy offices of 16 to 30 people.' };
    if (s === '31-50' || s === '50+') return { sb: '20 to 99 employees: the CIS Controls starter set (Implementation Group 1), written and in place.', plan: 'Full Stack', planWhy: s === '50+' ? 'Scoped on site for offices over 50.' : 'Built for 31 to 50 people or multiple suites.' };
    return { sb: 'Under 20 employees: simplified requirements, including password policies and staff security training.', plan: 'Foundation', planWhy: 'Built for single offices of 5 to 15 people.' };
  };
  function money(n) { return '$' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function picture() {
    var a = S.a, p = [], s = sec(), N = (STAFF[a.staff] || STAFF['5-15']).mid;
    var down = ['no', 'unsure', 'probably'].indexOf(a.server) > -1 || ['never', 'nobackup'].indexOf(a.restore) > -1;
    if (down) {
      var t = 'If your main system failed tonight, <mark>' + esc(biz()) + ' probably wouldn\u2019t open on time tomorrow</mark>.';
      if (['never', 'nobackup'].indexOf(a.restore) > -1) t += ' Nobody has proven the backups can bring it back.';
      if (a.outage === 'stop' || a.outage === 'paper' || a.server === 'no') {
        t += ' Every day you\u2019re down, about ' + N + ' people are on the clock with nothing to do. That\u2019s roughly <mark>' + money(N * 8 * 30) + ' a day</mark> in wages alone, before the ' + s.who + ' you\u2019d have to turn away.';
      }
      p.push(t);
    } else if (a.server === 'tested') {
      p.push('If your main system failed tonight, you\u2019ve tested the way back. That puts you ahead of most small offices.');
    }
    var acc = [];
    if (a.mfa === 'no' || a.mfa === 'unsure') acc.push('One stolen password could be all it takes to read your email.');
    if (a.mfa === 'some') acc.push('Some of your email accounts open with a password alone.');
    if (a.offboard === 'still' || a.offboard === 'figure') acc.push('Someone who left on bad terms may still be able to log in.');
    if (a.shared === 'yes' || a.shared === 'few') acc.push('Shared logins mean that if something goes wrong, you can\u2019t tell who did it.');
    if (a.wifi === 'same') acc.push('And a phone in your lobby can reach the computers holding your ' + s.records + '.');
    if (acc.length) p.push('Here\u2019s the part that\u2019s easy to miss. ' + acc.join(' '));
    if (['nothing', 'old', 'binder'].indexOf(a.program) > -1) {
      var t2 = 'If your ' + s.records + ' ever leaked, you\u2019d have <mark>no current written security program</mark> to show. Under Texas SB 2610, that\u2019s what keeps punitive damages off the table.';
      if (a.insurance === 'unsure') t2 += ' And your cyber policy may not pay if the application doesn\u2019t match reality.';
      p.push(t2);
    }
    var inc = (a.incidents || []).filter(function (v) { return v !== 'none'; }).length;
    if (inc >= 2) p.push('You\u2019ve had ' + inc + ' of these incidents in two years. That isn\u2019t bad luck. It\u2019s a pattern, and patterns can be broken.');
    else if (inc === 1) p.push('It\u2019s already happened once. The question is whether the way in has been closed.');
    if (!p.length) p.push('Your answers point to an office that\u2019s in better shape than most. The diagnostic is how you confirm it: answers on a quiz and what\u2019s actually set up aren\u2019t always the same.');
    return p;
  }

  function buildPayload(source) {
    var sc = scoreAll(), b = band(sc.score), t = tier(), ans = {};
    visible().forEach(function (q) {
      var v = S.a[q.id]; if (v == null || !q.opts) return;
      ans[q.id] = Array.isArray(v) ? v.map(function (x) { var o = opt(q, x); return o ? o.t : x; }) : ((opt(q, v) || {}).t || v);
    });
    var attr = window.CLQattribution ? window.CLQattribution() : {};
    return {
      source: source,
      page: location.pathname,
      submitted_at: new Date().toISOString(),
      seconds_to_complete: Math.round((Date.now() - (S.started || Date.now())) / 1000),
      lead: {
        first_name: first(), company: S.a.company || '', email: S.a.email || '', phone: S.a.phone || '',
        zip: S.a.zip || '', in_dfw: S.a.zip ? dfw(S.a.zip) : null,
        industry: S.a.type || '', staff: S.a.staff || ''
      },
      score: source === 'risk_check' ? sc.score : null,
      band: source === 'risk_check' ? b[0] : null,
      categories: source === 'risk_check' ? sc.cats : null,
      top_findings: source === 'risk_check' ? findings().slice(0, 5).map(function (f) { return f.t; }) : [],
      recommended_tier: t.plan,
      timeline: ans.timing || '',
      worries: ans.worries || [],
      in_their_words: S.a.pain || '',
      answers: ans,
      qualified: S.a.staff !== '1-4' && (!S.a.zip || dfw(S.a.zip)) && S.a.who !== 'inhouse',
      attribution: attr
    };
  }
  function mailto(p) {
    var L = p.lead, lines = [
      'Name: ' + L.first_name, 'Business: ' + L.company, 'Phone: ' + L.phone, 'Email: ' + L.email,
      'ZIP: ' + L.zip, 'Office: ' + L.industry, 'Staff: ' + L.staff
    ];
    if (p.score != null) lines.push('Risk score: ' + p.score + ' (' + p.band + ')', 'Top findings: ' + p.top_findings.join('; '));
    if (p.in_their_words) lines.push('In their words: ' + p.in_their_words);
    return 'mailto:' + (CLQ.email || '') + '?subject=' + encodeURIComponent('Free diagnostic request: ' + (L.company || L.first_name)) + '&body=' + encodeURIComponent(lines.join('\n'));
  }

  /* ---------- results ---------- */
  function renderResults(q) {
    if (!S.done) { go('contact', false); return; }
    chrome(q);
    stage.innerHTML = '<div class="calc"><span class="calc-spin"></span><p>Scoring ' + esc(biz()) + '\u2026</p></div>';
    window.scrollTo({ top: 0 });
    setTimeout(function () { drawResults(q); }, dir === 'back' ? 0 : 1300);
  }
  function drawResults(q) {
    var sc = scoreAll(), b = band(sc.score), F = findings(), t = tier(), s = sec();
    var urgent = F.filter(function (f) { return f.sev === 'red'; }).length;
    var outside = S.a.zip && !dfw(S.a.zip);
    var html = '<div class="res">' +
      '<div class="res-top">' +
        '<div class="res-ring"><svg viewBox="0 0 120 120" class="ring" aria-hidden="true"><circle cx="60" cy="60" r="52" class="ring-bg"/><circle cx="60" cy="60" r="52" class="ring-fg" style="stroke:' + color(sc.score) + '"/></svg>' +
        '<div class="ring-num"><b data-n>0</b><span>of 100</span></div></div>' +
        '<div><span class="chip ' + b[1] + '">' + b[0] + '</span>' +
        '<h1>' + esc(biz()) + '\u2019s risk score</h1>' +
        '<p>' + (urgent ? urgent + ' urgent finding' + (urgent > 1 ? 's' : '') + ' and ' + (F.length - urgent) + ' to plan for, based on your answers.' : F.length ? F.length + ' things to plan for, based on your answers.' : 'No major gaps in your answers.') + '</p></div>' +
      '</div>' +
      '<div class="res-block picture"><small>What this means</small>' +
        picture().map(function (x) { return '<p>' + x + '</p>'; }).join('') +
        (S.a.pain ? '<p class="said">You told us: \u201c' + esc(S.a.pain) + '\u201d That\u2019s the first thing we\u2019d look at on site.</p>' : '') +
        '<p class="fine">An estimate from your answers, not an inspection. Wages assume about $30 an hour. Not legal advice.</p>' +
      '</div>' +
      (F.length ? '<div class="res-block"><h2>Your top ' + Math.min(5, F.length) + ' fixes</h2>' +
        F.slice(0, 5).map(function (f) {
          return '<div class="finding"><span class="chip ' + f.sev + '">' + (f.sev === 'red' ? 'Urgent' : 'Soon') + '</span><b>' + esc(f.t) + '</b><p>' + esc(f.d) + '</p><p class="fix">' + ic('circle-check') + esc(f.fix) + '</p></div>';
        }).join('') + '</div>' : '') +
      '<div class="res-block"><h2>By area</h2><div class="bars">' +
        CATS.filter(function (c) { return sc.cats[c[0]] != null; }).map(function (c) {
          var v = sc.cats[c[0]];
          return '<div class="bar-row"><span>' + c[1] + '</span><span class="bar"><i data-w="' + v + '" style="background:' + color(v) + '"></i></span><b>' + v + '</b></div>';
        }).join('') + '</div></div>' +
      '<div class="res-two">' +
        '<div class="res-block"><small>Your Texas SB 2610 tier</small><h3>' + (STAFF[S.a.staff] ? STAFF[S.a.staff].label + ' people' : 'Your size') + '</h3><p>' + t.sb + '</p><p style="margin-top:12px"><a class="link" href="texas-safe-harbor.html">How the safe harbor works ' + ic('arrow-right') + '</a></p></div>' +
        '<div class="res-block"><small>Where you\u2019d likely land</small><h3>' + t.plan + '</h3><p>' + t.planWhy + ' Every level includes your written security program. Your exact price comes after the diagnostic, stated once.</p></div>' +
      '</div>' +
      '<div class="res-cta" id="resCta"><h2>' + (outside ? 'Want a second opinion?' : 'Next: see it for real, free.') + '</h2>' +
        '<p>' + (outside ? 'You\u2019re outside our DFW service area, so an on-site visit may not be possible. Call and we\u2019ll tell you honestly what we can do.' :
          'A quiz can\u2019t test your Wi-Fi, your firewall or your backups. The on-site diagnostic does, room by room, with a written report in 48 hours. Normally $750. Free for DFW offices.') + '</p>' +
        '<div class="btn-row">' +
          (CLQ.bookingUrl ? '<a class="btn btn-light btn-lg" href="' + esc(CLQ.bookingUrl) + '" data-track="results_book">Pick a time ' + ic('arrow-right') + '</a>'
                          : '<button type="button" class="btn btn-light btn-lg" data-callme>Have Jaheem call me ' + ic('arrow-right') + '</button>') +
          '<a class="btn btn-ghost btn-lg" href="tel:' + esc(CLQ.phoneTel || '') + '" data-track="call_click">' + ic('phone') + ' ' + esc(CLQ.phoneDisplay || '') + '</a>' +
        '</div>' +
        '<p class="sent">' + ic('circle-check') + ' Done. Jaheem will call ' + esc(S.a.phone || 'you') + ' to pick a time.</p>' +
      '</div>' +
      '<p class="q-fine" style="text-align:center;margin-top:24px"><a href="?restart=1">Start over</a></p>' +
    '</div>';
    stage.innerHTML = html;
    var h = stage.querySelector('h1'); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true });
    requestAnimationFrame(function () {
      setTimeout(function () {
        stage.querySelector('.res-ring .ring-fg').style.strokeDashoffset = (326.7 - 326.7 * sc.score / 100).toFixed(1);
        stage.querySelectorAll('.bar i').forEach(function (i) { i.style.width = i.getAttribute('data-w') + '%'; });
        var el = stage.querySelector('[data-n]'), t0 = performance.now();
        (function step(tm) { var p = Math.min(1, (tm - t0) / 1600), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(sc.score * e); if (p < 1) requestAnimationFrame(step); })(t0);
      }, 60);
    });
    var cm = stage.querySelector('[data-callme]');
    if (cm) cm.addEventListener('click', function () {
      var p = buildPayload('diagnostic_request');
      track('diagnostic_request', { from: 'results' });
      cm.disabled = true;
      window.CLQsend(p).then(function () { document.getElementById('resCta').classList.add('is-sent'); }, function (er) {
        if (er && er.message === 'no-endpoint') location.href = mailto(p);
        document.getElementById('resCta').classList.add('is-sent');
      });
    });
  }

  /* ---------- start ---------- */
  var startQ = Q.filter(function (x) { return x.id === S.at; })[0];
  if (!startQ || (startQ.skip && startQ.skip())) startQ = visible()[0];
  if (S.done && !S.quick) startQ = Q.filter(function (x) { return x.id === 'results'; })[0];
  history.replaceState({ q: startQ.id }, '', location.pathname);
  dir = 'fwd';
  render(startQ);
})();
