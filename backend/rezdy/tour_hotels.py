"""Hotels along a selected tour, with optional cached live Hotelbeds availability.

The static locations/images were imported from Hotelbeds Content API into Hotel.
Never poll Hotelbeds as a user moves or as their display radius changes.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from typing import Any

import requests
from django.core.cache import cache

from . import hotelbeds
from .models import Hotel
from .utils.geoLocation import haversine

VALID_RADII = (1, 5, 10, 25)
MAX_POINTS = 80
MAX_CANDIDATES = 200  # One bounded availability lookup per selected tour.
TOUR_CORRIDOR_KM = 25  # Max user-selectable radius; tour POIs + segments.
CACHE_SECONDS = 15 * 60
PHOTO_PREFIX = 'https://photos.hotelbeds.com/giata/bigger/'


def coordinate(lat: Any, lng: Any) -> tuple[float, float]:
    try:
        lat, lng = float(lat), float(lng)
    except (TypeError, ValueError) as exc:
        raise ValueError('Invalid GPS coordinates') from exc
    if not (math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90 and -180 <= lng <= 180):
        raise ValueError('Invalid GPS coordinates')
    return lat, lng


def parse_points(data: Any) -> list[tuple[float, float]]:
    if not isinstance(data, list) or not 1 <= len(data) <= MAX_POINTS:
        raise ValueError('Provide between 1 and 80 curated tour points')
    points = []
    for point in data:
        if not isinstance(point, dict):
            raise ValueError('Invalid tour point')
        points.append(coordinate(point.get('latitude'), point.get('longitude')))
    return points


def distance_to_tour_km(lat: float, lng: float, points: list[tuple[float, float]]) -> float:
    """Nearest distance to any route segment, not just the named tour POIs.

    Uses a locally projected metric plane per segment; hotel distances to user
    use exact haversine. No invented road distances are asserted.
    """
    if len(points) == 1:
        return haversine(lat, lng, *points[0])
    closest = float('inf')
    for (alat, alng), (blat, blng) in zip(points, points[1:]):
        mid_lat = math.radians((lat + alat + blat) / 3)
        scale_x = 111.195 * max(0.000001, abs(math.cos(mid_lat)))
        ax, ay = (alng - lng) * scale_x, (alat - lat) * 111.195
        bx, by = (blng - lng) * scale_x, (blat - lat) * 111.195
        dx, dy = bx - ax, by - ay
        length_sq = dx * dx + dy * dy
        t = min(1.0, max(0.0, -(ax * dx + ay * dy) / length_sq)) if length_sq else 0.0
        closest = min(closest, math.hypot(ax + t * dx, ay + t * dy))
    return closest


def _content_hotel(hotel: Hotel) -> dict[str, Any]:
    images = list(hotel.images.values_list('path', flat=True)[:10])
    return {
        'code': str(hotel.code), 'name': hotel.name,
        'categoryName': hotel.s2c or hotel.category_code or '',
        'latitude': float(hotel.latitude), 'longitude': float(hotel.longitude),
        'price': (
            float(hotel.price)
            if hotel.price is not None
            else None
        ),
        'currency': 'AUD', 
        'rateKey': None, 'rateType': None,
        'roomName': None, 'checkIn': None, 'checkOut': None,
        'source': 'hotelbeds-content', 'availabilityConfirmed': False,
        'address': hotel.address or '', 'city': hotel.city or '',
        'description': hotel.description or '',
        'imageUrls': [PHOTO_PREFIX + path.lstrip('/') for path in images if path],
    }


def _candidates(points: list[tuple[float, float]]) -> list[dict[str, Any]]:
    # Indexed bounding-box prefilter avoids iterating the entire worldwide Hotelbeds cache.
    minlat, maxlat = min(p[0] for p in points), max(p[0] for p in points)
    minlng, maxlng = min(p[1] for p in points), max(p[1] for p in points)
    max_cos = max(0.1, min(math.cos(math.radians(lat)) for lat, _ in points))
    lat_pad = TOUR_CORRIDOR_KM / 110.5
    lng_pad = TOUR_CORRIDOR_KM / (110.5 * max_cos)
    qs = (Hotel.objects.filter(
        latitude__isnull=False, longitude__isnull=False,
        latitude__gte=minlat - lat_pad, latitude__lte=maxlat + lat_pad,
        longitude__gte=minlng - lng_pad, longitude__lte=maxlng + lng_pad,
    ).prefetch_related('images'))
    selected = []
    for hotel in qs:
        distance = distance_to_tour_km(float(hotel.latitude), float(hotel.longitude), points)
        if distance <= TOUR_CORRIDOR_KM:
            selected.append((distance, hotel))
    selected.sort(key=lambda item: (item[0], item[1].code))
    return [_content_hotel(hotel) for _, hotel in selected[:MAX_CANDIDATES]]


def _stay_dates(check_in: str | None, check_out: str | None) -> tuple[str, str]:
    from datetime import date
    if bool(check_in) != bool(check_out):
        raise ValueError('Provide both checkIn and checkOut')
    if not check_in:
        # Dates are needed for real rates; default to tomorrow, not fictional prices.
        days_ahead = hotelbeds.TEST_DAYS_AHEAD if hotelbeds.TEST_MODE else 1
        tomorrow = datetime.now(ZoneInfo('Australia/Sydney')).date() + timedelta(days=days_ahead)
        return tomorrow.isoformat(), (tomorrow + timedelta(days=1)).isoformat()
    try:
        a, b = date.fromisoformat(check_in), date.fromisoformat(check_out)
    except (TypeError, ValueError) as exc:
        raise ValueError('Dates must use YYYY-MM-DD') from exc
    if not (datetime.now(ZoneInfo('Australia/Sydney')).date() <= a < b and (b - a).days <= 30):
        raise ValueError('Check-in must be today or later and stay must be 1–30 nights')
    return a.isoformat(), b.isoformat()


def _available_prices(codes: list[str], check_in: str, check_out: str, adults: int) -> dict[str, dict[str, Any]]:
    if not codes or not hotelbeds.configured():
        return {}
    payload = {
        'stay': {'checkIn': check_in, 'checkOut': check_out},
        'occupancies': [{'rooms': 1, 'adults': adults, 'children': 0}],
        'hotels': {'hotel': [int(c) for c in codes]},
    }
    response = requests.post(
        f'{hotelbeds.HOTELBEDS_BASE_URL}/hotel-api/1.0/hotels',
        headers=hotelbeds._headers(), json=payload, timeout=20,
    )
    response.raise_for_status()
    block = response.json().get('hotels') or {}
    result = {}
    for raw in block.get('hotels', []) or []:
        try:
            item = hotelbeds._normalise_hotel(raw, check_in, check_out, block.get('currency'))
        except (ValueError, TypeError):
            continue
        if item.get('price') is None or not item.get('rateKey'):
            continue

        item['availabilityConfirmed'] = True
        item['availabilityConfirmed'] = bool(item.get('rateKey'))
        result[item['code']] = item
    return result


def _geolocation_search(points: list[tuple[float, float]],
                        check_in: str, check_out: str, adults: int) -> list[dict[str, Any]]:
    """Limited live search for a tour whose static Hotelbeds catalogue is not synced.

    Search up to three separated tour POIs, never once per GPS movement. An admin
    should still import Content API data for these regions to provide rich details.
    """
    centres = []
    for point in [points[0], points[len(points) // 2], points[-1]]:
        if all(haversine(*point, *previous) > 20 for previous in centres):
            centres.append(point)
    found: dict[str, dict[str, Any]] = {}
    for latitude, longitude in centres:
        payload = {
            'stay': {'checkIn': check_in, 'checkOut': check_out},
            'occupancies': [{'rooms': 1, 'adults': adults, 'children': 0}],
            'geolocation': {'latitude': latitude, 'longitude': longitude,
                            'radius': TOUR_CORRIDOR_KM, 'unit': 'km'},
        }
        response = requests.post(
            f'{hotelbeds.HOTELBEDS_BASE_URL}/hotel-api/1.0/hotels',
            headers=hotelbeds._headers(), json=payload, timeout=20)
        response.raise_for_status()
        block = response.json().get('hotels') or {}
        for raw in block.get('hotels', []) or []:
            try:
                item = hotelbeds._normalise_hotel(raw, check_in, check_out, block.get('currency'))
            except (TypeError, ValueError):
                continue
            if distance_to_tour_km(item['latitude'], item['longitude'], points) > TOUR_CORRIDOR_KM:
                continue
            item.update(availabilityConfirmed=bool(item.get('rateKey')),
                        source='hotelbeds-availability', address='', city='',
                        description='', imageUrls=[])
            found[item['code']] = item
    return list(found.values())


def hotels_for_tour(points: list[tuple[float, float]], check_in: str | None = None,
                    check_out: str | None = None, adults: int = 2) -> dict[str, Any]:
    if not 1 <= adults <= 8:
        raise ValueError('Adults must be between 1 and 8')
    check_in, check_out = _stay_dates(check_in, check_out)
    # Normalised input is part of cache key. One Hotelbeds call per unique tour/date/group.
    key_data = [points, check_in, check_out, adults, hotelbeds.configured()]
    key = 'tour-hotel-v3:' + hashlib.sha256(json.dumps(key_data).encode()).hexdigest()
    key = 'tour-hotel-v2:' + hashlib.sha256(json.dumps(key_data).encode()).hexdigest()
    cached = cache.get(key)
    if cached is not None:
        return cached

    content = _candidates(points)
    warning = None
    live_by_code = {}
    if hotelbeds.configured():
        try:
            if content:
                live_by_code = _available_prices([h['code'] for h in content], check_in, check_out, adults)
            else:
                # Real Hotelbeds API data can populate a new curated tour area even
                # before a scheduled static Content API import has run.
                content = _geolocation_search(points, check_in, check_out, adults)
        except (requests.RequestException, ValueError, KeyError) as exc:
            warning = 'Live Hotelbeds availability is temporarily unavailable; displaying cached hotel locations without prices.'
            # Do not cache a transient outage for 15 minutes.
            print(f'Hotelbeds availability error: {type(exc).__name__}')

    for item in content:
        match = live_by_code.get(item['code'])

        # Only override the database price when Hotelbeds returned
        # a usable price AND a rateKey.
        if (
            match
            and match.get('price') is not None
            and match.get('rateKey')
        ):
            for field in (
                'price', 'currency', 'rateKey', 'rateType',
                'roomName', 'checkIn', 'checkOut',
                'availabilityConfirmed'
            ):
                item[field] = match.get(field)

            item['source'] = 'hotelbeds-availability'

        else:
            # Keep the price from the Hotel database.
            # This is fallback data, NOT confirmed availability.
            item['rateKey'] = None
            item['rateType'] = None
            item['availabilityConfirmed'] = False
            item['source'] = 'hotelbeds-content'

            item['checkIn'] = check_in
            item['checkOut'] = check_out
        if match:
            for field in ('price', 'currency', 'rateKey', 'rateType', 'roomName',
                          'checkIn', 'checkOut', 'availabilityConfirmed'):
                item[field] = match.get(field)
            item['source'] = 'hotelbeds-availability'
        else:
            item['checkIn'], item['checkOut'] = check_in, check_out

    # Keep last fetched live-only hotel summaries available to the detail screen;
    # the content cache should ultimately be populated for that destination.
    for item in content:
        if item['source'] == 'hotelbeds-availability':
            cache.set('tour-hotel-detail:' + item['code'], item, CACHE_SECONDS)

    result = {'hotels': content, 'tourHotelCount': len(content),
              'limited': len(content) >= MAX_CANDIDATES,
              'liveAvailabilityChecked': bool(hotelbeds.configured() and not warning),
              'warning': warning, 'checkIn': check_in, 'checkOut': check_out}
    if not warning:
        cache.set(key, result, CACHE_SECONDS)
    return result


def hotel_content_detail(code: str) -> dict[str, Any]:
    try:
        hotel = Hotel.objects.prefetch_related('images').get(code=int(code))
    except (ValueError, TypeError, Hotel.DoesNotExist) as exc:
        live = cache.get('tour-hotel-detail:' + code)
        if live is not None:
            return {**live, 'imageUrl': None}
        raise LookupError('Hotel details are not in the imported Hotelbeds content catalogue') from exc
    result = _content_hotel(hotel)
    result['imageUrl'] = result['imageUrls'][0] if result['imageUrls'] else None

    # Get star ratings from the database
    result['fullStars'] = hotel.fullStars
    result['halfStars'] = hotel.halfStars

    return result
