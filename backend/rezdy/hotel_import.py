from decimal import Decimal, ROUND_HALF_UP
import random

from django.db import transaction

from .models import (
    Hotel,
    HotelPhone,
    HotelFacility,
    HotelInterestPoint,
    HotelIssue,
    HotelTerminal,
    HotelImage,
    Room,
    RoomFacility,
    RoomStay,
    RoomStayFacility,
    HotelWildcard,
)


# Small helpers for messy / missing API values
def _text(obj):
    """Split a {"content": ..., "languageCode": ...} object into two strings.
    Either key (or the whole object) may be missing."""
    obj = obj or {}
    return obj.get("content") or "", obj.get("languageCode") or ""


def _str(value):
    """CharFields in the models don't allow NULL, so use "" for missing values."""
    return "" if value is None else str(value)


def _coord(value):
    """Round coordinates to the 6 decimal places the model allows."""
    if value is None:
        return None
    return Decimal(str(value)).quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP)


def _date(value):
    """Empty strings aren't valid dates, so turn them into None."""
    return value or None


# Public functions
def save_hotels(data):
    """Create/update every hotel in a response. Returns number processed."""
    hotels = data.get("hotels", [])
    for hotel_json in hotels:
        save_hotel(hotel_json)
    return len(hotels)


@transaction.atomic # if anything fails partway through a hotel, none of that hotel's changes are saved
def save_hotel(h):
    """Create or update one hotel and replace all of its child rows."""
    name, name_lang = _text(h.get("name"))
    description, description_lang = _text(h.get("description"))
    address, address_lang = _text(h.get("address"))
    city, city_lang = _text(h.get("city"))
    coords = h.get("coordinates") or {}

    # Existing hotel fields from the API
    hotel_defaults = {
        "giata_code": h.get("giataCode"),
        "license": _str(h.get("license")),
        "name": name,
        "name_language_code": name_lang,
        "description": description,
        "description_language_code": description_lang,
        "s2c": _str(h.get("S2C")),
        "accommodation_type_code": _str(h.get("accommodationTypeCode")),
        "category_code": _str(h.get("categoryCode")),
        "category_group_code": _str(h.get("categoryGroupCode")),
        "chain_code": _str(h.get("chainCode")),
        "ranking": h.get("ranking"),
        "exclusive_deal": h.get("exclusiveDeal"),
        "board_codes": h.get("boardCodes") or [],
        "segment_codes": h.get("segmentCodes") or [],
        "address": address,
        "address_language_code": address_lang,
        "city": city,
        "city_language_code": city_lang,
        "postal_code": _str(h.get("postalCode")),
        "country_code": _str(h.get("countryCode")),
        "state_code": _str(h.get("stateCode")),
        "destination_code": _str(h.get("destinationCode")),
        "zone_code": h.get("zoneCode"),
        "latitude": _coord(coords.get("latitude")),
        "longitude": _coord(coords.get("longitude")),
        "email": _str(h.get("email")),
        "web": _str(h.get("web")),
        "last_update": _date(h.get("lastUpdate")),
    }

    hotel, created = Hotel.objects.update_or_create(
        code=h["code"],
        defaults=hotel_defaults,
        create_defaults={
            **hotel_defaults,
            "price": 100 + ((int(h["code"]) * 37) % 201),  # Stable POC demo price
            "halfStars": (int(h["code"]) // 3) % 2,  # Demo star rating
            "fullStars": 3 + (int(h["code"]) % 2),  # Demo star rating
        },
    )

    # Remove old child rows so they exactly match the latest API data.
    # Deleting rooms also deletes their facilities and stays (CASCADE).
    for related in (
        hotel.phones, hotel.facilities, hotel.interest_points, hotel.issues,
        hotel.terminals, hotel.images, hotel.rooms, hotel.wildcards,
    ):
        related.all().delete()

    # --- Phones -----------------------------------------------------------
    HotelPhone.objects.bulk_create([
        HotelPhone(
            hotel=hotel,
            phone_number=_str(p.get("phoneNumber")),
            phone_type=_str(p.get("phoneType")),
        )
        for p in h.get("phones", [])
    ])

    # --- Facilities -------------------------------------------------------
    facilities = []
    for f in h.get("facilities", []):
        desc, desc_lang = _text(f.get("description"))
        facilities.append(HotelFacility(
            hotel=hotel,
            facility_code=f.get("facilityCode"),
            facility_group_code=f.get("facilityGroupCode"),
            facility_name=_str(f.get("facilityName")),
            description=desc,
            description_language_code=desc_lang,
            order=f.get("order"),
            number=f.get("number"),
            distance=f.get("distance"),
            age_from=f.get("ageFrom"),
            age_to=f.get("ageTo"),
            amount=f.get("amount"),
            currency=_str(f.get("currency")),
            application_type=_str(f.get("applicationType")),
            date_from=_date(f.get("dateFrom")),
            date_to=_date(f.get("dateTo")),
            time_from=_date(f.get("timeFrom")),
            time_to=_date(f.get("timeTo")),
            ind_fee=f.get("indFee"),
            ind_logic=f.get("indLogic"),
            ind_yes_or_no=f.get("indYesOrNo"),
            voucher=f.get("voucher"),
            certification_level=_str(f.get("certificationLevel")),
        ))
    HotelFacility.objects.bulk_create(facilities)

    # --- Points of interest -----------------------------------------------
    HotelInterestPoint.objects.bulk_create([
        HotelInterestPoint(
            hotel=hotel,
            poi_name=_str(p.get("poiName")),
            distance=p.get("distance"),
            facility_code=p.get("facilityCode"),
            facility_group_code=p.get("facilityGroupCode"),
            fee=p.get("fee"),
            order=p.get("order"),
        )
        for p in h.get("interestPoints", [])
    ])

    # --- Issues -----------------------------------------------------------
    issues = []
    for i in h.get("issues", []):
        desc, desc_lang = _text(i.get("description"))
        issues.append(HotelIssue(
            hotel=hotel,
            issue_code=_str(i.get("issueCode")),
            issue_type=_str(i.get("issueType")),
            description=desc,
            description_language_code=desc_lang,
            date_from=_date(i.get("dateFrom")),
            date_to=_date(i.get("dateTo")),
            alternative=i.get("alternative"),
            order=i.get("order"),
        ))
    HotelIssue.objects.bulk_create(issues)

    # --- Terminals --------------------------------------------------------
    terminals = []
    for t in h.get("terminals", []):
        t_name, t_name_lang = _text(t.get("name"))
        desc, desc_lang = _text(t.get("description"))
        terminals.append(HotelTerminal(
            hotel=hotel,
            terminal_code=_str(t.get("terminalCode")),
            terminal_type=_str(t.get("terminalType")),
            name=t_name,
            name_language_code=t_name_lang,
            description=desc,
            description_language_code=desc_lang,
            distance=t.get("distance"),
        ))
    HotelTerminal.objects.bulk_create(terminals)

    # --- Images -----------------------------------------------------------
    images = []
    for img in h.get("images", []):
        img_type = img.get("type") or {}
        type_desc, type_desc_lang = _text(img_type.get("description"))
        images.append(HotelImage(
            hotel=hotel,
            path=_str(img.get("path")),
            image_type_code=_str(img.get("imageTypeCode")),
            type_code=_str(img_type.get("code")),
            type_description=type_desc,
            type_description_language_code=type_desc_lang,
            room_code=_str(img.get("roomCode")),
            room_type=_str(img.get("roomType")),
            characteristic_code=_str(img.get("characteristicCode")),
            pms_room_code=_str(img.get("PMSRoomCode")),
            order=img.get("order"),
            visual_order=img.get("visualOrder"),
        ))
    HotelImage.objects.bulk_create(images)

    # --- Rooms (and their nested facilities / stays) ----------------------
    # Create all rooms for this hotel in a single batch. PostgreSQL returns
    # their primary keys, allowing child records to reference the new rooms.
    rooms_json = h.get("rooms", []) or []
    rooms = Room.objects.bulk_create([
        Room(
            hotel=hotel,
            room_code=_str(r.get("roomCode")),
            room_type=_str(r.get("roomType")),
            characteristic_code=_str(r.get("characteristicCode")),
            description=_str(r.get("description")),
            pms_room_code=_str(r.get("PMSRoomCode")),
            is_parent_room=bool(r.get("isParentRoom")),
            min_adults=r.get("minAdults"),
            max_adults=r.get("maxAdults"),
            max_children=r.get("maxChildren"),
            min_pax=r.get("minPax"),
            max_pax=r.get("maxPax"),
        )
        for r in rooms_json
    ], batch_size=500)

    room_facilities = []
    room_stays = []
    room_stays_json = []

    for r, room in zip(rooms_json, rooms):
        for f in r.get("roomFacilities", []) or []:
            desc, desc_lang = _text(f.get("description"))
            room_facilities.append(RoomFacility(
                room=room,
                facility_code=f.get("facilityCode"),
                facility_group_code=f.get("facilityGroupCode"),
                description=desc,
                description_language_code=desc_lang,
                number=f.get("number"),
                order=f.get("order"),
                ind_fee=f.get("indFee"),
                ind_logic=f.get("indLogic"),
                ind_yes_or_no=f.get("indYesOrNo"),
                voucher=f.get("voucher"),
            ))

        for s in r.get("roomStays", []) or []:
            room_stays.append(RoomStay(
                room=room,
                stay_type=_str(s.get("stayType")),
                description=_str(s.get("description")),
                order=s.get("order"),
            ))
            room_stays_json.append(s)

    RoomFacility.objects.bulk_create(room_facilities, batch_size=500)
    room_stays = RoomStay.objects.bulk_create(room_stays, batch_size=500)

    stay_facilities = []
    for s, stay in zip(room_stays_json, room_stays):
        for f in s.get("roomStayFacilities", []) or []:
            desc, desc_lang = _text(f.get("description"))
            stay_facilities.append(RoomStayFacility(
                room_stay=stay,
                facility_code=f.get("facilityCode"),
                facility_group_code=f.get("facilityGroupCode"),
                number=f.get("number"),
                description=desc,
                description_language_code=desc_lang,
            ))
    RoomStayFacility.objects.bulk_create(stay_facilities, batch_size=500)

    # --- Wildcards --------------------------------------------------------
    wildcards = []
    for w in h.get("wildcards", []):
        desc, desc_lang = _text(w.get("hotelRoomDescription"))
        wildcards.append(HotelWildcard(
            hotel=hotel,
            room_code=_str(w.get("roomCode")),
            room_type=_str(w.get("roomType")),
            characteristic_code=_str(w.get("characteristicCode")),
            hotel_room_description=desc,
            hotel_room_description_language_code=desc_lang,
        ))
    HotelWildcard.objects.bulk_create(wildcards)

    return hotel