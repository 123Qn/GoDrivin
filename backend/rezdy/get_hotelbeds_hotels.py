from rezdy.models import (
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
    HotelWildcard
)

from .hotel_import import save_hotels

import os
from  rezdy.utils.secretGen import generate_signature
import requests
import secrets
from django.http import JsonResponse
from rest_framework.views import APIView
from rest_framework.response import Response

import time


def get_hotelbeds_hotels(request):
    if request.method != "GET":
        return JsonResponse(
            {"error": "Only GET requests are allowed"},
            status=405
        )

    url = "https://api.test.hotelbeds.com/hotel-content-api/1.0/hotels"

    api_key = os.environ["HOTELBEDS_API_KEY"]
    secret = os.environ["HOTELBEDS_SECRET"]

    # Destinations to retrieve
    destinations = ["SYD", "SC9", "AU1"] # SC9: South Coast - NSW, AU1: Byron Bay & North Coast - NSW

    all_hotels = []
    total_stored = 0

    for destination_code in destinations:
        headers = {
            "Api-Key": api_key,
            "X-Signature": generate_signature(api_key, secret),
            "Accept": "application/json",
            "Accept-Encoding": "gzip",
        }

        params = {
            "fields": "all",
            "language": "ENG",
            "from": 1,
            "to": 1000,
            "destinationCode": destination_code,
        }

        start_time = time.perf_counter()

        response = requests.get(
            url,
            headers=headers,
            params=params,
            timeout=60
        )

        if response.status_code != 200:
            try:
                error_data = response.json()
            except ValueError:
                error_data = {"error": response.text}

            return JsonResponse(
                {
                    "destinationCode": destination_code,
                    "details": error_data
                },
                status=response.status_code
            )

        data = response.json()

        json_time = time.perf_counter() - start_time
        print(f"JSON parsing: {json_time:.2f} seconds")
        start_time = time.perf_counter()

        # Store hotels for this destination in database
        count = save_hotels(data)
        total_stored += count

        # print(
        #     f"{destination_code}: {count} new hotels "
        #     f"were stored in the database."
        # )

        # Combine hotel results from both destinations
        all_hotels.extend(data.get("hotels", []))

        database_time = time.perf_counter() - start_time
        print(f"Database import: {database_time:.2f} seconds")
        print(f"New hotels stored: {count}")

    print(f"Total new hotels stored: {total_stored}")

    return JsonResponse({
        "message": "Hotel import completed",
        "totalStored": total_stored
    })


