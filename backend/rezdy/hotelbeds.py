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
