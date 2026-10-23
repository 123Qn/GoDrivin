const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');

function loadAdvance() {
  const source = fs.readFileSync(path.join(__dirname, '../services/navigationAdvance.ts'), 'utf8');
  const code = ts.transpileModule(source, {compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
  }}).outputText;
  const exports = {};
  vm.runInNewContext(code, {exports});
  return exports;
}

test('Android omission of routeStatus is not treated as a route failure', () => {
  const {hasExplicitRouteFailure: failed} = loadAdvance();
  const OK = 'OK';
  assert.equal(failed({waypoint: {}}, OK), false);
  assert.equal(failed({routeStatus: null}, OK), false);
  assert.equal(failed(undefined, OK), false);
  assert.equal(failed({routeStatus: OK}, OK), false);
  assert.equal(failed({routeStatus: 'NO_ROUTE'}, OK), true);
});

test('advances guidance on Android with no routeStatus or an OK status', async () => {
  const {advanceToNextTourStop} = loadAdvance();
  const calls = [];
  const controller = {
    continueToNextDestination: async () => {calls.push('next'); return {waypoint: {}};},
    startGuidance: async () => {calls.push('guide');},
  };
  await advanceToNextTourStop(controller, 'OK');
  assert.deepEqual(calls, ['next', 'guide']);
});

test('an explicit failed route status must not start guidance', async () => {
  const {advanceToNextTourStop} = loadAdvance();
  let guideCalls = 0;
  await assert.rejects(
    advanceToNextTourStop({
      continueToNextDestination: async () => ({routeStatus: 'NO_ROUTE'}),
      startGuidance: async () => {guideCalls++;},
    }, 'OK'),
    /NO_ROUTE/,
  );
  assert.equal(guideCalls, 0);
});

test('a rejected native continuation is propagated', async () => {
  const {advanceToNextTourStop} = loadAdvance();
  await assert.rejects(
    advanceToNextTourStop({
      continueToNextDestination: async () => {throw new Error('Native failure');},
      startGuidance: async () => {throw new Error('Should not be called');},
    }, 'OK'),
    /Native failure/,
  );
});

test('the arrival callback is guarded from duplicate calls and handles SDK exceptions', () => {
  const source = fs.readFileSync(path.join(__dirname, '../app/navigationMap.tsx'), 'utf8');
  assert.match(source, /advancingWaypoint\.current/);
  assert.match(source, /advanceToNextTourStop\(navigationController, RouteStatus\.OK\)/);
  assert.match(source, /finally\s*\{\s*advancingWaypoint\.current = false/);
  assert.match(source, /console\.error\('Could not continue multi-stop route:', error\)/);
});

test('native patch verifier catches a missing activity renderer and accepts an installed patch', () => {
  const {patchNavigationSdkPricePins} = require('../scripts/patch-navigation-sdk-price-pins.js');
  const {verifyNativeMarkerPatch} = require('../scripts/verify-native-marker-patch.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'godrivin-verify-'));
  try {
    const target = path.join(root, 'node_modules/@googlemaps/react-native-navigation-sdk/android/src/main/java/com/google/android/react/navsdk/MapViewController.java');
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.writeFileSync(target, 'import android.app.Activity;\nclass MapViewController {\n  public Marker addMarker(Map<String, Object> optionsMap) {\n' +
      '    BitmapDescriptor icon = BitmapDescriptorFactory.fromAsset(imagePath);\n'.repeat(2) + '  }\n}\n');
    assert.throws(() => verifyNativeMarkerPatch(root), /not fully patched/);
    patchNavigationSdkPricePins(root);
    assert.equal(verifyNativeMarkerPatch(root), true);
    patchNavigationSdkPricePins(root);
    assert.equal(verifyNativeMarkerPatch(root), true);
  } finally {fs.rmSync(root, {recursive:true, force:true});}
});
