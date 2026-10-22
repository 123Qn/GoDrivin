/** Verify that node_modules contains GoDrivin's Android bitmap marker renderer.
 * This checks source patches only; an Android native rebuild is still required.
 */
const fs = require('node:fs');
const path = require('node:path');

function verifyNativeMarkerPatch(projectRoot = process.cwd()) {
  const sourcePath = path.join(
    projectRoot, 'node_modules', '@googlemaps',
    'react-native-navigation-sdk', 'android', 'src', 'main', 'java',
    'com', 'google', 'android', 'react', 'navsdk', 'MapViewController.java',
  );
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Navigation SDK source not found: ${sourcePath}. Run npm ci first.`);
  }
  const source = fs.readFileSync(sourcePath, 'utf8');
  const expected = [
    'GODRIVIN_DYNAMIC_PRICE_MARKER_START',
    'GODRIVIN_DYNAMIC_PRICE_MARKER_END',
    'godrivin-hotel-price://',
    'godrivin-hotel-booked://',
    'godrivin-activity://',
    'createGoDrivinMarkerBitmap',
    'BitmapDescriptorFactory.fromBitmap(',
  ];
  const missing = expected.filter(value => !source.includes(value));
  const replaced = source.split('BitmapDescriptor icon = resolveGoDrivinMarkerIcon(imagePath);').length - 1;
  if (missing.length || replaced !== 2) {
    throw new Error(
      `GoDrivin native markers are not fully patched (missing ${missing.join(', ') || 'nothing'}, ` +
      `${replaced}/2 SDK call sites). Run: node scripts/patch-navigation-sdk-price-pins.js`,
    );
  }
  console.log('[GoDrivin] Native source contains hotel, booked-hotel, activity bitmap renderers (2/2 call sites).');
  console.log('[GoDrivin] This does NOT prove the APK is up to date; rebuild Android to apply native changes.');
  return true;
}

if (require.main === module) {
  try { verifyNativeMarkerPatch(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { verifyNativeMarkerPatch };
