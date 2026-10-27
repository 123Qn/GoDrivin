const fs = require('fs');
const path = require('path');

const START = '// GODRIVIN_POI_LABEL_MARKER_START';
const END = '// GODRIVIN_POI_LABEL_MARKER_END';

function patchNavigationSdkPoiLabels(projectRoot = process.cwd()) {
  const target = path.join(
    projectRoot,
    'node_modules',
    '@googlemaps',
    'react-native-navigation-sdk',
    'ios',
    'react-native-navigation-sdk',
    'NavViewModule.mm',
  );
  if (!fs.existsSync(target)) {
    throw new Error(`[GoDrivin] Navigation SDK iOS source not found at ${target}. Run npm install first.`);
  }

  let source = fs.readFileSync(target, 'utf8');
  const alreadyPatched = source.includes(START);
  if (alreadyPatched && !source.includes(END)) {
    throw new Error('[GoDrivin] Incomplete previous iOS POI marker patch; restore SDK source first.');
  }

  const helper = `${START}
static UIImage *GoDrivinPOILabelImage(NSString *imagePath) {
  static NSString * const prefix = @"godrivin-poi-label://";
  if (![imagePath hasPrefix:prefix]) {
    return [UIImage imageNamed:imagePath];
  }

  NSString *labelAndZoom = [imagePath substringFromIndex:prefix.length];
  NSRange separator = [labelAndZoom rangeOfString:@"/"];
  CGFloat zoom = separator.location == NSNotFound
      ? 12.0
      : [[labelAndZoom substringToIndex:separator.location] doubleValue];
  NSString *encodedLabel = separator.location == NSNotFound
      ? labelAndZoom
      : [labelAndZoom substringFromIndex:separator.location + 1];
  NSString *label = [encodedLabel stringByRemovingPercentEncoding];
  if (!label) {
    label = @"";
  }
  CGFloat scale = MAX(0.65, MIN(1.8, pow(1.15, zoom - 12.0)));
  UIFont *font = [UIFont boldSystemFontOfSize:10.0 * scale];
  NSDictionary *attributes = @{ NSFontAttributeName: font, NSForegroundColorAttributeName: [UIColor colorWithRed:18.0 / 255.0 green:54.0 / 255.0 blue:93.0 / 255.0 alpha:1.0] };
  CGFloat borderWidth = MAX(1.0, scale);
  CGFloat horizontalPadding = 3.0 * scale;
  CGFloat verticalPadding = 1.0 * scale;
  CGFloat maxTextWidth = 180.0 * scale - 2.0 * (borderWidth + horizontalPadding);
  CGSize measured = [label sizeWithAttributes:attributes];
  if (measured.width > maxTextWidth) {
    NSMutableString *shortLabel = [label mutableCopy];
    while (shortLabel.length > 1 && [[shortLabel stringByAppendingString:@"…"] sizeWithAttributes:attributes].width > maxTextWidth) {
      [shortLabel deleteCharactersInRange:NSMakeRange(shortLabel.length - 1, 1)];
    }
    label = [shortLabel stringByAppendingString:@"…"];
  }

  CGSize textSize = [label sizeWithAttributes:attributes];
  CGSize size = CGSizeMake(MAX(1.0, ceil(textSize.width + 2.0 * (borderWidth + horizontalPadding))),
      MAX(1.0, ceil(textSize.height + 2.0 * (borderWidth + verticalPadding))));
  UIGraphicsBeginImageContextWithOptions(size, NO, 0.0);
  CGRect borderRect = CGRectMake(borderWidth / 2.0, borderWidth / 2.0,
      size.width - borderWidth, size.height - borderWidth);
  CGFloat cornerRadius = 2.0 * scale;
  UIBezierPath *box = [UIBezierPath bezierPathWithRoundedRect:borderRect cornerRadius:cornerRadius];
  [[UIColor whiteColor] setFill];
  [box fill];
  [[UIColor colorWithRed:18.0 / 255.0 green:54.0 / 255.0 blue:93.0 / 255.0 alpha:1.0] setStroke];
  box.lineWidth = borderWidth;
  [box stroke];
  CGRect textRect = CGRectMake(borderWidth + horizontalPadding, borderWidth + verticalPadding,
      size.width - 2.0 * (borderWidth + horizontalPadding),
      size.height - 2.0 * (borderWidth + verticalPadding));
  [label drawInRect:textRect withAttributes:attributes];
  UIImage *image = UIGraphicsGetImageFromCurrentImageContext();
  UIGraphicsEndImageContext();
  return image;
}
${END}`;

  const importAnchor = '#import "NavViewModule.h"\n';
  const namespaceAnchor = 'using namespace JS::NativeNavViewModule;\n';
  if (!source.includes(importAnchor) || !source.includes(namespaceAnchor)) {
    throw new Error('[GoDrivin] Unexpected iOS SDK source: NavViewModule import not found.');
  }
  if (!source.includes('#import <UIKit/UIKit.h>')) {
    source = source.replace(importAnchor, `${importAnchor}#import <UIKit/UIKit.h>\n`);
  }

  const markerIconLine = 'icon = [UIImage imageNamed:imgPath];';
  const patchedIconLine = 'icon = GoDrivinPOILabelImage(imgPath);';
  const originalCalls = source.split(markerIconLine).length - 1;
  const patchedCalls = source.split(patchedIconLine).length - 1;
  if (!alreadyPatched) {
    if (originalCalls !== 1 || patchedCalls !== 0) {
      throw new Error(`[GoDrivin] Unexpected iOS marker image call sites: ${originalCalls} original / ${patchedCalls} patched.`);
    }
    source = source.replace(markerIconLine, patchedIconLine);
    source = source.replace(namespaceAnchor, `${namespaceAnchor}\n${helper}\n`);
  } else if (patchedCalls !== 1 || !source.includes(END)) {
    throw new Error('[GoDrivin] Unexpected existing iOS POI marker patch format.');
  } else {
    const helperBlock = new RegExp(`${START}[\\s\\S]*?${END}`);
    if (!helperBlock.test(source)) {
      throw new Error('[GoDrivin] Existing iOS POI marker helper was not found.');
    }
    source = source.replace(helperBlock, helper);
  }

  fs.writeFileSync(target, source, 'utf8');
  console.log('[GoDrivin] iOS RouteAPI stop markers now render as POI labels.');
}

if (require.main === module) {
  patchNavigationSdkPoiLabels(process.cwd());
}

module.exports = { patchNavigationSdkPoiLabels };
