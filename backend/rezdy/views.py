from django.shortcuts import render

# Create your views here.
import os
import requests
from django.http import JsonResponse


def rezdy_test(request):
    if request.method != "GET":
        return JsonResponse(
            {
                "error": "Only GET requests are allowed"
            },
            status=405
        )

    url = "https://api.rezdy-staging.com/v1/products/marketplace"

    headers = {
        "apiKey": os.environ["REZDY_API_KEY"]
    }

    response = requests.get(url, headers=headers)

    return JsonResponse(
        response.json(),
        status=response.status_code
    )