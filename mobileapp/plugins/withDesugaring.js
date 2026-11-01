// 1) Turns on Java core library desugaring for :app (needed by Navigation SDK + reCAPTCHA Enterprise).
//    reCAPTCHA needs desugar_jdk_libs 2.1.3 or newer, so any older version is bumped to 2.1.5.
// 2) Fixes the hotel price pin renderer in MapViewController.java: the pin pointer
//    must be painted with "background" (the variable "yellow" does not exist).
const fs = require('fs');
const path = require('path');
const { withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');

const DESUGAR_LIB = "com.android.tools:desugar_jdk_libs_nio:2.1.5";

function withDesugaringGradle(config) {
  return withAppBuildGradle(config, (c) => {
    let s = c.modResults.contents;

    if (!s.includes('coreLibraryDesugaringEnabled true')) {
      if (/compileOptions\s*\{/.test(s)) {
        s = s.replace(/compileOptions\s*\{/, 'compileOptions {\n        coreLibraryDesugaringEnabled true');
      } else {
        s = s.replace(/android\s*\{/, 'android {\n    compileOptions {\n        coreLibraryDesugaringEnabled true\n    }');
      }
    }

    if (s.includes('desugar_jdk_libs')) {
      s = s.replace(/com\.android\.tools:desugar_jdk_libs(_nio)?:[\d.]+/g, DESUGAR_LIB);
    } else {
      s = s.replace(/dependencies\s*\{/, `dependencies {\n    coreLibraryDesugaring '${DESUGAR_LIB}'`);
    }

    c.modResults.contents = s;
    return c;
  });
}

function withPinPointerFix(config) {
  return withDangerousMod(config, ['android', async (c) => {
    const file = path.join(
      c.modRequest.projectRoot,
      'node_modules/@googlemaps/react-native-navigation-sdk/android/src/main/java/com/google/android/react/navsdk/MapViewController.java'
    );
    if (fs.existsSync(file)) {
      const src = fs.readFileSync(file, 'utf8');
      const fixed = src.replace('canvas.drawPath(pointer, yellow);', 'canvas.drawPath(pointer, background);');
      if (fixed !== src) fs.writeFileSync(file, fixed);
    }
    return c;
  }]);
}

module.exports = function withDesugaring(config) {
  return withPinPointerFix(withDesugaringGradle(config));
};