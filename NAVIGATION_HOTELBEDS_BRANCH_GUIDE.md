# Navigation + Hotelbeds Feature Branch Guide

Use this as an isolated feature branch. Do not merge to `main` until the test checklist at the end passes.

## 1. Create the branch

From your normal repository root:

```bash
git checkout main
git pull
git checkout -b feature/navigation-hotelbeds-flow
```

Then copy the contents of `navigation-hotelbeds-feature-drop.zip` over the repository root. The ZIP keeps the existing folder paths, so the files land in `backend/...` and `mobileapp/...` automatically.

Files in the feature drop:

- `backend/.env.example`
- `backend/backend/urls.py`
- `backend/rezdy/views.py`
- `backend/rezdy/hotelbeds.py` (new)
- `mobileapp/app/(tabs)/map.tsx`
- `mobileapp/app/navigationMap.tsx`
- `mobileapp/app/hotelDetail.tsx` (new)
- `mobileapp/app/hotelBooking.tsx` (new)
- `mobileapp/services/adventureStages.ts`
- `mobileapp/services/hotelApi.ts` (new)

## 2. What the navigation change fixes

### Preview polyline

Previously `map.tsx` requested one route from the first POI directly to the last POI. All middle POIs were only markers and were not part of the Google route request.

The updated flow sends:

- first selected POI = route origin
- last selected POI = route destination
- every POI between them = Google Routes intermediate waypoint

The backend `/api/route-polyline/` endpoint now accepts and forwards those intermediates and returns a clear error if Google cannot calculate the route.

### Turn-by-turn navigation

Previously the turn-by-turn screen only sent POI 1 to the Navigation SDK. At each arrival it replaced the SDK destination with the next POI and recalculated again.

The updated screen sends the complete ordered waypoint list to `setDestinations()` once. Every waypoint is a real vehicle stopover. On arrival it uses `continueToNextDestination()` rather than rebuilding the route.

This reduces route resets and makes the preview route and turn-by-turn route use the same POI order.

The screen also waits for:

1. location permission,
2. Navigation SDK initialisation,
3. a valid location event,
4. then route calculation.

It also guards asynchronous state updates when the screen is leaving, which addresses the earlier unmounted-component/state-update race pattern.

## 3. The first POI — Lincoln's Rock

The code-level route problems above are fixed by this branch, but Lincoln's Rock needs a separate data check.

The stored POI coordinate is the lookout itself rather than an explicitly verified vehicle parking/road-access coordinate. If Google still reports a route failure or snaps strangely when Lincoln's Rock is the first stop, do not keep changing the Navigation SDK.

Test in this order:

1. Run the trip with all stops except Lincoln's Rock. Confirm the route works.
2. Run Lincoln's Rock as the only destination.
3. If that single-stop test fails, verify the exact drivable parking/road-access coordinate in Google Maps and update the POI's navigation coordinate in the database.
4. Long-term, add separate `displayLatitude/displayLongitude` and `navigationLatitude/navigationLongitude` fields so a scenic POI can display at the attraction while routing to its legal vehicle entrance.

Do not invent or offset a coordinate just to make the polyline render.

## 4. Hotelbeds backend setup

The Hotelbeds secret stays in Django. It is never sent to React Native.

For the first UI test, you can deliberately run **without Hotelbeds credentials**. The backend will return the repository's existing `ParticipatingVenue` records as demo hotels, which lets you test marker clicks, pause/resume, product page and booking placeholder immediately.

For a live Hotelbeds test, set these in the terminal/environment that starts Django:

```bash
export HOTELBEDS_API_KEY="YOUR_API_KEY"
export HOTELBEDS_SECRET="YOUR_SECRET"
export HOTELBEDS_BASE_URL="https://api.test.hotelbeds.com"
```

`backend/.env.example` is only a template; this project does not automatically load it unless you add your own dotenv loader.

The backend adds:

```text
GET /api/hotels/nearby/?latitude=...&longitude=...&radius=15&adults=2
GET /api/hotels/<hotel_code>/?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD
```

`nearby` performs a Hotelbeds availability search around the road-trip centre. It returns map-safe data: hotel code, name, latitude/longitude, lowest available price, currency, rateKey and dates.

The detail endpoint combines current availability with Hotelbeds content for the POC product page. Before production, static Hotelbeds Content API data should be periodically cached/synchronised instead of fetched for every product-page open.

## 5. Hotel markers during turn-by-turn navigation

Hotels now load automatically on the real `NavigationView`; the old manual Show Hotels step is removed.

For each hotel, the app creates a Navigation SDK marker with:

- hotel name
- current/lowest returned price when available
- Hotelbeds hotel code stored in the marker ID

Both marker taps and info-window taps use the same handler.

On tap:

1. guidance is stopped (the route session itself is retained),
2. simulator is paused if you are testing in simulation mode,
3. `/hotelDetail` opens for that Hotelbeds hotel code,
4. the detail page requests the hotel data from Django,
5. Back returns to the same navigation screen,
6. focus resumes guidance and simulation.

## 6. Hotel product page

New file: `mobileapp/app/hotelDetail.tsx`.

It displays the available data supplied by the server, including:

- hotel name/category
- image when Hotelbeds returns one
- address/description
- selected dates
- live price/currency when available

`Continue to booking` passes the hotel code, rate key, dates and price into the placeholder booking screen.

## 7. Booking placeholder

New file: `mobileapp/app/hotelBooking.tsx`.

For now it only collects:

- first name
- last name
- email
- phone

The button validates the basic required fields and displays a placeholder message. It intentionally **does not call the Hotelbeds Booking API yet**.

Keeping the `rateKey` in this hand-off is important, because the later real booking implementation should use the rate returned by Hotelbeds availability and, where required, CheckRate/Recheck before booking.

## 8. Backend test

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py check
python manage.py runserver 0.0.0.0:8000
```

In another terminal, with no Hotelbeds credentials first:

```bash
curl "http://127.0.0.1:8000/api/hotels/nearby/?latitude=-33.72&longitude=150.31&radius=15"
```

You should receive demo/local hotel JSON if `ParticipatingVenue` has seed rows.

Then add Hotelbeds credentials, restart Django, repeat the request, and verify returned objects have `"source": "hotelbeds"`.

Also test the existing route endpoint through the app because it requires your configured Google Routes key.

## 9. Mobile test setup

This project uses a native Navigation SDK, so use an Android/iOS native development build rather than Expo Go.

```bash
cd mobileapp
npm ci
npm run lint
npx tsc --noEmit
npm run android
```

For the Android emulator, the existing API config uses `http://10.0.2.2:8000` by default. On a physical device, the existing `detect-ip.js`/`EXPO_PUBLIC_API_URL` setup needs to point to your Mac's reachable LAN IP.

To make route testing repeatable, use the project's simulation flag:

```bash
export EXPO_PUBLIC_NAVIGATION_SIMULATION=true
npm run android
```

## 10. Test checklist before merge

### A. Preview route

- [ ] Open the road trip with all enabled POIs.
- [ ] Confirm the polyline visibly goes through **every enabled POI in order**.
- [ ] Toggle a middle POI off and confirm the recalculated preview skips it.
- [ ] Re-enable it and confirm it is an intermediate route point again.

### B. First-point isolation

- [ ] Disable Lincoln's Rock and confirm the remaining trip routes correctly.
- [ ] Test Lincoln's Rock by itself.
- [ ] If it alone fails, correct its DB navigation coordinate to a verified drivable access/parking point; do not alter SDK logic again.

### C. Turn-by-turn

- [ ] Start navigation and verify route calculation occurs only after a valid location is available.
- [ ] Confirm the SDK route contains all selected destinations at initial route creation.
- [ ] In simulation, reach stop 1 and confirm the app continues to stop 2 without replacing/recreating the destination list.
- [ ] Continue through at least three stops.
- [ ] Confirm no repeated terms dialog / duplicate navigation initialisation.
- [ ] Leave and return to the screen several times and watch Metro/logcat for unmounted state warnings.

### D. Hotels — fallback first

- [ ] Start Django without Hotelbeds credentials.
- [ ] Confirm hotel markers automatically appear inside the turn-by-turn NavigationView.
- [ ] Confirm marker info shows hotel name and price.
- [ ] Tap a hotel marker while simulation is moving.
- [ ] Confirm guidance/simulation pauses and hotel detail opens.
- [ ] Press Back and confirm navigation resumes.

### E. Hotels — live Hotelbeds

- [ ] Add Hotelbeds test credentials and restart Django.
- [ ] Confirm `/api/hotels/nearby/` returns `source: hotelbeds`.
- [ ] Confirm live Hotelbeds markers have valid names and coordinates.
- [ ] Open at least three different hotel markers.
- [ ] Confirm their detail pages load without exposing the Hotelbeds secret to the mobile app/network response.
- [ ] Confirm price/currency/rateKey pass to the booking placeholder.

### F. Booking placeholder

- [ ] Press `Continue to booking` from a hotel.
- [ ] Confirm hotel name/price/dates appear.
- [ ] Confirm empty required fields are rejected.
- [ ] Confirm valid first name/last name/email reaches the placeholder confirmation.
- [ ] Confirm no real Hotelbeds booking is submitted.

## 11. Commit and merge only after the checklist passes

From the repo root:

```bash
git status
git diff
git add backend/.env.example \
        backend/backend/urls.py \
        backend/rezdy/views.py \
        backend/rezdy/hotelbeds.py \
        'mobileapp/app/(tabs)/map.tsx' \
        mobileapp/app/navigationMap.tsx \
        mobileapp/app/hotelDetail.tsx \
        mobileapp/app/hotelBooking.tsx \
        mobileapp/services/adventureStages.ts \
        mobileapp/services/hotelApi.ts \
        NAVIGATION_HOTELBEDS_BRANCH_GUIDE.md

git commit -m "feat: stabilise multi-stop navigation and add hotel flow"
git push -u origin feature/navigation-hotelbeds-flow
```

Open a PR from `feature/navigation-hotelbeds-flow` into `main`. Do not merge solely because the app launches; use the checklist above, especially Lincoln's Rock isolation, multi-stop arrival progression, hotel pause/resume, and live Hotelbeds detail loading.

## 12. Deliberately not included yet

Keep these for the next branch after the POC is stable:

- Hotelbeds real booking submission
- payment collection
- Hotelbeds cancellation flow
- persistent cart/booking state
- production Content API caching/synchronisation
- database split between POI display coordinate and road-navigation coordinate
- deeper Android Navigation SDK native-version upgrade investigation unless you reproduce a native MapView crash
