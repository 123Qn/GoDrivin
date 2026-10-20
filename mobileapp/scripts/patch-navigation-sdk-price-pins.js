/**
 * GoDrivin Android marker renderer for Hotelbeds accommodation.
 *
 * The existing overview and navigation screens both send:
 *   godrivin-hotel-price://AUD:230
 *   godrivin-hotel-price://NA
 *
 * This patch converts those identifiers into a native Android Bitmap with
 * the GoDrivin yellow/navy palette, a HOUSE icon and an actual rate (or N/A).
 * It supports an SDK not yet patched AND upgrading the previous HOTEL/price
 * renderer already installed in node_modules.
 */
const fs = require('fs');
const path = require('path');

const START = '// GODRIVIN_DYNAMIC_PRICE_MARKER_START';
const END = '// GODRIVIN_DYNAMIC_PRICE_MARKER_END';

function patchNavigationSdkPricePins(projectRoot = process.cwd()) {
  const target = path.join(
    projectRoot,
    'node_modules',
    '@googlemaps',
    'react-native-navigation-sdk',
    'android',
    'src',
    'main',
    'java',
    'com',
    'google',
    'android',
    'react',
    'navsdk',
    'MapViewController.java',
  );

  if (!fs.existsSync(target)) {
    throw new Error(
      `[GoDrivin] Navigation SDK MapViewController.java not found at ${target}. Run npm install first.`,
    );
  }

  let source = fs.readFileSync(target, 'utf8');
  const wasPatched = source.includes(START);
  if (wasPatched && !source.includes(END)) {
    throw new Error('[GoDrivin] Incomplete previous marker patch; restore SDK source first.');
  }

  // The app already passes real Hotelbeds rate/currency into this identifier.
  // It is deliberately kept unchanged to avoid breaking the overview/nav screens.
  const helper = `  ${START}
  private static final String GODRIVIN_HOTEL_PRICE_PREFIX = "godrivin-hotel-price://";

  private BitmapDescriptor resolveGoDrivinMarkerIcon(String imagePath) {
    if (imagePath != null && imagePath.startsWith(GODRIVIN_HOTEL_PRICE_PREFIX)) {
      String rate = imagePath.substring(GODRIVIN_HOTEL_PRICE_PREFIX.length());
      return BitmapDescriptorFactory.fromBitmap(createGoDrivinHousePriceBitmap(rate));
    }
    return BitmapDescriptorFactory.fromAsset(imagePath);
  }

  /** Paint a house icon and a REAL rate in GoDrivin yellow/navy. Never invent prices. */
  private Bitmap createGoDrivinHousePriceBitmap(String rate) {
    Activity activity = activitySupplier != null ? activitySupplier.get() : null;
    float density = activity != null
        ? activity.getResources().getDisplayMetrics().density : 1.0f;

    String rateText = "N/A";
    if (rate != null && !rate.isEmpty() && !"NA".equalsIgnoreCase(rate)) {
      int separator = rate.indexOf(':');
      if (separator > 0) {
        String currency = rate.substring(0, separator).replaceAll("[^A-Za-z]", "")
            .toUpperCase(java.util.Locale.ROOT);
        String amount = rate.substring(separator + 1).replaceAll("[^0-9]", "");
        if (!amount.isEmpty()) rateText = currency.isEmpty() ? amount : currency + " " + amount;
      }
    }

    Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    textPaint.setColor(Color.rgb(18, 54, 93));    // GoDrivin navy #12365D
    textPaint.setTextAlign(Paint.Align.CENTER);
    textPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
    textPaint.setTextSize((rateText.length() > 11 ? 13.0f : 15.0f) * density);

    // Fit longer currency/rate strings while leaving fixed space for the house.
    float widthDp = Math.min(220.0f,
        Math.max(118.0f, textPaint.measureText(rateText) / density + 68.0f));
    float bubbleHeightDp = 56.0f;
    float pointerHeightDp = 10.0f;
    int width = Math.max(1, Math.round(widthDp * density));
    int bubbleHeight = Math.max(1, Math.round(bubbleHeightDp * density));
    int pointerHeight = Math.max(1, Math.round(pointerHeightDp * density));
    Bitmap bitmap = Bitmap.createBitmap(
        width, bubbleHeight + pointerHeight, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(bitmap);

    Paint yellow = new Paint(Paint.ANTI_ALIAS_FLAG);
    yellow.setColor(Color.rgb(255, 189, 0));      // GoDrivin yellow #FFBD00
    RectF bubble = new RectF(0, 0, width, bubbleHeight);
    float corner = 13.0f * density;
    canvas.drawRoundRect(bubble, corner, corner, yellow);

    Path pointer = new Path();
    float centreX = width / 2.0f;
    pointer.moveTo(centreX - 8.0f * density, bubbleHeight - 1.0f * density);
    pointer.lineTo(centreX + 8.0f * density, bubbleHeight - 1.0f * density);
    pointer.lineTo(centreX, bubbleHeight + pointerHeight);
    pointer.close();
    canvas.drawPath(pointer, yellow);

    Paint navy = new Paint(Paint.ANTI_ALIAS_FLAG);
    navy.setColor(Color.rgb(18, 54, 93));         // GoDrivin navy #12365D

    // Draw an actual vector HOUSE rather than the text "HOTEL" or a font glyph.
    // Coordinates are in dp and scaled to each Android device's pixel density.
    Path roof = new Path();
    roof.moveTo(12.0f * density, 27.0f * density);
    roof.lineTo(27.0f * density, 13.0f * density);
    roof.lineTo(42.0f * density, 27.0f * density);
    roof.close();
    canvas.drawPath(roof, navy);
    canvas.drawRoundRect(
        new RectF(17.0f * density, 26.0f * density,
            37.0f * density, 43.0f * density),
        1.0f * density, 1.0f * density, navy);
    // Negative-space doorway matches the yellow background.
    canvas.drawRect(
        24.0f * density, 32.0f * density,
        30.0f * density, 43.0f * density, yellow);

    // Centre the real Hotelbeds rate in the area to the right of the house.
    float rateCentreX = (50.0f * density + width) / 2.0f;
    Paint.FontMetrics fm = textPaint.getFontMetrics();
    float rateCentreY = bubbleHeight / 2.0f;
    float baseline = rateCentreY - (fm.ascent + fm.descent) / 2.0f;
    canvas.drawText(rateText, rateCentreX, baseline, textPaint);
    return bitmap;
  }
  ${END}

`;

  // Add only imports not already present (reinstall and repeat runs are safe).
  const importAnchor = 'import android.app.Activity;\n';
  if (!source.includes(importAnchor)) {
    throw new Error('[GoDrivin] Unexpected Navigation SDK source: Activity import not found.');
  }
  const graphicsImports = [
    'android.graphics.Bitmap', 'android.graphics.Canvas',
    'android.graphics.Color', 'android.graphics.Paint',
    'android.graphics.Path', 'android.graphics.RectF',
    'android.graphics.Typeface',
  ];
  const missingImports = graphicsImports
    .filter((name) => !source.includes(`import ${name};`))
    .map((name) => `import ${name};\n`).join('');
  source = source.replace(importAnchor, importAnchor + missingImports);

  if (wasPatched) {
    // Upgrade old HOTEL-text bitmap renderer to HOUSE + price in-place.
    const patchBlock = /  \/\/ GODRIVIN_DYNAMIC_PRICE_MARKER_START[\s\S]*?  \/\/ GODRIVIN_DYNAMIC_PRICE_MARKER_END\r?\n\r?\n/;
    if (!patchBlock.test(source)) {
      throw new Error('[GoDrivin] Unexpected previous marker patch format.');
    }
    source = source.replace(patchBlock, helper);
  } else {
    const methodAnchor = '  public Marker addMarker(Map<String, Object> optionsMap) {\n';
    if (!source.includes(methodAnchor)) {
      throw new Error('[GoDrivin] Unexpected Navigation SDK source: addMarker method not found.');
    }
    source = source.replace(methodAnchor, helper + methodAnchor);
  }

  const oldLine = 'BitmapDescriptor icon = BitmapDescriptorFactory.fromAsset(imagePath);';
  const newLine = 'BitmapDescriptor icon = resolveGoDrivinMarkerIcon(imagePath);';
  const unpatchedCalls = source.split(oldLine).length - 1;
  const patchedCalls = source.split(newLine).length - 1;
  if (unpatchedCalls === 2 && patchedCalls === 0) {
    source = source.split(oldLine).join(newLine);
  } else if (unpatchedCalls !== 0 || patchedCalls !== 2) {
    throw new Error(
      `[GoDrivin] Unexpected SDK marker call sites: ${unpatchedCalls} original / ${patchedCalls} patched.`,
    );
  }

  fs.writeFileSync(target, source, 'utf8');
  console.log('[GoDrivin] Android hotel markers now use GoDrivin house icon + rate.');
}

if (require.main === module) {
  patchNavigationSdkPricePins(process.cwd());
}

module.exports = { patchNavigationSdkPricePins };
