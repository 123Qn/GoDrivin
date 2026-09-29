import json
import stripe

from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.http import HttpResponse, JsonResponse
from django.views.decorators.http import require_POST
from django.views.decorators.csrf import csrf_exempt
from stripe import StripeClient


client = StripeClient(settings.STRIPE_SECRET_KEY)


@csrf_exempt  # EXEMPT FOR TESTING PURPOSES ONLY. Don't leave payment APIs unsecured in production
@require_POST
def create_checkout_session(request):
    try:
        data = json.loads(request.body)

        booking_id = data.get("booking_id", "test-booking")

        try:
            amount = Decimal(str(data["amount"]))
        except (KeyError, InvalidOperation):
            return JsonResponse(
                {"error": "A valid amount is required"},
                status=400,
            )

        if amount <= 0:
            return JsonResponse(
                {"error": "Amount must be greater than zero"},
                status=400,
            )

        # Stripe expects AUD amounts in cents
        amount_cents = int(amount * 100)

        session = client.v1.checkout.sessions.create({
            "mode": "payment",

            "line_items": [
                {
                    "price_data": {
                        "currency": "aud",

                        "product_data": {
                            "name": "Test payment",
                        },

                        "unit_amount": amount_cents,
                    },

                    "quantity": 1,
                }
            ],

            # Simple URLs for testing.
            # Replace these later with your app/site's real URLs.
            "success_url":
                f"{settings.DJANGO_SERVER_URL}/api/payment/success/"
                "?session_id={CHECKOUT_SESSION_ID}",

            "cancel_url":
                "https://example.com/payment/cancel",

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

# The success page after a successful stripe payment
def payment_success(request):
    session_id = request.GET.get("session_id", "")

    app_url = (
        f"godrivin://payment-success"
        f"?session_id={session_id}"
    )

    html = f"""
    <!DOCTYPE html>
    <html>
        <head>
            <title>Payment Successful</title>

            <script>
                window.onload = function() {{
                    window.location.href = "{app_url}";
                }};
            </script>
        </head>

        <body>
            <h1>Payment successful</h1>

            <p>Your payment has been completed successfully.</p>

            <p>
                <a href="{app_url}">
                    Return to Go Drivin
                </a>
            </p>
        </body>
    </html>
    """

    return HttpResponse(html)