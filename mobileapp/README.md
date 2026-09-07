
## Get started
## Please Note: Just test on Android/IOS dont select WEB otherwise it may broken cause web UI is it set properly
1. Install dependencies

```bash
   npm install
```

2. Start the Django backend (in a separate terminal, from the `backend/` folder)

```bash
   python manage.py runserver 0.0.0.0:8000
```

   ⚠️ Always use `0.0.0.0:8000`, not the default `runserver` (which only listens on `127.0.0.1`) — otherwise the mobile app can't reach it from a real device.

3. Start the app

```bash
   npm run android   # for Android (physical device or emulator)
   npm run ios       # for iOS
```

   ⚠️ Always use these `npm run` commands, not `npx expo run:android` directly — they automatically detect your machine's local IP and write it to `.env` before building (see below).



## SHA-1 key we will use difference key for each dev now share key will use later
cd android
./gradlew signingReport

And open google credential add new android
--package name: com.godrivin.app
--sha-1: new key from above


## API URL & local IP (`.env`)
This project calls a local Django backend during development. Since `localhost`/`10.0.2.2` only work for simulators/emulators (not real devices), we auto-detect your machine's LAN IP and write it to `.env` as `EXPO_PUBLIC_API_URL` every time you run `npm run android`, `npm run ios`, or `npm start`.

You don't need to edit `.env` by hand — `scripts/detect-ip.js` runs automatically (via `pre*` npm hooks) and picks your real Wi-Fi/Ethernet IP, skipping virtual adapters (VMware, VirtualBox, etc.).

If detection picks the wrong IP (e.g. multiple network adapters), edit the `preferredNames`/`excludedKeywords` lists in `scripts/detect-ip.js`, or just set `EXPO_PUBLIC_API_URL` manually in `.env`: