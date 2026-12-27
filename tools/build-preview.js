// Builds preview/preview.html: the real page and real Code.gs, running on dummy data in the browser.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const bridge = `
setUpSheet(); addDummyData();
book.Settings.data[3][1] = 'partners@example.com';
window.google = { script: { get run() {
  var ok, bad, api = { withSuccessHandler: function (f) { ok = f; return api; }, withFailureHandler: function (f) { bad = f; return api; } };
  [getOptions, searchFirms, verifyPartner, submitLead].forEach(function (fn) {
    api[fn.name] = function (a) { setTimeout(function () { var r; try { r = fn(a); } catch (e) { return bad(e); } ok(r); }, 200); };
  });
  return api;
} } };`;
const banner = '<div style="background:#A1D2F2;color:#2A1A4D;padding:10px 20px;font:400 14px/1.5 sans-serif">Preview with dummy data. Nothing is saved or sent. Try firm <b>Dummy Realty Partners</b> with mobile <b>9000000001</b>.</div>';
const html = read('apps-script/Index.html')
  .replace('<body>', () => '<body>\n' + banner + '\n<script>\n' + read('tools/gas-mock.js') + read('apps-script/Code.gs') + bridge + '\n</script>');
fs.writeFileSync(path.join(root, 'preview/preview.html'), html);
