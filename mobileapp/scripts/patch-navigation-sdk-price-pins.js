/**
 * GoDrivin Android marker renderer for Hotelbeds accommodation.
 *
 * The existing overview and navigation screens both send:
 *   godrivin-hotel-price://AUD:230 (renders as $230)
 *   godrivin-hotel-price://NA
 *
 * This patch converts those identifiers into a native Android Bitmap with
 * the GoDrivin yellow/navy palette, a SMALL HOUSE icon and $ rate (or N/A).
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

    String rateText = "–";
    if (rate != null && !rate.isEmpty() && !"NA".equalsIgnoreCase(rate)) {
      int separator = rate.indexOf(':');
      if (separator > 0) {
        String currency = rate.substring(0, separator).replaceAll("[^A-Za-z]", "")
            .toUpperCase(java.util.Locale.ROOT);
        String amount = rate.substring(separator + 1).replaceAll("[^0-9]", "");
        // Dollar sign only for genuine dollar-denominated prices. Currency stays
        // available in the hotel's detail screen for clarity.
        if (!amount.isEmpty() && ("AUD".equals(currency) || "USD".equals(currency)
            || "NZD".equals(currency) || "CAD".equals(currency))) {
          rateText = "$" + amount;
        }
      }
    }

    // Compact 34dp bubble + 6dp pointer (previously 56dp + 10dp).
    Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    textPaint.setColor(Color.rgb(18, 54, 93));
    textPaint.setTextAlign(Paint.Align.CENTER);
    textPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
    textPaint.setTextSize(12.0f * density);

    float widthDp = Math.min(102.0f,
        Math.max(72.0f, textPaint.measureText(rateText) / density + 39.0f));
    int width = Math.max(1, Math.round(widthDp * density));
    int bubbleHeight = Math.max(1, Math.round(34.0f * density));
    int pointerHeight = Math.max(1, Math.round(6.0f * density));
    Bitmap bitmap = Bitmap.createBitmap(
        width, bubbleHeight + pointerHeight, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(bitmap);

    Paint yellow = new Paint(Paint.ANTI_ALIAS_FLAG);
    yellow.setColor(Color.rgb(255, 189, 0)); // GoDrivin yellow
    RectF bubble = new RectF(0, 0, width, bubbleHeight);
    canvas.drawRoundRect(bubble, 8.0f * density, 8.0f * density, yellow);

    Path pointer = new Path();
    float centreX = width / 2.0f;
    pointer.moveTo(centreX - 5.0f * density, bubbleHeight - 1.0f * density);
    pointer.lineTo(centreX + 5.0f * density, bubbleHeight - 1.0f * density);
    pointer.lineTo(centreX, bubbleHeight + pointerHeight);
    pointer.close();
    canvas.drawPath(pointer, yellow);

    Paint navy = new Paint(Paint.ANTI_ALIAS_FLAG);
    navy.setColor(Color.rgb(18, 54, 93)); // GoDrivin navy
    Path roof = new Path();
    roof.moveTo(7.0f * density, 17.0f * density);
    roof.lineTo(16.0f * density, 8.0f * density);
    roof.lineTo(25.0f * density, 17.0f * density);
    roof.close();
    canvas.drawPath(roof, navy);
    canvas.drawRoundRect(new RectF(10.0f * density, 16.0f * density,
        22.0f * density, 27.0f * density),
        1.0f * density, 1.0f * density, navy);
    canvas.drawRect(14.0f * density, 21.0f * density,
        18.0f * density, 27.0f * density, yellow);

    float labelCentreX = (31.0f * density + width) / 2.0f;
    Paint.FontMetrics fm = textPaint.getFontMetrics();
    float baseline = bubbleHeight / 2.0f - (fm.ascent + fm.descent) / 2.0f;
    canvas.drawText(rateText, labelCentreX, baseline, textPaint);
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
  console.log('[GoDrivin] Android markers: compact GoDrivin house + dollar rate.');
}

if (require.main === module) {
  patchNavigationSdkPricePins(process.cwd());
}

module.exports = { patchNavigationSdkPricePins };
