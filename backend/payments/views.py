from django.shortcuts import render

import json

import stripe
from django.conf import settings
from django.http import HttpResponse
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from stripe import StripeClient





client = StripeClient(settings.STRIPE_SECRET_KEY)


@require_POST
def create_checkout_session(request):
    try:
        data = json.loads(request.body)

        # Example only, get booking from database when implemented?
        booking_id = data["booking_id"]

        price = 119.00

        session = client.v1.checkout.sessions.create({
            "mode": "payment",

            "line_items": [
                {
                    "price_data": {
                        "currency": "aud",

                        "product_data": {
                            "name": "Hotel booking",
                        },

                        # Must use cents when using AUD
                        "unit_amount": int(price * 100),
                    },

                    "quantity": 1,
                }
            ],

            "success_url":
                "{DJANGO_SERVER_URL}/payment/success"
                "?session_id={CHECKOUT_SESSION_ID}",

            "cancel_url":
                "{DJANGO_SERVER_URL}/payment/cancel",

            "client_reference_id": str(booking_id),

            "metadata": {
                "booking_id": str(booking_id),
            },

            "submit_type": "book",
        })

        return JsonResponse({
            "checkout_url": session.url,
            "session_id": session.id,
        })

    except Exception as e:
        return JsonResponse({
            "error": str(e),
        }, status=400)


@csrf_exempt
def stripe_webhook(request):
    payload = request.body

    signature = request.META.get(
        "HTTP_STRIPE_SIGNATURE"
    )

    try:
        event = stripe.Webhook.construct_event(
            payload,
            signature,
            settings.STRIPE_WEBHOOK_SECRET,
        )

    except ValueError:
        return HttpResponse(status=400)

    except stripe.error.SignatureVerificationError:
        return HttpResponse(status=400)

    if event["type"] == "checkout.session.completed":
        session = event["data"]["object"]

        booking_id = session["metadata"]["booking_id"]

        print(
            f"Payment completed for booking {booking_id}"
        )



    return HttpResponse(status=200)