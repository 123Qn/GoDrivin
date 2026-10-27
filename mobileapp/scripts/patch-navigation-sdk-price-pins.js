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
  private static final String GODRIVIN_HOTEL_BOOKED_PREFIX = "godrivin-hotel-booked://";
  private static final String GODRIVIN_ACTIVITY_PREFIX = "godrivin-activity://";
  private static final String GODRIVIN_POI_LABEL_PREFIX = "godrivin-poi-label://";

  private BitmapDescriptor resolveGoDrivinMarkerIcon(String imagePath) {
    if (imagePath != null) {
      if (imagePath.startsWith(GODRIVIN_POI_LABEL_PREFIX)) {
        String labelAndZoom = imagePath.substring(GODRIVIN_POI_LABEL_PREFIX.length());
        int separator = labelAndZoom.indexOf('/');
        int zoom = separator > 0 ? Integer.parseInt(labelAndZoom.substring(0, separator)) : 12;
        String label = Uri.decode(separator > 0 ? labelAndZoom.substring(separator + 1) : labelAndZoom);
        return BitmapDescriptorFactory.fromBitmap(createGoDrivinPoiLabelBitmap(label, zoom));
      }
      if (imagePath.startsWith(GODRIVIN_HOTEL_PRICE_PREFIX)) {
        return BitmapDescriptorFactory.fromBitmap(
            createGoDrivinMarkerBitmap(imagePath.substring(GODRIVIN_HOTEL_PRICE_PREFIX.length()), false, false));
      }
      if (imagePath.startsWith(GODRIVIN_HOTEL_BOOKED_PREFIX)) {
        return BitmapDescriptorFactory.fromBitmap(
            createGoDrivinMarkerBitmap(imagePath.substring(GODRIVIN_HOTEL_BOOKED_PREFIX.length()), true, false));
      }
      if (imagePath.startsWith(GODRIVIN_ACTIVITY_PREFIX)) {
        return BitmapDescriptorFactory.fromBitmap(
            createGoDrivinMarkerBitmap(imagePath.substring(GODRIVIN_ACTIVITY_PREFIX.length()), false, true));
      }
    }
    return BitmapDescriptorFactory.fromAsset(imagePath);
  }

  private Bitmap createGoDrivinPoiLabelBitmap(String label, int zoom) {
    Activity activity = activitySupplier != null ? activitySupplier.get() : null;
    float density = activity != null ? activity.getResources().getDisplayMetrics().density : 1.0f;
    float scale = Math.max(0.65f, Math.min(1.8f, (float)Math.pow(1.15, zoom - 12)));
    float maxWidth = 180.0f * density * scale;
    float borderWidth = Math.max(1.0f, density * scale);
    float horizontalPadding = 3.0f * density * scale;
    float verticalPadding = 1.0f * density * scale;
    Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    textPaint.setColor(Color.rgb(18, 54, 93));
    textPaint.setTextAlign(Paint.Align.CENTER);
    textPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
    textPaint.setTextSize(10.0f * density * scale);
    String text = label == null ? "" : label.trim();
    float maxTextWidth = maxWidth - 2 * (borderWidth + horizontalPadding);
    if (textPaint.measureText(text) > maxTextWidth) {
      while (!text.isEmpty() && textPaint.measureText(text + "…") > maxTextWidth) {
        text = text.substring(0, text.length() - 1);
      }
      text += "…";
    }
    Paint.FontMetrics metrics = textPaint.getFontMetrics();
    int width = Math.max(1, (int)Math.ceil(textPaint.measureText(text) +
        2 * (borderWidth + horizontalPadding)));
    int height = Math.max(1, (int)Math.ceil(metrics.descent - metrics.ascent +
        2 * (borderWidth + verticalPadding)));
    Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(bitmap);
    float cornerRadius = 2.0f * density * scale;
    RectF bounds = new RectF(borderWidth / 2, borderWidth / 2,
        width - borderWidth / 2, height - borderWidth / 2);
    Paint background = new Paint(Paint.ANTI_ALIAS_FLAG);
    background.setColor(Color.WHITE);
    canvas.drawRoundRect(bounds, cornerRadius, cornerRadius, background);
    Paint border = new Paint(Paint.ANTI_ALIAS_FLAG);
    border.setColor(Color.rgb(18, 54, 93));
    border.setStyle(Paint.Style.STROKE);
    border.setStrokeWidth(borderWidth);
    canvas.drawRoundRect(bounds, cornerRadius, cornerRadius, border);
    float baseline = height / 2.0f - (metrics.ascent + metrics.descent) / 2.0f;
    canvas.drawText(text, width / 2.0f, baseline, textPaint);
    return bitmap;
  }

  /** Compact GoDrivin pins: house + rate, booked house/check + rate, or Ferris wheel + demo price. */
  private Bitmap createGoDrivinMarkerBitmap(String encodedRate, boolean booked, boolean activityMarker) {
    Activity activity = activitySupplier != null ? activitySupplier.get() : null;
    float density = activity != null ? activity.getResources().getDisplayMetrics().density : 1.0f;

    String rateText = "–";
    if (encodedRate != null && !encodedRate.isEmpty() && !"NA".equalsIgnoreCase(encodedRate)) {
      int separator = encodedRate.indexOf(':');
      if (separator > 0) {
        String currency = encodedRate.substring(0, separator).replaceAll("[^A-Za-z]", "")
            .toUpperCase(java.util.Locale.ROOT);
        String amount = encodedRate.substring(separator + 1).replaceAll("[^0-9]", "");
        if (!amount.isEmpty()) {
          boolean dollar = "AUD".equals(currency) || "NZD".equals(currency)
              || "USD".equals(currency) || "CAD".equals(currency);
          rateText = dollar ? "$" + amount : currency + " " + amount;
        }
      }
    }

    final int navyColor = Color.rgb(18, 54, 93);    // #12365D
    final int yellowColor = Color.rgb(255, 189, 0); // #FFBD00
    Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    textPaint.setColor(booked ? yellowColor : navyColor);
    textPaint.setTextAlign(Paint.Align.CENTER);
    textPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
    textPaint.setTextSize((rateText.length() > 7 ? 10.0f : 13.0f) * density);

    float widthDp = Math.max(72.0f, Math.min(120.0f,
        37.0f + textPaint.measureText(rateText) / density + (booked ? 15.0f : 0.0f)));
    int width = Math.round(widthDp * density);
    int bubbleHeight = Math.round(32.0f * density);
    int pointerHeight = Math.round(8.0f * density);
    Bitmap bitmap = Bitmap.createBitmap(
        Math.max(1, width), bubbleHeight + pointerHeight, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(bitmap);

    Paint background = new Paint(Paint.ANTI_ALIAS_FLAG);
    background.setColor(booked ? navyColor : yellowColor);
    float r = 8.0f * density;
    canvas.drawRoundRect(new RectF(0, 0, width, bubbleHeight), r, r, background);
    Path pointer = new Path();
    pointer.moveTo(width / 2.0f - 5 * density, bubbleHeight - density);
    pointer.lineTo(width / 2.0f + 5 * density, bubbleHeight - density);
    pointer.lineTo(width / 2.0f, bubbleHeight + pointerHeight);
    pointer.close();
    canvas.drawPath(pointer, background);

    Paint foreground = new Paint(Paint.ANTI_ALIAS_FLAG);
    foreground.setColor(booked ? yellowColor : navyColor);
    foreground.setStyle(Paint.Style.FILL);
    if (activityMarker) {
      // Ferris wheel: circular rim, spokes, passenger cabins and support legs.
      float cx = 18.0f * density, cy = 14.0f * density, radius = 8.0f * density;
      foreground.setStyle(Paint.Style.STROKE);
      foreground.setStrokeWidth(1.5f * density);
      canvas.drawCircle(cx, cy, radius, foreground);
      for (int i = 0; i < 8; i++) {
        double angle = i * Math.PI / 4.0;
        float x = cx + (float)Math.cos(angle) * radius;
        float y = cy + (float)Math.sin(angle) * radius;
        canvas.drawLine(cx, cy, x, y, foreground);
        foreground.setStyle(Paint.Style.FILL);
        canvas.drawCircle(x, y, 1.8f * density, foreground);
        foreground.setStyle(Paint.Style.STROKE);
      }
      canvas.drawLine(cx, cy, 11.0f * density, 29.0f * density, foreground);
      canvas.drawLine(cx, cy, 25.0f * density, 29.0f * density, foreground);
      foreground.setStyle(Paint.Style.FILL);
    } else {
      // Filled house icon.
      Path roof = new Path();
      roof.moveTo(7.0f * density, 16.0f * density);
      roof.lineTo(18.0f * density, 6.0f * density);
      roof.lineTo(29.0f * density, 16.0f * density);
      roof.close();
      canvas.drawPath(roof, foreground);
      canvas.drawRect(10.0f * density, 15.0f * density,
          26.0f * density, 26.0f * density, foreground);
      Paint door = new Paint(Paint.ANTI_ALIAS_FLAG);
      door.setColor(booked ? navyColor : yellowColor);
      canvas.drawRect(16.0f * density, 19.0f * density,
          20.0f * density, 26.0f * density, door);
      if (booked) {
        // Confirmed-booking tick; distinct from the normal yellow hotel marker.
        foreground.setStyle(Paint.Style.STROKE);
        foreground.setStrokeWidth(2.0f * density);
        foreground.setStrokeCap(Paint.Cap.ROUND);
        Path check = new Path();
        float right = width - 5.0f * density;
        check.moveTo(right - 11.0f * density, 14.0f * density);
        check.lineTo(right - 7.0f * density, 18.0f * density);
        check.lineTo(right, 10.0f * density);
        canvas.drawPath(check, foreground);
      }
    }

    float textLeft = 37.0f * density;
    float textRight = width - (booked ? 18.0f : 3.0f) * density;
    Paint.FontMetrics metrics = textPaint.getFontMetrics();
    float baseline = bubbleHeight / 2.0f - (metrics.ascent + metrics.descent) / 2.0f;
    canvas.drawText(rateText, (textLeft + textRight) / 2.0f, baseline, textPaint);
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
    'android.net.Uri',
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
  console.log('[GoDrivin] Android hotel markers now use compact house/activity/booked icons + rate.');
}

if (require.main === module) {
  patchNavigationSdkPricePins(process.cwd());
}

module.exports = { patchNavigationSdkPricePins };
