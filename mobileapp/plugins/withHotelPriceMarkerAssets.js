const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Google Navigation RN SDK 0.16.3 resolves MarkerOptions.imgPath on Android with
 * BitmapDescriptorFactory.fromAsset(imgPath).
 *
 * Google's own sample places circle.png directly in:
 *   android/app/src/main/assets/circle.png
 * and passes:
 *   imgPath: 'circle.png'
 *
 * To match that behavior exactly, this plugin FLATTENS the GoDrivin marker
 * layers into android/app/src/main/assets using unique file names.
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
      );

      if (!fs.existsSync(source)) {
        throw new Error(`Hotel price marker source assets are missing: ${source}`);
      }

      fs.mkdirSync(destination, { recursive: true });

      // Remove old flattened marker assets from earlier prebuilds.
      for (const file of fs.readdirSync(destination)) {
        if (file.startsWith('godrivin_hotel_price_') && file.endsWith('.png')) {
          fs.rmSync(path.join(destination, file), { force: true });
        }
      }

      for (const file of fs.readdirSync(source)) {
        if (!file.endsWith('.png')) continue;

        let targetName;
        if (file === 'base.png') {
          targetName = 'godrivin_hotel_price_base.png';
        } else if (file === 'na.png') {
          targetName = 'godrivin_hotel_price_na.png';
        } else {
          targetName =
            'godrivin_hotel_price_' +
            file.replace(/-/g, '_');
        }

        fs.copyFileSync(
          path.join(source, file),
          path.join(destination, targetName),
        );
      }

      console.log(
        '[GoDrivin] Copied HOTEL + price bitmaps into Android root assets',
      );

      return modConfig;
    },
  ]);
};
