/**
 * Century Advantage: channel partner lead registration.
 * Lives inside a Google Sheet (Extensions > Apps Script). See README.md.
 *
 * Any function whose name does not end in "_" can be called from the public
 * page. Admin functions therefore call SpreadsheetApp.getUi() first, which
 * fails when the caller is the page and not someone with the sheet open.
 */

var TZ = 'Asia/Kolkata';

var HEADERS = {
  Firms: ['Firm Name', 'Channel Partner ID', 'Status', 'Main Contact', 'Firm Email', 'RERA Reg. No.', 'RERA Valid Till',
    'RERA Certificate', 'GST Certificate', 'PAN Card', 'Cancelled Cheque', 'Verified By', 'Verified On',
    'Documents Folder Link', 'Notes'],
  Contacts: ['Firm Name', 'Contact Name', 'Role', 'Mobile', 'Email', 'Active'],
  Leads: ['Lead ID', 'Registered On', 'Status', 'Firm Name', 'Partner Contact', 'Partner Mobile',
    'Client Name', 'Client Mobile', 'Client Email', 'Requirement', 'Project', 'Configuration', 'Budget',
    'Timeline', 'Partner Notes', 'Client Consent', 'Earlier Lead ID', 'Assigned To', 'Next Follow-up', 'Team Notes'],
  Projects: ['Project', 'Type'],
  Settings: ['Setting', 'Value', 'What it does'],
  'Email Log': ['Time', 'Result', 'To', 'CC', 'Subject', 'Message']
};

/** Project and type. The type decides which configurations the page offers. */
var PROJECTS = [
  ['Century Horizon', 'Apartment'], ['Century Novus', 'Apartment'], ['Century Ethos', 'Apartment'], ['Century Breeze', 'Apartment'],
  ['Century Wintersun', 'Villa'],
  ['Century Greens', 'Plot'], ['Century Trails', 'Plot'], ['Century Seasons', 'Plot'], ['Century Eden', 'Plot'], ['Century Sports Village', 'Plot'],
  ['Open to suggestions', 'Any']
];

var CHOICES = {
  configurations: {
    Apartment: ['2 BHK', '3 BHK', '4 BHK or larger'],
    Villa: ['4 BHK Villa'],
    Plot: ['Plot'],
    Any: ['2 BHK', '3 BHK', '4 BHK or larger', '4 BHK Villa', 'Plot']
  },
  budgets: {
    Rent: ['Up to ₹30,000 a month', '₹30,000 to ₹50,000 a month', '₹50,000 to ₹1,00,000 a month', 'Above ₹1,00,000 a month'],
    Buy: ['Up to ₹1 Cr', '₹1 Cr to ₹2 Cr', '₹2 Cr to ₹4 Cr', 'Above ₹4 Cr']
  },
  timelines: ['Immediately', 'Within 1 month', '1 to 3 months', 'After 3 months']
};

var LEAD_STATUSES = ['New', 'Duplicate - Review', 'Contacted', 'Site Visit', 'Negotiation', 'Closed', 'Lost'];

/* ---------- Page ---------- */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Register a Client | Century Advantage')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getOptions() {
  return { choices: CHOICES, projects: projects_(), contact: String(settings_()['Empanelment Contact'] || '').trim() };
}

/** Matches part of the firm name or the full Channel Partner ID. Returns firm names only. */
function searchFirms(query) {
  var q = key_(query);
  if (q.length < 3) return [];
  return rows_('Firms').filter(function (f) {
    return isActive_(f) && (key_(f['Firm Name']).indexOf(q) !== -1 || key_(f['Channel Partner ID']) === q);
  }).slice(0, 6).map(function (f) { return String(f['Firm Name']).trim(); });
}

function verifyPartner(input) {
  var p = findPartner_(input && input.firm, input && input.mobile);
  return { firm: p.firm, name: p.name };
}

function submitLead(input) {
  input = input || {};
  var partner = findPartner_(input.firm, input.partnerMobile);
  var lead = checkLead_(input);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var id, earlier;
  try {
    var leads = rows_('Leads');
    earlier = leads.filter(function (l) { return mobile_(l['Client Mobile']) === lead.clientMobile; })[0];
    id = nextId_(leads);
    var record = {
      'Lead ID': id, 'Registered On': new Date(), 'Status': earlier ? 'Duplicate - Review' : 'New',
      'Firm Name': partner.firm, 'Partner Contact': partner.name, 'Partner Mobile': partner.mobile,
      'Client Name': lead.clientName, 'Client Mobile': lead.clientMobile, 'Client Email': lead.clientEmail,
      'Requirement': lead.requirement, 'Project': lead.project, 'Configuration': lead.configuration,
      'Budget': lead.budget, 'Timeline': lead.timeline, 'Partner Notes': lead.notes, 'Client Consent': 'Yes',
      'Earlier Lead ID': earlier ? earlier['Lead ID'] : ''
    };
    append_('Leads', record);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  // The lead is already saved: an email problem is logged, never shown as a failed registration.
  try { confirm_(partner, lead, id, !!earlier); }
  catch (e) { logEmail_('FAILED: ' + e.message, partner.email, '', 'Lead ' + id, ''); }

  return { id: id, review: !!earlier, clientName: lead.clientName, firm: partner.firm };
}

/* ---------- Checks ---------- */

function findPartner_(firm, mobile) {
  var f = key_(firm), m = mobile_(mobile);
  if (!f || !m) throw new Error('Please choose your firm and enter your 10-digit registered mobile number.');

  var cache = CacheService.getScriptCache();
  var cacheKey = 'fail_' + Utilities.base64EncodeWebSafe(f).slice(0, 200);
  var fails = Number(cache.get(cacheKey) || 0);
  if (fails >= 8) throw new Error('Too many attempts for this firm. Please try again in 10 minutes.');

  var firmRow = rows_('Firms').filter(function (r) { return isActive_(r) && (key_(r['Firm Name']) === f || key_(r['Channel Partner ID']) === f); })[0];
  var contact = firmRow && rows_('Contacts').filter(function (r) {
    return key_(r['Firm Name']) === key_(firmRow['Firm Name']) && mobile_(r['Mobile']) === m && key_(r['Active']) !== 'no';
  })[0];
  if (!contact) {
    cache.put(cacheKey, String(fails + 1), 600);
    throw new Error('We could not match this mobile number to the firm. Please check both, or contact the Century Advantage team.');
  }
  return {
    firm: String(firmRow['Firm Name']).trim(), name: String(contact['Contact Name']).trim(), mobile: m,
    email: String(contact['Email'] || firmRow['Firm Email'] || '').trim()
  };
}

function checkLead_(d) {
  var lead = {
    clientName: text_(d.clientName, 80), clientMobile: mobile_(d.clientMobile), clientEmail: text_(d.clientEmail, 120),
    requirement: d.requirement, project: d.project, configuration: d.configuration, budget: d.budget,
    timeline: d.timeline, notes: text_(d.notes, 500)
  };
  if (lead.clientName.length < 2) throw new Error("Please enter the client's full name.");
  if (!lead.clientMobile) throw new Error("Please enter a valid client mobile number. For numbers outside India, start with + and the country code.");
  if (lead.clientEmail && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(lead.clientEmail)) throw new Error("Please check the client's email address.");
  if (lead.requirement !== 'Rent' && lead.requirement !== 'Buy') throw new Error('Please choose whether the client wants to rent or buy.');
  var project = projects_().filter(function (p) { return p.name === lead.project; })[0];
  if (!project) throw new Error('Please choose a project.');
  if (configurations_(project.type, lead.requirement).indexOf(lead.configuration) === -1) throw new Error('Please choose a configuration that matches the project.');
  if (CHOICES.budgets[lead.requirement].indexOf(lead.budget) === -1) throw new Error('Please choose a budget.');
  if (CHOICES.timelines.indexOf(lead.timeline) === -1) throw new Error('Please choose a timeline.');
  if (d.consent !== true) throw new Error('Please confirm that the client has agreed to share their details.');
  return lead;
}

/* ---------- Confirmation email ---------- */

function confirm_(partner, lead, id, review) {
  var s = settings_();
  var subject = review
    ? 'Client registration received for review: ' + id
    : 'Client registration confirmed: ' + id;
  var body = [
    'Dear ' + partner.name + ',', '',
    review
      ? 'Thank you for submitting a client to Century Advantage. The registration is under review, and our team will write to you with the outcome.'
      : 'Thank you for registering a client with Century Advantage. The registration has been recorded under ' + partner.firm + '.',
    '',
    'Reference: ' + id,
    'Registered on: ' + Utilities.formatDate(new Date(), TZ, 'd MMMM yyyy, h:mm a'),
    'Client: ' + lead.clientName + ' (mobile ending ' + lead.clientMobile.slice(-4) + ')',
    'Requirement: ' + lead.requirement + ', ' + lead.configuration + ', ' + lead.project,
    '',
    'If you did not submit this registration, please reply to this email.', '',
    'Regards,', String(s['Sign-off Name'] || 'Century Advantage'), 'Century Advantage'
  ].filter(function (line, i, all) { return !(i === all.length - 1 && all[i - 1] === line); }).join('\n');

  var cc = String(s['CC Email'] || '').trim();
  if (!partner.email) return logEmail_('NOT SENT: no email on file', '', cc, subject, body);
  if (String(s['Email Mode']).trim().toUpperCase() !== 'LIVE') return logEmail_('PREVIEW: not sent', partner.email, cc, subject, body);

  var mail = { to: partner.email, subject: subject, body: body, name: 'Century Advantage' };
  if (cc) mail.cc = cc;
  MailApp.sendEmail(mail);
  logEmail_('SENT', partner.email, cc, subject, body);
}

function logEmail_(result, to, cc, subject, message) {
  append_('Email Log', { Time: new Date(), Result: result, To: to, CC: cc, Subject: subject, Message: message });
}

/* ---------- Sheet menu ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Century Advantage')
    .addItem('1. Set up this sheet', 'setUpSheet')
    .addItem('2. Add dummy data for testing', 'addDummyData')
    .addToUi();
}

/** Safe to run again: it only creates what is missing. */
function setUpSheet() {
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TZ);
  Object.keys(HEADERS).forEach(function (name) {
    if (ss.getSheetByName(name)) return;
    var sh = ss.insertSheet(name), heads = HEADERS[name];
    sh.getRange(1, 1, 1, heads.length).setValues([heads])
      .setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#6440A2');
    sh.setFrozenRows(1);
    if (name === 'Projects') {
      PROJECTS.forEach(function (p) { sh.appendRow(p); });
      list_(sh, name, 'Type', Object.keys(CHOICES.configurations));
    }
    if (name === 'Settings') {
      sh.appendRow(['Email Mode', 'PREVIEW', 'PREVIEW writes emails to the Email Log tab only. LIVE sends them.']);
      sh.appendRow(['CC Email', '', 'Optional. Copied on every confirmation email.']);
      sh.appendRow(['Empanelment Contact', '', 'Email or phone shown to firms that are not empanelled yet. Blank hides the line.']);
      sh.appendRow(['Sign-off Name', '', 'Name shown at the end of the email.']);
    }
    if (name === 'Firms') {
      list_(sh, name, 'Status', ['Active', 'Pending', 'Inactive']);
      ['RERA Certificate', 'GST Certificate', 'PAN Card', 'Cancelled Cheque'].forEach(function (c) {
        list_(sh, name, c, ['Pending', 'Received', 'Verified', 'Not Applicable']);
      });
      ['RERA Valid Till', 'Verified On'].forEach(function (c) { date_(sh, name, c, 'd mmmm yyyy'); });
    }
    if (name === 'Contacts') {
      list_(sh, name, 'Role', ['Principal', 'Partner', 'Manager', 'Executive']);
      list_(sh, name, 'Active', ['Yes', 'No']);
    }
    if (name === 'Leads') {
      list_(sh, name, 'Status', LEAD_STATUSES);
      date_(sh, name, 'Registered On', 'd mmmm yyyy, h:mm am/pm');
      date_(sh, name, 'Next Follow-up', 'd mmmm yyyy');
    }
    if (name === 'Email Log') date_(sh, name, 'Time', 'd mmmm yyyy, h:mm am/pm');
  });
  ui.alert('Setup complete. Emails are in PREVIEW mode, so nothing will be sent.');
}

function addDummyData() {
  var ui = SpreadsheetApp.getUi();
  if (rows_('Firms').some(function (f) { return key_(f['Firm Name']) === 'dummy realty partners'; })) {
    ui.alert('The dummy data is already there.');
    return;
  }
  append_('Firms', { 'Firm Name': 'Dummy Realty Partners', 'Channel Partner ID': 'DUMMY-001', Status: 'Active', 'Main Contact': 'Test Manager', Notes: 'Dummy: delete before going live' });
  append_('Contacts', { 'Firm Name': 'Dummy Realty Partners', 'Contact Name': 'Test Manager', Role: 'Manager', Mobile: '9000000001', Email: 'manager@example.com', Active: 'Yes' });
  append_('Contacts', { 'Firm Name': 'Dummy Realty Partners', 'Contact Name': 'Test Partner', Role: 'Partner', Mobile: '9000000002', Email: '', Active: 'Yes' });
  ui.alert('Added "Dummy Realty Partners". Test with mobile 9000000001.');
}

/* ---------- Helpers ---------- */

function sheet_(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('The registration sheet is not set up yet. Please contact the Century Advantage team.');
  return sh;
}

/** Rows as objects keyed by heading, so columns can be reordered or added. */
function rows_(name) {
  var values = sheet_(name).getDataRange().getValues(), heads = values.shift();
  return values.filter(function (r) { return String(r[0]).trim() !== ''; }).map(function (r) {
    var o = {};
    heads.forEach(function (h, i) { o[String(h).trim()] = r[i]; });
    return o;
  });
}

function append_(name, record) {
  var sh = sheet_(name);
  var heads = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.appendRow(heads.map(function (h) {
    var v = record[String(h).trim()];
    return v === undefined ? '' : cell_(v);
  }));
  // appendRow applies Google's default date style, so set ours again.
  heads.forEach(function (h, i) {
    if (record[String(h).trim()] instanceof Date) sh.getRange(sh.getLastRow(), i + 1).setNumberFormat('d mmmm yyyy, h:mm am/pm');
  });
}

/** The leading apostrophe makes Sheets keep text as text, so typed input can never run as a formula. */
function cell_(v) {
  return typeof v === 'string' && /^[=+\-@\d]/.test(v) ? "'" + v : v;
}

function settings_() {
  var o = {};
  rows_('Settings').forEach(function (r) { o[r.Setting] = r.Value; });
  return o;
}

function projects_() {
  return rows_('Projects').map(function (r) {
    var type = String(r.Type).trim();
    return { name: String(r.Project).trim(), type: Object.keys(CHOICES.configurations).indexOf(type) === -1 ? 'Any' : type };
  });
}
/** Plots are for sale only, so they are not offered for rent. */
function configurations_(type, requirement) {
  return CHOICES.configurations[type].filter(function (c) { return requirement === 'Buy' || c !== 'Plot'; });
}
function isActive_(f) { return key_(f.Status) === 'active'; }
function key_(v) { return String(v == null ? '' : v).trim().replace(/\s+/g, ' ').toLowerCase(); }
function text_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }

/** Indian numbers become 10 digits, others stay as +<country code><number>. Invalid returns ''. */
function mobile_(v) {
  var s = String(v == null ? '' : v).trim(), d = s.replace(/\D/g, '');
  if (s.charAt(0) === '+' && d.slice(0, 2) !== '91') return /^[1-9]\d{7,14}$/.test(d) ? '+' + d : '';
  d = d.replace(/^(?:91(?=\d{10}$)|0(?=\d{10}$))/, '');
  return /^[6-9]\d{9}$/.test(d) ? d : '';
}

function nextId_(leads) {
  var prefix = 'CA-' + Utilities.formatDate(new Date(), TZ, 'yyyy') + '-';
  var max = leads.reduce(function (m, l) {
    var id = String(l['Lead ID']);
    return id.indexOf(prefix) === 0 ? Math.max(m, Number(id.slice(prefix.length)) || 0) : m;
  }, 0);
  return prefix + ('000' + (max + 1)).slice(-Math.max(4, String(max + 1).length));
}

function column_(sh, name, heading) {
  return sh.getRange(2, HEADERS[name].indexOf(heading) + 1, sh.getMaxRows() - 1, 1);
}
function list_(sh, name, heading, items) {
  column_(sh, name, heading).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(items, true).build());
}
function date_(sh, name, heading, format) { column_(sh, name, heading).setNumberFormat(format); }
