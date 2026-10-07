const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * The Google Navigation RN SDK's MarkerOptions.imgPath reads Android bundled
 * assets. Keep the source marker layers in the Expo project and copy them into
 * android/app/src/main/assets on every prebuild so `prebuild --clean` is safe.
 */
module.exports = function withHotelPriceMarkerAssets(config) {
  return withDangerousMod(config, [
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

      console.log('Copied dynamic hotel price marker layers into Android assets.');
      return modConfig;
    },
  ]);
};
