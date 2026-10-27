const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadTs(relative) {
  const filename = path.join(__dirname, '..', relative);
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true,
    fileName: filename,
  });
  const errors = compiled.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error) || [];
  assert.equal(errors.length, 0, ts.formatDiagnosticsWithColorAndContext(errors, {
    getCurrentDirectory: () => process.cwd(), getCanonicalFileName: s => s, getNewLine: () => '\n',
  }));
  const exports = {};
  vm.runInNewContext(compiled.outputText, {
    exports, console, require: (id) => id === 'react-native'
      ? { Platform: { OS: 'android' } } : (() => { throw new Error('unexpected import: ' + id) })(),
  }, { filename });
  return exports;
}

const { hotelPin, activityPin, pinSignature, syncTourPins } = loadTs('services/tourMarkers.ts');
const hotel = {
  code: '200', name: 'Test Hotel', latitude: -33.7, longitude: 150.3,
  price: 230, currency: 'AUD',
};
const activity = {
  id: 1, name: 'Cycling Tour', latitude: -33.71, longitude: 150.32,
  price: 52, currency: 'AUD',
};

test('normal hotel displays house + price in GoDrivin marker protocol', () => {
  const pin = hotelPin(hotel, {});
  assert.equal(pin.id, 'hotel-200');
  assert.equal(pin.imgPath, 'godrivin-hotel-price://AUD:230');
});

test('confirmed booking changes hotel marker visual signature and mode', () => {
  const a = hotelPin(hotel, {});
  const b = hotelPin(hotel, { '200': 'booked' });
  assert.equal(b.imgPath, 'godrivin-hotel-booked://AUD:230');
  assert.notEqual(pinSignature(a), pinSignature(b));
});

test('DB demo activity uses Ferris wheel icon protocol; no Rezdy data required', () => {
  const pin = activityPin(activity);
  assert.equal(pin.id, 'activity-1');
  assert.equal(pin.imgPath, 'godrivin-activity://AUD:52');
  assert.match(pin.snippet, /Information only/);
});

test('POI marker image path safely encodes names for native text labels', () => {
  const source = fs.readFileSync(path.join(__dirname, '../services/navigationRoute.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports });
  assert.equal(exports.poiLabelImagePath('Wentworth Falls & Café'), 'godrivin-poi-label://12/Wentworth%20Falls%20%26%20Caf%C3%A9');
  assert.equal(exports.poiLabelImagePath('Falls', 16), 'godrivin-poi-label://16/Falls');
});

test('price change refreshes the same hotel marker instead of keeping stale bitmap', async () => {
  const events = [];
  const controller = {
    addMarker: async pin => { events.push(['add', pin.id, pin.imgPath]); },
    removeMarker: async id => { events.push(['remove', id]); },
  };
  const drawn = new Map();
  await syncTourPins(controller, [hotelPin(hotel, {})], drawn);
  await syncTourPins(controller, [hotelPin({ ...hotel, price: 240 }, {})], drawn);
  await syncTourPins(controller, [hotelPin({ ...hotel, price: 240 }, { '200': 'booked' })], drawn);
  assert.equal(events.filter(e => e[0] === 'add').length, 3);
  assert.equal(events.filter(e => e[0] === 'remove').length, 2);
  await syncTourPins(controller, [], drawn);
  assert.equal(drawn.size, 0);
});

test('native Java SDK patch is idempotent and includes map marker renderers', () => {
  const { patchNavigationSdkPricePins } = require('../scripts/patch-navigation-sdk-price-pins.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'godrivin-native-'));
  try {
    const filename = path.join(root, 'node_modules/@googlemaps/react-native-navigation-sdk/android/src/main/java/com/google/android/react/navsdk/MapViewController.java');
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, `import android.app.Activity;\nclass MapViewController {\n  public Marker addMarker(Map<String, Object> optionsMap) {\n    BitmapDescriptor icon = BitmapDescriptorFactory.fromAsset(imagePath);\n    BitmapDescriptor icon = BitmapDescriptorFactory.fromAsset(imagePath);\n  }\n}\n`);
    patchNavigationSdkPricePins(root);
    const once = fs.readFileSync(filename, 'utf8');
    patchNavigationSdkPricePins(root);
    assert.equal(fs.readFileSync(filename, 'utf8'), once);
    assert.match(once, /godrivin-hotel-booked:\/\//);
    assert.match(once, /godrivin-activity:\/\//);
    assert.match(once, /godrivin-poi-label:\/\//);
    assert.match(once, /createGoDrivinPoiLabelBitmap/);
    assert.match(once, /cornerRadius = 2\.0f \* density \* scale/);
    assert.match(once, /horizontalPadding = 3\.0f \* density \* scale/);
    assert.match(once, /verticalPadding = 1\.0f \* density \* scale/);
    assert.match(once, /canvas\.drawRoundRect\(bounds, cornerRadius, cornerRadius, background\)/);
    assert.match(once, /canvas\.drawRoundRect\(bounds, cornerRadius, cornerRadius, border\)/);
    assert.doesNotMatch(once, /setShadowLayer/);
    assert.match(once, /createGoDrivinMarkerBitmap/);
    assert.match(once, /\$" \+ amount/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('native iOS SDK patch is idempotent and renders dynamic POI labels', () => {
  const { patchNavigationSdkPoiLabels } = require('../scripts/patch-navigation-sdk-poi-labels.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'godrivin-ios-marker-'));
  try {
    const filename = path.join(root, 'node_modules/@googlemaps/react-native-navigation-sdk/ios/react-native-navigation-sdk/NavViewModule.mm');
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, '#import "NavViewModule.h"\nusing namespace JS::NativeNavViewModule;\n@implementation NavViewModule\n' +
      'icon = [UIImage imageNamed:imgPath];\n@end\n');
    patchNavigationSdkPoiLabels(root);
    const once = fs.readFileSync(filename, 'utf8');
    patchNavigationSdkPoiLabels(root);
    assert.equal(fs.readFileSync(filename, 'utf8'), once);
    assert.match(once, /godrivin-poi-label:\/\//);
    assert.match(once, /GoDrivinPOILabelImage\(imgPath\)/);
    assert.match(once, /cornerRadius = 2\.0 \* scale/);
    assert.match(once, /horizontalPadding = 3\.0 \* scale/);
    assert.match(once, /verticalPadding = 1\.0 \* scale/);
    assert.match(once, /UIBezierPath bezierPathWithRoundedRect:borderRect cornerRadius:cornerRadius/);
    assert.match(once, /\[box fill\]/);
    assert.match(once, /\[box stroke\]/);
    assert.doesNotMatch(once, /NSStrokeColorAttributeName/);
    assert.ok(once.indexOf('static UIImage *GoDrivinPOILabelImage') < once.indexOf('@implementation NavViewModule'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('missing native bitmap renderer falls back to a tappable activity marker', async () => {
  const added = [];
  const controller = {
    removeMarker: async () => {},
    addMarker: async (pin) => {
      if (pin.imgPath) throw new Error('Failed to decode image. The provided image must be a Bitmap.');
      added.push(pin);
    },
  };
  const drawn = new Map();
  await syncTourPins(controller, [activityPin(activity)], drawn);
  assert.equal(added.length, 1);
  assert.equal(added[0].id, 'activity-1');
  assert.equal(added[0].imgPath, undefined);
  assert.equal(drawn.size, 1);
});


test('native Java bitmap patch uses a declared Paint for its marker pointer', () => {
  const script = fs.readFileSync(path.join(__dirname, '../scripts/patch-navigation-sdk-price-pins.js'), 'utf8');
  assert.match(script, /canvas\.drawPath\(pointer, background\);/);
  assert.doesNotMatch(script, /canvas\.drawPath\(pointer, yellow\);/);
});

test('Expo Android Gradle plugin uses desugar_jdk_libs_nio 2.1.5 or later', () => {
  const script = fs.readFileSync(path.join(__dirname, '../plugins/withDynamicHotelPricePins.js'), 'utf8');
  assert.match(script, /desugar_jdk_libs_nio:2\.1\.5/);
  assert.doesNotMatch(script, /desugar_jdk_libs_nio:2\.0\.4/);
});
