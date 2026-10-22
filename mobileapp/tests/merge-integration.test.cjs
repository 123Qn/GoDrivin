const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const folder = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(folder, p), 'utf8');

test('all modified frontend TypeScript/TSX files are syntactically valid', () => {
  for (const p of [
    'app/(tabs)/map.tsx', 'app/navigationMap.tsx', 'app/activityDetail.tsx',
    'hooks/useHotelMarkers.ts','services/hotelApi.ts','services/tourMarkers.ts',
    'services/activityApi.ts','services/bookedHotels.ts','services/hotelMarkerFormat.ts'
  ]) {
    const diagnostics = ts.transpileModule(read(p), {
      fileName: p, reportDiagnostics: true,
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS }
    }).diagnostics || [];
    assert.equal(diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, p);
  }
});

test('both maps use one signature-aware pin hook, and navigation retains its lifecycle', () => {
  for (const p of ['app/(tabs)/map.tsx','app/navigationMap.tsx']) {
    const file = read(p);
    assert.match(file, /useHotelMarkers\(/);
    assert.match(file, /activities(?:\s*[:,])/);
    assert.match(file, /bookedHotels/);
    assert.match(file, /getTourActivities/);
    assert.match(file, /getBookedHotelStates/);
    assert.match(file, /activityDetail/);
  }
  assert.match(read('app/navigationMap.tsx'), /releaseNavigationSession/);
  assert.match(read('app/navigationMap.tsx'), /Retry navigation/);
});

test('normalisePrice handles DecimalField JSON strings without throwing', () => {
  const source = read('services/hotelApi.ts');
  const m = /export function normalisePrice\(value: unknown\): number \| null \{[\s\S]*?\n\}/.exec(source);
  assert.ok(m, 'missing shared price normaliser');
  const raw = ts.transpileModule(m[0].replace('export function','function')+'\nmodule.exports=normalisePrice;',{
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
  }).outputText;
  const vm = require('node:vm');
  const mObj = {exports: null};
  vm.runInNewContext(raw,{module:mObj});
  const fn=mObj.exports;
  assert.equal(fn('230.00'),230);
  assert.equal(fn(''),null);
  assert.equal(fn(null),null);
  assert.equal(fn('NaN'),null);
  assert.equal(fn('-34'),null);
});

test('activity endpoint must be labelled DB only', () => {
  const contents = fs.readFileSync(path.join(folder,'../backend/rezdy/get_activities.py'),'utf8');
  assert.match(contents, /\.models import Activity/);
  assert.doesNotMatch(contents, /requests\.get|rezdy-staging\.com|REZDY_API_KEY/);
});
