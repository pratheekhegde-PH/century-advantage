/* Stand-in for Google's services, so Code.gs can run in the preview and in tests. Dummy data only. */
var mailsSent = [], alerts = [];
var book = {};
function mockSheet(name) {
  var data = [];
  var s = {
    data: data,
    getDataRange: function () { return { getValues: function () { return data.map(function (r) { return r.slice(); }); } }; },
    getLastColumn: function () { return data[0].length; },
    getLastRow: function () { return data.length; },
    getMaxRows: function () { return 1000; },
    setFrozenRows: function () {},
    appendRow: function (r) { data.push(r.map(function (v) { return typeof v === 'string' && v[0] === "'" ? v.slice(1) : v; })); s.raw = r; },
    getRange: function (row, col, n, w) {
      var range = { getValues: function () { return [data[row - 1].slice(col - 1, col - 1 + w)]; },
        setValues: function (v) { data[row - 1] = v[0].slice(); return range; } };
      ['setFontWeight', 'setFontColor', 'setBackground', 'setDataValidation', 'setNumberFormat'].forEach(function (f) { range[f] = function () { return range; }; });
      return range;
    }
  };
  return s;
}
var SpreadsheetApp = {
  flush: function () {},
  getUi: function () { return { alert: function (m) { alerts.push(m); } }; },
  getActiveSpreadsheet: function () {
    return { setSpreadsheetTimeZone: function () {}, getSheetByName: function (n) { return book[n] || null; },
      insertSheet: function (n) { return (book[n] = mockSheet(n)); } };
  },
  newDataValidation: function () { return { requireValueInList: function () { return { build: function () {} }; } }; }
};
var cacheStore = {};
var CacheService = { getScriptCache: function () { return { get: function (k) { return cacheStore[k] || null; }, put: function (k, v) { cacheStore[k] = v; } }; } };
var LockService = { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } };
var MailApp = { sendEmail: function (m) { mailsSent.push(m); } };
var Utilities = {
  base64EncodeWebSafe: function (s) { return encodeURIComponent(s); },
  formatDate: function (d, tz, f) {
    if (f === 'yyyy') return new Intl.DateTimeFormat('en-IN', { timeZone: tz, year: 'numeric' }).format(d);
    return new Intl.DateTimeFormat('en-IN', { timeZone: tz, day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
  }
};
