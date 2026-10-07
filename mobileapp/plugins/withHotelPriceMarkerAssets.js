const {
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const DESUGAR_DEPENDENCY =
  "coreLibraryDesugaring 'com.android.tools:desugar_jdk_libs_nio:2.0.4'";

/**
 * GoDrivin Android native setup for the Google Navigation SDK + dynamic
 * database-backed hotel price markers.
 *
 * 1. Enables core-library desugaring required by
 *    @googlemaps/react-native-navigation-sdk 0.16.3 / Navigation SDK 7.6.1.
 * 2. Ensures Jetifier remains enabled for AndroidX compatibility.
 * 3. Copies hotel-price-marker layers into Android packaged assets on every
 *    Expo prebuild so `npx expo prebuild --clean` is safe.
 */
module.exports = function withHotelPriceMarkerAssets(config) {
  config = withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    // Enable core library desugaring in the app module's compileOptions block.
    if (!contents.includes('coreLibraryDesugaringEnabled true')) {
      if (/compileOptions\s*\{/.test(contents)) {
        contents = contents.replace(
          /compileOptions\s*\{/,
          (match) => `${match}\n        coreLibraryDesugaringEnabled true`,
        );
      } else {
        contents = contents.replace(
          /android\s*\{/,
          (match) =>
            `${match}\n    compileOptions {\n        coreLibraryDesugaringEnabled true\n        sourceCompatibility JavaVersion.VERSION_17\n        targetCompatibility JavaVersion.VERSION_17\n    }`,
        );
      }
    }

    // Navigation SDK 7.6.1 requires the NIO desugaring library.
    if (!contents.includes('com.android.tools:desugar_jdk_libs_nio')) {
      if (!/dependencies\s*\{/.test(contents)) {
        throw new Error(
          'Could not find dependencies block in android/app/build.gradle',
        );
      }

      contents = contents.replace(
        /dependencies\s*\{/,
        (match) => `${match}\n    ${DESUGAR_DEPENDENCY}`,
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  config = withGradleProperties(config, (modConfig) => {
    const alreadySet = modConfig.modResults.some(
      (item) => item.type === 'property' && item.key === 'android.enableJetifier',
    );

    if (!alreadySet) {
      modConfig.modResults.push({
        type: 'property',
        key: 'android.enableJetifier',
        value: 'true',
      });
    }

    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const androidRoot = modConfig.modRequest.platformProjectRoot;

      const source = path.join(projectRoot, 'assets', 'hotel-price-marker');
      const destination = path.join(
        androidRoot,
        'app',
        'src',
        'main',
        'assets',
        'hotel-price-marker',
      );

      if (!fs.existsSync(source)) {
        throw new Error(`Hotel price marker source assets are missing: ${source}`);
      }

      fs.rmSync(destination, { recursive: true, force: true });
      fs.mkdirSync(destination, { recursive: true });
      fs.cpSync(source, destination, { recursive: true });

      console.log('[GoDrivin] Copied database hotel price marker assets');
      console.log('[GoDrivin] Enabled Navigation SDK core library desugaring');
      return modConfig;
    },
  ]);

  return config;
};
