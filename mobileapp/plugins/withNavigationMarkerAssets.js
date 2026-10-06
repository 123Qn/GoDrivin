const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Copies GoDrivin navigation marker PNGs into Android's packaged assets folder.
 * The Navigation SDK's MarkerOptions.imgPath reads images from native assets.
 */
module.exports = function withNavigationMarkerAssets(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const androidRoot = config.modRequest.platformProjectRoot;

      const sourceDir = path.join(projectRoot, 'assets', 'navigation-markers');
      const destinationDir = path.join(
        androidRoot,
        'app',
        'src',
        'main',
        'assets',
        'navigation-markers',
      );

      if (!fs.existsSync(sourceDir)) {
        throw new Error(`Navigation marker source folder was not found: ${sourceDir}`);
      }

      fs.mkdirSync(destinationDir, { recursive: true });

      for (const fileName of fs.readdirSync(sourceDir)) {
        if (!fileName.toLowerCase().endsWith('.png')) continue;
        fs.copyFileSync(
          path.join(sourceDir, fileName),
          path.join(destinationDir, fileName),
        );
      }

      console.log('[GoDrivin] Copied custom navigation marker assets');
      return config;
    },
  ]);
};
