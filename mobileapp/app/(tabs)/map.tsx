import { WebView } from 'react-native-webview';

export default function Map() {
  return (
    // I just put for test flow remove it if needed 
    <WebView
      source={{
        html: `<iframe width="100%" height="100%" style="border:0" src="https://maps.google.com/maps?q=Australia&z=6&output=embed"></iframe>`,
      }}
    />
  );
}