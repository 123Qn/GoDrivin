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

  // Already patched.
  if (source.includes(START)) {
    console.log('[GoDrivin] Navigation SDK dynamic HOTEL price renderer already patched');
    return;
  }

  // Android graphics imports.
  const importAnchor = 'import android.app.Activity;\n';
  if (!source.includes(importAnchor)) {
    throw new Error('[GoDrivin] Unexpected Navigation SDK source: Activity import not found.');
  }

  source = source.replace(
    importAnchor,
    importAnchor +
      'import android.graphics.Bitmap;\n' +
      'import android.graphics.Canvas;\n' +
      'import android.graphics.Color;\n' +
      'import android.graphics.Paint;\n' +
      'import android.graphics.Path;\n' +
      'import android.graphics.RectF;\n' +
      'import android.graphics.Typeface;\n',
  );

  const methodAnchor = '  public Marker addMarker(Map<String, Object> optionsMap) {\n';
  if (!source.includes(methodAnchor)) {
    throw new Error('[GoDrivin] Unexpected Navigation SDK source: addMarker method not found.');
  }

  const helper = `  ${START}
  private static final String GODRIVIN_HOTEL_PRICE_PREFIX = "godrivin-hotel-price://";

  /**
   * Resolve the normal Navigation SDK asset path, or generate a GoDrivin HOTEL
   * price marker directly as an Android Bitmap.
   *
   * This avoids BitmapDescriptorFactory.fromAsset() for dynamic hotel prices.
   */
  private BitmapDescriptor resolveGoDrivinMarkerIcon(String imagePath) {
    if (imagePath != null && imagePath.startsWith(GODRIVIN_HOTEL_PRICE_PREFIX)) {
      String priceValue = imagePath.substring(GODRIVIN_HOTEL_PRICE_PREFIX.length());
      Bitmap bitmap = createGoDrivinHotelPriceBitmap(priceValue);
      return BitmapDescriptorFactory.fromBitmap(bitmap);
    }

    return BitmapDescriptorFactory.fromAsset(imagePath);
  }

  private Bitmap createGoDrivinHotelPriceBitmap(String priceValue) {
    Activity activity = activitySupplier != null ? activitySupplier.get() : null;
    float density =
        activity != null
            ? activity.getResources().getDisplayMetrics().density
            : 1.0f;

    // Screen-size target in dp. Bitmap is rendered in physical pixels for sharp text.
    final float widthDp = 140.0f;
    final float bubbleHeightDp = 58.0f;
    final float pointerHeightDp = 11.0f;
    final float totalHeightDp = bubbleHeightDp + pointerHeightDp;

    int width = Math.max(1, Math.round(widthDp * density));
    int bubbleHeight = Math.max(1, Math.round(bubbleHeightDp * density));
    int pointerHeight = Math.max(1, Math.round(pointerHeightDp * density));
    int totalHeight = Math.max(1, Math.round(totalHeightDp * density));

    Bitmap bitmap = Bitmap.createBitmap(width, totalHeight, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(bitmap);

    // GoDrivin yellow bubble.
    Paint background = new Paint(Paint.ANTI_ALIAS_FLAG);
    background.setColor(Color.rgb(255, 189, 0));

    float radius = 13.0f * density;
    RectF rect = new RectF(0, 0, width, bubbleHeight);
    canvas.drawRoundRect(rect, radius, radius, background);

    // Bottom pointer.
    float centreX = width / 2.0f;
    float halfPointer = 8.0f * density;
    Path pointer = new Path();
    pointer.moveTo(centreX - halfPointer, bubbleHeight - 1);
    pointer.lineTo(centreX + halfPointer, bubbleHeight - 1);
    pointer.lineTo(centreX, bubbleHeight + pointerHeight);
    pointer.close();
    canvas.drawPath(pointer, background);

    // GoDrivin navy text.
    Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    text.setColor(Color.rgb(18, 54, 93));
    text.setTextAlign(Paint.Align.CENTER);
    text.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));

    // HOTEL row.
    text.setTextSize(14.0f * density);
    Paint.FontMetrics hotelMetrics = text.getFontMetrics();
    float hotelCentreY = 18.5f * density;
    float hotelBaseline =
        hotelCentreY - (hotelMetrics.ascent + hotelMetrics.descent) / 2.0f;
    canvas.drawText("HOTEL", centreX, hotelBaseline, text);

    // Hotelbeds availability prices can be AUD, EUR, GBP, USD etc.
    // Never label an arbitrary Hotelbeds currency as dollars.
    String priceText = "N/A";
    if (priceValue != null && !priceValue.isEmpty() && !"NA".equalsIgnoreCase(priceValue)) {
      int separator = priceValue.indexOf(':');
      if (separator > 0) {
        String currency = priceValue.substring(0, separator).replaceAll("[^A-Z]", "");
        String amount = priceValue.substring(separator + 1).replaceAll("[^0-9]", "");
        if (!amount.isEmpty()) priceText = currency + " " + amount;
      } else {
        priceText = "$" + priceValue; // Legacy image paths, preserved for compatibility.
      }
    }

    text.setTextSize(16.0f * density);
    Paint.FontMetrics priceMetrics = text.getFontMetrics();
    float priceCentreY = 42.0f * density;
    float priceBaseline =
        priceCentreY - (priceMetrics.ascent + priceMetrics.descent) / 2.0f;
    canvas.drawText(priceText, centreX, priceBaseline, text);

    return bitmap;
  }
  ${END}

`;

  source = source.replace(methodAnchor, helper + methodAnchor);

  // Use the dynamic resolver in both createMarker and updateMarker.
  const oldLine = 'BitmapDescriptor icon = BitmapDescriptorFactory.fromAsset(imagePath);';
  const occurrences = source.split(oldLine).length - 1;
  if (occurrences !== 2) {
    throw new Error(
      `[GoDrivin] Expected exactly 2 BitmapDescriptorFactory.fromAsset marker calls, found ${occurrences}.`,
    );
  }
  source = source.split(oldLine).join(
    'BitmapDescriptor icon = resolveGoDrivinMarkerIcon(imagePath);',
  );

  fs.writeFileSync(target, source, 'utf8');
  console.log('[GoDrivin] Patched Navigation SDK with dynamic HOTEL + database-price Bitmap renderer');
}

if (require.main === module) {
  patchNavigationSdkPricePins(process.cwd());
}

module.exports = { patchNavigationSdkPricePins };
