const {
  withAppBuildGradle,
  withDangerousMod,
} = require('@expo/config-plugins');
const {
  patchNavigationSdkPricePins,
} = require('../scripts/patch-navigation-sdk-price-pins');
const {
  patchNavigationSdkPoiLabels,
} = require('../scripts/patch-navigation-sdk-poi-labels');

function withNavigationDesugaring(config) {
  return withAppBuildGradle(config, (modConfig) => {
    let source = modConfig.modResults.contents;

    if (!source.includes('coreLibraryDesugaringEnabled true')) {
      source = source.replace(
        /compileOptions\s*\{/,
        'compileOptions {\n        coreLibraryDesugaringEnabled true',
      );
    }

    // The Navigation SDK/reCAPTCHA AAR metadata requires desugar JDK libs 2.1.3+.
    // Update an existing generated Gradle entry as well as fresh prebuilds.
    const desugaringDependency =
      "coreLibraryDesugaring 'com.android.tools:desugar_jdk_libs_nio:2.1.5'";
    const existingDependency =
      /coreLibraryDesugaring\s+['"]com\.android\.tools:desugar_jdk_libs_nio:[^'"]+['"]/g;
    if (existingDependency.test(source)) {
      source = source.replace(existingDependency, desugaringDependency);
    } else {
      source = source.replace(
        /dependencies\s*\{/,
        `dependencies {\n    ${desugaringDependency}`,
      );
    }

    modConfig.modResults.contents = source;
    return modConfig;
  });
}

function withDynamicHotelPricePinPatch(config) {
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      patchNavigationSdkPricePins(modConfig.modRequest.projectRoot);

      // Clean marker assets from the previous PNG-layer implementation.
      const fs = require('fs');
      const path = require('path');
      const assets = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'assets',
      );

      if (fs.existsSync(assets)) {
        for (const file of fs.readdirSync(assets)) {
          if (file.startsWith('godrivin_hotel_price_') && file.endsWith('.png')) {
            fs.rmSync(path.join(assets, file), { force: true });
          }
        }
      }

      console.log('[GoDrivin] Compact GoDrivin house + $ price marker renderer enabled');
      return modConfig;
    },
  ]);
  return withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      patchNavigationSdkPoiLabels(modConfig.modRequest.projectRoot);
      return modConfig;
    },
  ]);
}

module.exports = function withDynamicHotelPricePins(config) {
  config = withNavigationDesugaring(config);
  config = withDynamicHotelPricePinPatch(config);
  return config;
};
