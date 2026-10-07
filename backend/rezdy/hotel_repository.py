"""Database-only hotel repository used by the mobile navigation flow.

Important: normal app browsing never calls Hotelbeds from this module. The app reads
hotel coordinates and the current stored price from PostgreSQL. In the uploaded
codebase the hotel cache/table is `ParticipatingVenue`, and `specialPrice` is used
as the current hotel price shown on the map.

If the project later maps the imported Hotelbeds cache to a dedicated Django model,
only this repository needs to change; the mobile API and navigation marker code can
stay the same.
"""
from __future__ import annotations

from typing import Any

from .models import ParticipatingVenue
from .utils.geoLocation import haversine


def _hotel_code(venue: ParticipatingVenue) -> str:
    return f"db-{venue.pk}"


def _map_item(venue: ParticipatingVenue, distance_km: float | None = None) -> dict[str, Any]:
    item: dict[str, Any] = {
        "code": _hotel_code(venue),
        "name": venue.name,
        "categoryName": "Hotel",
        "latitude": float(venue.latitude),
        "longitude": float(venue.longitude),
        # The navigation marker price comes from PostgreSQL, not Hotelbeds HTTP.
        "price": float(venue.specialPrice),
        "currency": "AUD",
        "rateKey": None,
        "rateType": "DATABASE",
        "checkIn": None,
        "checkOut": None,
        "source": "database",
    }
    if distance_km is not None:
        item["distanceKm"] = round(distance_km, 2)
    return item


def nearby_hotels(
    latitude: float,
    longitude: float,
    radius_km: float = 15,
    check_in: str | None = None,
    check_out: str | None = None,
    adults: int = 2,
) -> list[dict[str, Any]]:
    """Return nearby hotels from the database only.

    check_in/check_out/adults stay in the signature so the existing mobile API does
    not need a breaking change. They are intentionally not used to call Hotelbeds.
    """
    del check_in, check_out, adults

    radius_km = max(1.0, min(float(radius_km), 50.0))
    matches: list[tuple[float, ParticipatingVenue]] = []

    for venue in ParticipatingVenue.objects.all():
        distance = haversine(
            float(latitude),
            float(longitude),
            float(venue.latitude),
            float(venue.longitude),
        )
        if distance <= radius_km:
            matches.append((distance, venue))

    matches.sort(key=lambda row: row[0])
    return [_map_item(venue, distance) for distance, venue in matches[:25]]


def _venue_id_from_code(code: str) -> int:
    # `local-` is accepted so bookmarks/screens created by the previous branch do
    # not immediately break after moving to database-only identifiers.
    for prefix in ("db-", "local-"):
        if code.startswith(prefix):
            return int(code[len(prefix):])
    return int(code)


def hotel_detail(
    code: str,
    check_in: str | None = None,
    check_out: str | None = None,
    adults: int = 2,
) -> dict[str, Any]:
    """Return one hotel from PostgreSQL; never calls Hotelbeds."""
    del check_in, check_out, adults

    try:
        venue = ParticipatingVenue.objects.get(pk=_venue_id_from_code(code))
    except (ValueError, ParticipatingVenue.DoesNotExist) as exc:
        raise LookupError("Hotel not found") from exc

    return {
        **_map_item(venue),
        "address": venue.address,
        "description": "Hotel details and current price loaded from the GoDrivin database.",
        "imageUrl": None,
    }
