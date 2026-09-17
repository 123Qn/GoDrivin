
# Front End Enviroment Setup and Run Server for specific cases #

# Important Note
## Map Data & Attribution
The interactive NSW region maps (Adventure feature) use real geographic
boundary data, not hand-drawn shapes. Source and licensing:

- **Boundary data**: Australian Bureau of Statistics (ABS), ASGS Edition 3
  (Local Government Areas, 2023), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Downloaded via**: [magda-io/magda-regions](https://github.com/magda-io/magda-regions)
  (`LGA_2023.ndjson`), licensed under
  [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0).
- Regions were grouped to match the official
  [Destination NSW tourism regions](https://www.visitnsw.com/), then
  simplified and converted to SVG paths for mobile rendering.
- See `data/nswTourismRegions.ts` for the generated path data and
  full attribution comment.

**Required when shipping this app**: include a short credit somewhere
in the app (e.g. an "About" screen or settings footer), for example:

> Map boundary data © Australian Bureau of Statistics,
> licensed under CC BY 4.0.

Both licenses permit commercial use and redistribution — attribution is
the only requirement. No permission or fee is needed.

## Get started
## Please Note: Just test on Android/IOS dont select WEB otherwise it may broken cause web UI isnot set properly

## General Case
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

## Real Android devices - Windows connection case

### Must be connect to same LAN 

### If your app can not listen to server (hostpot sharing may missing connection)
   -connect phone and Windows via usb cable 

 ```bash
    adb reverse tcp:8000 tcp:8000 
 ```
   -to force phone listen to Windows local

   -Modify .env manualy to 192.0.0.1:8000( or what ever your localhost is)
  ```bash
    npx expo run android 
 ```
   -to start not npm run android(this will run detect ip script and wiped your env setup before so it not work)

## Note for .ENV file
### Auto generate ip and write in .env
This project calls a local Django backend during development. 
Since `localhost`/`10.0.2.2` only work for simulators/emulators (not real devices), we auto-detect your machine's LAN IP and write it to `.env` as `EXPO_PUBLIC_API_URL` every time you run `npm run android`, `npm run ios`, or `npm start`.

You don't need to edit `.env` by hand — `scripts/detect-ip.js` runs automatically (via `pre*` npm hooks) and picks your real Wi-Fi/Ethernet IP, skipping virtual adapters (VMware, VirtualBox, etc.).

### If script not run probally 
If detection picks the wrong IP (e.g. multiple network adapters), edit the `preferredNames`/`excludedKeywords` lists in `scripts/detect-ip.js`,
or just set `EXPO_PUBLIC_API_URL` manually in `.env`and run npx expo run android (or IOS)