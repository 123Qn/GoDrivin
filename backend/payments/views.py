import json
import stripe

from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.core.cache import cache  # ADDED
from django.core.mail import send_mail  # ADDED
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


# ADDED: send a confirmation email after a successful Stripe payment
def send_payment_confirmation_email(session):
    details = session["customer_details"] or {}
    to_email = details["email"]
    if not to_email:
        print("No customer email on session, skipping confirmation email")
        return

    amount = Decimal(session["amount_total"] or 0) / 100
    currency = (session["currency"] or "").upper()
    name = details["name"] or "there"
    booking_id = session["metadata"]["booking_id"]

    subject = f"Payment confirmed – booking {booking_id}"
    body = f"""Hi {name},

Thank you for booking with Go Drivin. We have received your payment.

Booking reference: {booking_id}
Total paid:        {currency} {amount:.2f}

Please keep this email for your records.

Go Drivin
"""
    send_mail(subject, body, None, [to_email], fail_silently=False)
    print(f"Confirmation email sent to {to_email}")


# RUN THIS ON DEV ENVIRONMENT so Stripe can reach the webhook:
# stripe listen --forward-to localhost:8000/api/stripe/webhook/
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

        # ADDED: email failure must not fail the webhook, otherwise Stripe keeps retrying
        try:
            send_payment_confirmation_email(session)
        except Exception as e:
            print(f"Failed to send confirmation email: {e}")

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


# ADDED: called by the app's payment-success screen to send the confirmation email
@csrf_exempt
@require_POST
def send_confirmation_email(request):
    try:
        session_id = str(json.loads(request.body).get("session_id", ""))
    except ValueError:
        return JsonResponse({"error": "Invalid JSON"}, status=400)

    if not session_id.startswith("cs_"):
        return JsonResponse({"error": "Invalid session"}, status=400)

    # SECURITY: never trust the app. Ask Stripe whether this session is really paid.
    try:
        session = client.v1.checkout.sessions.retrieve(session_id)
    except Exception:
        return JsonResponse({"error": "Session not found"}, status=404)

    if session.payment_status != "paid":
        return JsonResponse({"error": "Payment not completed"}, status=409)

    # Send only once, even if the screen is opened again.
    # The metadata flag survives server restarts; cache.add blocks two requests at the same moment.
    meta = session["metadata"].to_dict() if session["metadata"] else {}
    if meta.get("email_sent") == "true" or not cache.add(f"email_sent:{session_id}", True, 86400):
        return JsonResponse({"sent": False, "reason": "already_sent"})

    try:
        send_payment_confirmation_email(session)
    except Exception as e:
        cache.delete(f"email_sent:{session_id}")  # allow a retry
        return JsonResponse({"error": f"Could not send email: {e}"}, status=502)

    client.v1.checkout.sessions.update(session_id, {"metadata": {"email_sent": "true"}})
    return JsonResponse({"sent": True, "email": session["customer_details"]["email"]})