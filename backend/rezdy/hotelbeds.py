"""Small Hotelbeds/HBX adapter used by the mobile navigation proof-of-concept.

Credentials stay server-side.  The mobile app never receives the Hotelbeds secret.
When credentials are absent we return the existing ParticipatingVenue rows so the
navigation -> hotel -> guest-details flow can still be tested locally.
"""
from __future__ import annotations

import hashlib
import os
import time
from datetime import date, timedelta
from typing import Any

import requests

from .models import ParticipatingVenue

HOTELBEDS_API_KEY = os.getenv("HOTELBEDS_API_KEY", "")
HOTELBEDS_SECRET = os.getenv("HOTELBEDS_SECRET", "")
HOTELBEDS_BASE_URL = os.getenv("HOTELBEDS_BASE_URL", "https://api.test.hotelbeds.com")


def _signature() -> str:
    timestamp = str(int(time.time()))
    return hashlib.sha256(
        f"{HOTELBEDS_API_KEY}{HOTELBEDS_SECRET}{timestamp}".encode("utf-8")
    ).hexdigest()


def _headers() -> dict[str, str]:
    return {
        "Api-key": HOTELBEDS_API_KEY,
        "X-Signature": _signature(),
        "Accept": "application/json",
        "Accept-Encoding": "gzip",
        "Content-Type": "application/json",
    }


def configured() -> bool:
    return bool(HOTELBEDS_API_KEY and HOTELBEDS_SECRET)


def _default_dates() -> tuple[str, str]:
    check_in = date.today() + timedelta(days=7)
    check_out = check_in + timedelta(days=1)
    return check_in.isoformat(), check_out.isoformat()


def _lowest_rate(hotel: dict[str, Any]) -> tuple[float | None, str | None, str | None, str | None]:
    best: tuple[float, str | None, str | None, str | None] | None = None
    for room in hotel.get("rooms", []) or []:
        for rate in room.get("rates", []) or []:
            raw = rate.get("sellingRate") or rate.get("net")
            try:
                price = float(raw)
            except (TypeError, ValueError):
                continue
            candidate = (price, rate.get("rateKey"), rate.get("rateType"), room.get("name"))
            if best is None or candidate[0] < best[0]:
                best = candidate
    return best if best is not None else (None, None, None, None)

def _normalise_hotel(
    hotel: dict[str, Any], check_in: str, check_out: str, currency: str | None = None
) -> dict[str, Any]:
    price, rate_key, rate_type,room_name = _lowest_rate(hotel)
    return {
        "code": str(hotel.get("code", "")),
        "name": hotel.get("name") or "Hotel",
        "categoryName": hotel.get("categoryName") or hotel.get("categoryCode") or "",
        "latitude": float(hotel.get("latitude")),
        "longitude": float(hotel.get("longitude")),
        "price": price,
        "currency": hotel.get("currency") or currency,
        "rateKey": rate_key,
        "rateType": rate_type,
        "roomName": room_name,
        "checkIn": check_in,
        "checkOut": check_out,
        "source": "hotelbeds",
    }


def nearby_hotels(
    latitude: float,
    longitude: float,
    radius_km: float = 15,
    check_in: str | None = None,
    check_out: str | None = None,
    adults: int = 2,
) -> list[dict[str, Any]]:
    if not configured():
        return _local_hotels()

    if not check_in or not check_out:
        default_in, default_out = _default_dates()
        check_in = check_in or default_in
        check_out = check_out or default_out

    payload = {
        "stay": {"checkIn": check_in, "checkOut": check_out},
        "occupancies": [{"rooms": 1, "adults": adults, "children": 0}],
        "geolocation": {
            "latitude": latitude,
            "longitude": longitude,
            "radius": max(1, min(float(radius_km), 50)),
            "unit": "km",
        },
    }

    response = requests.post(
        f"{HOTELBEDS_BASE_URL}/hotel-api/1.0/hotels",
        headers=_headers(),
        json=payload,
        timeout=20,
    )
    response.raise_for_status()
    body = response.json()
    hotel_block = body.get("hotels", {}) or {}
    hotels = hotel_block.get("hotels", []) or []
    currency = hotel_block.get("currency")

    result = []
    for hotel in hotels[:25]:
        try:
            result.append(_normalise_hotel(hotel, check_in, check_out, currency))
        except (TypeError, ValueError):
            # Ignore malformed entries rather than breaking the navigation map.
            continue
    return result


def hotel_detail(
    code: str,
    check_in: str | None = None,
    check_out: str | None = None,
    adults: int = 2,
) -> dict[str, Any]:
    if code.startswith("local-") or not configured():
        return _local_hotel_detail(code)

    if not check_in or not check_out:
        default_in, default_out = _default_dates()
        check_in = check_in or default_in
        check_out = check_out or default_out

    availability_payload = {
        "stay": {"checkIn": check_in, "checkOut": check_out},
        "occupancies": [{"rooms": 1, "adults": adults, "children": 0}],
        "hotels": {"hotel": [int(code)]},
    }
    availability_response = requests.post(
        f"{HOTELBEDS_BASE_URL}/hotel-api/1.0/hotels",
        headers=_headers(),
        json=availability_payload,
        timeout=20,
    )
    availability_response.raise_for_status()
    availability_body = availability_response.json()
    availability_block = availability_body.get("hotels", {}) or {}
    hotels = availability_block.get("hotels", []) or []
    if not hotels:
        raise LookupError("Hotel is not available for the selected dates")
    available = hotels[0]
    price, rate_key, rate_type, room_name = _lowest_rate(available)

    # Content API is acceptable for this proof-of-concept detail screen. For a
    # production integration, Hotelbeds recommends periodically syncing/caching
    # static content instead of requesting it for every user view.
    content_response = requests.get(
        f"{HOTELBEDS_BASE_URL}/hotel-content-api/1.0/hotels",
        headers=_headers(),
        params={
            "fields": "all",
            "language": "ENG",
            "codes": code,
            "from": 1,
            "to": 1,
            "useSecondaryLanguage": "false",
        },
        timeout=20,
    )
    content_response.raise_for_status()
    content_body = content_response.json()
    content_block = content_body.get("hotels", []) or []
    # Hotelbeds Content API responses are commonly wrapped as
    # {"hotels": {"hotels": [...]}}; tolerate a direct list too.
    if isinstance(content_block, dict):
        content_hotels = content_block.get("hotels", []) or []
    elif isinstance(content_block, list):
        content_hotels = content_block
    else:
        content_hotels = []
    content = content_hotels[0] if content_hotels else {}

    images = content.get("images", []) or []
    image_url = None
    if images and images[0].get("path"):
        image_url = f"https://photos.hotelbeds.com/giata/{images[0]['path']}"

    address = content.get("address", {})
    if isinstance(address, dict):
        address_text = address.get("content") or ""
    else:
        address_text = str(address or "")

    description = content.get("description", {})
    if isinstance(description, dict):
        description_text = description.get("content") or ""
    else:
        description_text = str(description or "")

    content_name = content.get("name", {})
    if isinstance(content_name, dict):
        content_name = content_name.get("content") or ""

    return {
        "code": str(available.get("code", code)),
        "name": available.get("name") or str(content_name or "Hotel"),
        "categoryName": available.get("categoryName") or "",
        "latitude": float(available.get("latitude")),
        "longitude": float(available.get("longitude")),
        "address": address_text,
        "description": description_text,
        "imageUrl": image_url,
        "price": price,
        "currency": available.get("currency") or availability_block.get("currency"),
        "rateKey": rate_key,
        "rateType": rate_type,
        "roomName": room_name,
        "checkIn": check_in,
        "checkOut": check_out,
        "source": "hotelbeds",
    }


def _local_hotels() -> list[dict[str, Any]]:
    return [
        {
            "code": f"local-{venue.pk}",
            "name": venue.name,
            "categoryName": "Demo hotel",
            "latitude": float(venue.latitude),
            "longitude": float(venue.longitude),
            "price": float(venue.specialPrice),
            "currency": "AUD",
            "rateKey": None,
            "rateType": "DEMO",
            "roomName": "Standard room",
            "checkIn": None,
            "checkOut": None,
            "source": "local",
        }
        for venue in ParticipatingVenue.objects.all()
    ]


def _local_hotel_detail(code: str) -> dict[str, Any]:
    try:
        venue_id = int(code.replace("local-", ""))
        venue = ParticipatingVenue.objects.get(pk=venue_id)
    except (ValueError, ParticipatingVenue.DoesNotExist) as exc:
        raise LookupError("Hotel not found") from exc

    return {
        "code": code,
        "name": venue.name,
        "categoryName": "Demo hotel",
        "latitude": float(venue.latitude),
        "longitude": float(venue.longitude),
        "address": venue.address,
        "description": "Local demo hotel used when Hotelbeds credentials are not configured.",
        "imageUrl": None,
        "price": float(venue.specialPrice),
        "currency": "AUD",
        "rateKey": None,
        "rateType": "DEMO",
        "roomName": "Standard room",
        "checkIn": None,
        "checkOut": None,
        "source": "local",
    }


# #############################################################################
from datetime import datetime  # noqa: E402  (import used by the code below)
from zoneinfo import ZoneInfo  # noqa: E402

# -----------------------------------------------------------------------------
# TEST MODE flag (set in .env, restart Django after changing it)
#   HOTELBEDS_TEST_MODE=1 -> search TEST_DAYS_AHEAD days ahead (the Hotelbeds
#                            TEST environment only has Blue Mountains rooms
#                            ~30+ days out) and always add Go Drivin partner
#                            venues to the map so it is never empty.
#   HOTELBEDS_TEST_MODE=0 -> real behaviour: rooms for tonight, Hotelbeds only.
# -----------------------------------------------------------------------------
TEST_MODE = os.getenv("HOTELBEDS_TEST_MODE") == "1"
TEST_DAYS_AHEAD = int(os.getenv("HOTELBEDS_TEST_DAYS_AHEAD", "30"))

# The app currently sends radius=15. Search at least 25 km around the map centre.
MIN_SEARCH_RADIUS_KM = 25


# OVERRIDES _default_dates() above.
def _default_dates() -> tuple[str, str]:
    days_ahead = TEST_DAYS_AHEAD if TEST_MODE else 0
    check_in = datetime.now(ZoneInfo("Australia/Sydney")).date() + timedelta(days=days_ahead)
    check_out = check_in + timedelta(days=1)
    return check_in.isoformat(), check_out.isoformat()


# OVERRIDES nearby_hotels() above.
def nearby_hotels(
    latitude: float,
    longitude: float,
    radius_km: float = MIN_SEARCH_RADIUS_KM,
    check_in: str | None = None,
    check_out: str | None = None,
    adults: int = 2,
) -> list[dict[str, Any]]:
    if not configured():
        return _local_hotels()

    if TEST_MODE or not check_in or not check_out:
        check_in, check_out = _default_dates()

    radius_km = max(float(radius_km), MIN_SEARCH_RADIUS_KM)

    payload = {
        "stay": {"checkIn": check_in, "checkOut": check_out},
        "occupancies": [{"rooms": 1, "adults": adults, "children": 0}],
        "geolocation": {
            "latitude": latitude,
            "longitude": longitude,
            "radius": max(1, min(radius_km, 50)),
            "unit": "km",
        },
    }

    response = requests.post(
        f"{HOTELBEDS_BASE_URL}/hotel-api/1.0/hotels",
        headers=_headers(),
        json=payload,
        timeout=20,
    )
    response.raise_for_status()
    body = response.json()
    hotel_block = body.get("hotels", {}) or {}
    hotels = hotel_block.get("hotels", []) or []
    currency = hotel_block.get("currency")

    result = []
    for hotel in hotels[:25]:
        try:
            result.append(_normalise_hotel(hotel, check_in, check_out, currency))
        except (TypeError, ValueError):
            continue

    return result + _local_hotels() if TEST_MODE else result

# OVERRIDES hotel_detail() 
MAX_HOTEL_IMAGES = 10
HOTEL_PHOTO_BASE = "https://photos.hotelbeds.com/giata/bigger/"
def hotel_detail(
    code: str,
    check_in: str | None = None,
    check_out: str | None = None,
    adults: int = 2,
) -> dict[str, Any]:
    if code.startswith("local-") or not configured():
        detail = _local_hotel_detail(code)
        detail["imageUrls"] = []  # local demo venues have no photos
        return detail
    if not check_in or not check_out:
        check_in, check_out = _default_dates()
    availability_response = requests.post(
        f"{HOTELBEDS_BASE_URL}/hotel-api/1.0/hotels",
        headers=_headers(),
        json={
            "stay": {"checkIn": check_in, "checkOut": check_out},
            "occupancies": [{"rooms": 1, "adults": adults, "children": 0}],
            "hotels": {"hotel": [int(code)]},
        },
        timeout=20,
    )
    availability_response.raise_for_status()
    availability_body = availability_response.json()
    availability_block = availability_body.get("hotels", {}) or {}
    hotels = availability_block.get("hotels", []) or []
    if not hotels:
        raise LookupError("Hotel is not available for the selected dates")
    available = hotels[0]
    price, rate_key, rate_type, room_name = _lowest_rate(available)
    content_response = requests.get(
        f"{HOTELBEDS_BASE_URL}/hotel-content-api/1.0/hotels",
        headers=_headers(),
        params={
            "fields": "all",
            "language": "ENG",
            "codes": code,
            "from": 1,
            "to": 1,
            "useSecondaryLanguage": "false",
        },
        timeout=20,
    )
    content_response.raise_for_status()
    content_block = content_response.json().get("hotels", []) or []
    if isinstance(content_block, dict):
        content_hotels = content_block.get("hotels", []) or []
    elif isinstance(content_block, list):
        content_hotels = content_block
    else:
        content_hotels = []
    content = content_hotels[0] if content_hotels else {}
    images = content.get("images", []) or []
    images.sort(key=lambda image: image.get("visualOrder") or 999)
    image_urls: list[str] = []
    for image in images:
        path = image.get("path")
        if not path:
            continue
        url = HOTEL_PHOTO_BASE + path
        if url not in image_urls:
            image_urls.append(url)
        if len(image_urls) >= MAX_HOTEL_IMAGES:
            break
    address = content.get("address", {})
    if isinstance(address, dict):
        address_text = address.get("content") or ""
    else:
        address_text = str(address or "")
    description = content.get("description", {})
    if isinstance(description, dict):
        description_text = description.get("content") or ""
    else:
        description_text = str(description or "")
    content_name = content.get("name", {})
    if isinstance(content_name, dict):
        content_name = content_name.get("content") or ""
    return {
        "code": str(available.get("code", code)),
        "name": available.get("name") or str(content_name or "Hotel"),
        "categoryName": available.get("categoryName") or "",
        "latitude": float(available.get("latitude")),
        "longitude": float(available.get("longitude")),
        "address": address_text,
        "description": description_text,
        "imageUrl": image_urls[0] if image_urls else None,  # first photo (old screens)
        "imageUrls": image_urls,                             # NEW: all photos
        "price": price,
        "currency": available.get("currency") or availability_block.get("currency"),
        "rateKey": rate_key,
        "rateType": rate_type,
        "roomName": room_name,
        "checkIn": check_in,
        "checkOut": check_out,
        "source": "hotelbeds",
    }
# -----------------------------------------------------------------------------
# NEW: CheckRates + Booking
# -----------------------------------------------------------------------------
class HotelbedsError(Exception):
    """Hotelbeds rejected a request (message comes from Hotelbeds)."""


def _post(path: str, payload: dict, timeout: int = 60) -> dict:
    """POST to Hotelbeds and raise HotelbedsError with Hotelbeds' own message on failure."""
    response = requests.post(f"{HOTELBEDS_BASE_URL}{path}", headers=_headers(), json=payload, timeout=timeout)
    try:
        body = response.json()
    except ValueError:
        body = {}
    if not response.ok:
        raise HotelbedsError((body.get("error") or {}).get("message") or response.text[:500])
    return body


def check_rate(rate_key: str) -> dict[str, Any]:
    """Confirm a rate's current price.

    Returns the confirmed price and a fresh rateKey that can be booked right away.
    """
    body = _post("/hotel-api/1.0/checkrates", {"rooms": [{"rateKey": rate_key}]})
    hotel = body["hotel"]
    rate = hotel["rooms"][0]["rates"][0]
    return {
        "rateKey": rate["rateKey"],
        "price": float(rate.get("sellingRate") or rate["net"]),
        "currency": hotel.get("currency"),
    }


def create_booking(
    rate_key: str, first_name: str, last_name: str, client_reference: str, adults: int = 2
) -> dict[str, Any]:
    """Make the real booking on Hotelbeds. Call ONLY after the payment succeeded.

    Returns Hotelbeds' "booking" object, which contains "reference" (e.g. "102-1234567").
    """
    # One pax per adult in the room (rates are searched for 2 adults).
    # If the pax count doesn't match the rate, Hotelbeds re-prices and rejects the booking.
    paxes = [{"roomId": 1, "type": "AD", "name": first_name, "surname": last_name}]
    paxes += [
        {"roomId": 1, "type": "AD", "name": "Guest", "surname": last_name}
        for _ in range(adults - 1)
    ]

    body = _post("/hotel-api/1.0/bookings", {
        "holder": {"name": first_name, "surname": last_name},
        "rooms": [{"rateKey": rate_key, "paxes": paxes}],
        "clientReference": client_reference[:20],
        "tolerance": 2.00,  # Hotelbeds-side safety net: reject if price moved more than 2%
    })
    if "booking" not in body:
        raise HotelbedsError("Unexpected booking response")
    return body["booking"]