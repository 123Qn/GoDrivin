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

# #############################################################################
import secrets
import string
import requests
from rezdy.hotelbeds import HotelbedsError, check_rate, create_booking, hotel_detail
from rezdy.models import Hotel
from .models import HotelBooking

# Max price increase accepted between what the app showed and what we charge, and between payment and booking (2%).
PRICE_TOLERANCE = Decimal("1.02")

def _new_order_number() -> str:
    """Short, readable booking number shown to the customer, e.g. "HK7M2Q9"."""
    chars = string.ascii_uppercase + string.digits
    while True:
        code = "H" + "".join(secrets.choice(chars) for _ in range(6))
        if not HotelBooking.objects.filter(order_number=code).exists():
            return code

# OVERRIDES create_checkout_session() above.
# Changes compared to the original:
#   1. SECURITY: price and rateKey come from Hotelbeds on the server, never from the app (the old version charged whatever "amount" the client sent).
#   2. Always runs CheckRates so the customer pays a price Hotelbeds will accept.
#   3. Saves a HotelBooking (PENDING_PAYMENT) before payment, so the webhook /
#      success screen has the rateKey and guest details to book after payment.
#   4. Stripe page shows the real hotel name, room and dates, in Hotelbeds' currency.
# Request body sent by the app is unchanged: hotel_code, amount, check_in,
# check_out, guest{first_name,last_name,email,phone}. "booking_id" is ignored.

@csrf_exempt  # EXEMPT FOR TESTING PURPOSES ONLY. Don't leave payment APIs unsecured in production
@require_POST
def create_checkout_session(request):
    try:
        data = json.loads(request.body)
    except ValueError:
        return JsonResponse({"error": "Invalid JSON"}, status=400)

    guest = data.get("guest") or {}
    if not (guest.get("first_name") and guest.get("last_name") and guest.get("email")):
        return JsonResponse({"error": "Guest name and email are required"}, status=400)

    hotel_code = str(data.get("hotel_code") or "")
    if not hotel_code:
        return JsonResponse({"error": "hotel_code is required"}, status=400)


    # ------------------------------------------------------------------------
    demo_mode = getattr(settings, "STRIPE_DEMO_MODE", False)

    if demo_mode:
        # Require Stripe test mode for demonstration payments.
        if not (settings.STRIPE_SECRET_KEY or "").startswith("sk_test_"):
            return JsonResponse(
                {"error": "Demo payments require Stripe test credentials"},
                status=503,
            )


        # Look up the selected hotel in PostgreSQL.
        try:
            db_hotel = Hotel.objects.get(code=hotel_code)
        except (Hotel.DoesNotExist, ValueError):
            return JsonResponse(
                {"error": "Hotel not found in database"},
                status=404,
            )

        # Get the demonstration price sent by React Native.
        try:
            price = Decimal(str(data["amount"]))
        except (KeyError, TypeError, InvalidOperation):
            return JsonResponse(
                {"error": "Invalid demonstration price"},
                status=400,
            )

        # Validate the expected demo price range ($200–$400).
        if (
            not price.is_finite()
            or not Decimal("200") <= price <= Decimal("400")
            or price != price.to_integral_value()
        ):
            return JsonResponse(
                {"error": "Demo price must be a whole dollar amount between $200 and $400"},
                status=400,
            )

        price = price.quantize(Decimal("0.01"))
        currency = "AUD"
        rate_key = ""


        hotel = {
            "name": db_hotel.name,
            "address": str(getattr(db_hotel, "address", "") or ""),
            "roomName": "Demo room",
            "checkIn": data.get("check_in") or "",
            "checkOut": data.get("check_out") or "",
        }

    else:
        # Existing Hotelbeds booking behaviour.
        try:
            hotel = hotel_detail(
                hotel_code,
                data.get("check_in") or None,
                data.get("check_out") or None
            )

            price = hotel.get("price")
            rate_key = hotel.get("rateKey") or ""
            currency = (hotel.get("currency") or "AUD").upper()

            if rate_key:
                checked = check_rate(rate_key)
                price, rate_key = checked["price"], checked["rateKey"]
                currency = (
                    checked["currency"] or currency
                ).upper()

        except LookupError:
            return JsonResponse(
                {"error": "Hotel is no longer available"},
                status=404,
            )
        except ValueError:
            return JsonResponse(
                {"error": "Invalid hotel code"},
                status=400,
            )
        except (requests.RequestException, HotelbedsError):
            return JsonResponse(
                {"error": "Could not verify price, please try again"},
                status=502,
            )

        if price is None:
            return JsonResponse(
                {"error": "No bookable price for this hotel"},
                status=409,
            )

        price = Decimal(str(price))

        # Price validation is only needed for live hotel rates.
        try:
            shown_amount = Decimal(str(data.get("amount")))
        except (InvalidOperation, TypeError):
            return JsonResponse(
                {"error": "amount is required"},
                status=400,
            )

        if price > shown_amount * PRICE_TOLERANCE:
            return JsonResponse({
                "code": "PRICE_CHANGED",
                "error": (
                    f"The price has changed to {currency} {price:.2f}. "
                    "Please go back and review again."
                ),
                "newPrice": float(price),
                "currency": currency,
            }, status=409)

    booking = HotelBooking.objects.create(
        order_number=_new_order_number(),
        hotel_code=hotel_code,
        hotel_name=hotel.get("name") or "Hotel booking",
        address=hotel.get("address") or "",
        room_name=hotel.get("roomName") or "",
        rate_key=rate_key,
        check_in=hotel.get("checkIn") or "",
        check_out=hotel.get("checkOut") or "",
        price=price,
        currency=currency,
        guest_first_name=guest["first_name"],
        guest_last_name=guest["last_name"],
        guest_email=guest["email"],
        guest_phone=guest.get("phone") or "",
    )

    description = " · ".join(p for p in [
        booking.room_name,
        f"{booking.check_in} → {booking.check_out}" if booking.check_in else "",
    ] if p)
    product_data = {"name": booking.hotel_name}
    if description:
        product_data["description"] = description

    try:
        session = client.v1.checkout.sessions.create({
            "mode": "payment",
            "line_items": [{
                "price_data": {
                    "currency": booking.currency.lower(),
                    "product_data": product_data,
                    "unit_amount": int((booking.price * 100).quantize(Decimal("1"))),
                },
                "quantity": 1,
            }],
            "success_url": f"{settings.DJANGO_SERVER_URL}/api/payment/success/?session_id={{CHECKOUT_SESSION_ID}}",
            "cancel_url": "https://example.com/payment/cancel",
            "customer_email": booking.guest_email,
            "client_reference_id": booking.order_number,
            "metadata": {
                "order_number": booking.order_number,
                "demo_mode": "true" if demo_mode else "false",
            },
            "submit_type": "book",
        })
    except Exception as e:
        booking.status = "FAILED"
        booking.error_message = f"Stripe session failed: {e}"
        booking.save()
        return JsonResponse({"error": "Could not start payment"}, status=502)

    booking.stripe_session_id = session.id
    booking.save(update_fields=["stripe_session_id"])

    return JsonResponse({
        "checkout_url": session.url,
        "session_id": session.id,
        "order_number": booking.order_number,
    })
# NEW: the one place that finishes a booking after payment.
# Safe to call many times (success screen AND webhook): Hotelbeds is called once.
def finalize_booking(session_id: str) -> HotelBooking:
    booking = HotelBooking.objects.get(stripe_session_id=session_id)
    if booking.status == "PENDING_PAYMENT":
        session = client.v1.checkout.sessions.retrieve(session_id)
        if session.payment_status != "paid":
            return booking  # not paid yet
        # Atomic claim: if two requests arrive at the same time, only one passes.
        claimed = HotelBooking.objects.filter(pk=booking.pk, status="PENDING_PAYMENT").update(
            status="PAID", stripe_payment_intent=session.payment_intent or ""
        )
        if claimed:
            _book_on_hotelbeds(booking.pk)

    booking.refresh_from_db()
    return booking

# NEW: book on Hotelbeds; refund the customer if Hotelbeds rejects the booking.
def _book_on_hotelbeds(booking_pk: int) -> None:
    booking = HotelBooking.objects.get(pk=booking_pk)
    if not booking.rate_key:
        # Local demo hotel (ParticipatingVenue): no Hotelbeds call, fake confirmation.
        booking.status = "CONFIRMED"
        booking.hotelbeds_reference = f"DEMO-{booking.order_number}"
    else:
        try:
            # Re-check right before booking: prices can move between payment and booking.
            checked = check_rate(booking.rate_key)
            new_price = Decimal(str(checked["price"]))
            # Only book if the current price is still within 2% of what the customer paid.
            if new_price > booking.price * PRICE_TOLERANCE:
                raise HotelbedsError(
                    f"Price increased from {booking.price} to {new_price} {booking.currency}"
                )
            result = create_booking(
                checked["rateKey"], booking.guest_first_name, booking.guest_last_name, booking.order_number
            )
            booking.rate_key = checked["rateKey"]
            booking.hotelbeds_reference = result.get("reference", "")
            booking.hotelbeds_response = result
            booking.status = "CONFIRMED"
        except Exception as e:
            # Customer paid but the room couldn't be booked -> refund
            booking.status = "FAILED"
            booking.error_message = str(e)
            try:
                client.v1.refunds.create({"payment_intent": booking.stripe_payment_intent})
                booking.status = "REFUNDED"
            except Exception as refund_error:
                booking.error_message += f" | Refund failed: {refund_error}"
    booking.save()
    _send_booking_email(booking)
# NEW: confirmation email built from the saved booking
# (hotel, room, dates, Go Drivin booking number and Hotelbeds reference).
# Replaces send_payment_confirmation_email() for the new flow; that one is kept above unchanged.
def _send_booking_email(booking: HotelBooking) -> None:
    # Send only once
    if not HotelBooking.objects.filter(pk=booking.pk, email_sent=False).update(email_sent=True):
        return

    if (
        booking.status == "CONFIRMED"
        and booking.hotelbeds_reference.startswith("DEMO-")
    ):
        subject = f"Demo payment confirmed – {booking.order_number}"

        body = f"""Hi {booking.guest_first_name},

Your demonstration payment was successful.

Hotel: {booking.hotel_name}
Payment amount: {booking.currency} {booking.price:.2f}
Demo reference: {booking.order_number}

This was a test payment only.
No real hotel reservation has been created.

Go Drivin
""" 
    
    
    elif booking.status == "CONFIRMED":
        subject = f"Booking confirmed – {booking.hotel_name} ({booking.order_number})"
        body = f"""Hi {booking.guest_first_name},
Thank you for booking with Go Drivin. Your stay is confirmed.

Hotel:        {booking.hotel_name}
Address:      {booking.address or '-'}
Room:         {booking.room_name or '-'}
Check-in:     {booking.check_in or '-'}
Check-out:    {booking.check_out or '-'}
Total paid:   {booking.currency} {booking.price:.2f}

Booking number:     {booking.order_number}
Hotel reference:    {booking.hotelbeds_reference}

Please show this email at check-in.

Go Drivin
"""
    elif booking.status == "REFUNDED":
        subject = f"Booking could not be completed – {booking.order_number}"
        body = f"""Hi {booking.guest_first_name},

Unfortunately the room at {booking.hotel_name} was no longer available at this price.
Your payment of {booking.currency} {booking.price:.2f} has been refunded.

Go Drivin
"""
    else:
        return  # FAILED without refund: handled manually, no automatic email

    try:
        send_mail(subject, body, None, [booking.guest_email], fail_silently=False)
        print(f"Booking email sent to {booking.guest_email}")
    except Exception as e:
        HotelBooking.objects.filter(pk=booking.pk).update(email_sent=False)  # allow a retry
        print(f"Failed to send booking email: {e}")

# OVERRIDES stripe_webhook() above.
# Change: instead of only sending an email, it finishes the booking on Hotelbeds
# (which then sends the email). Only runs when Stripe can reach the server
# (Stripe CLI "stripe listen" in dev, or a deployed server).
@csrf_exempt
def stripe_webhook(request):
    try:
        event = stripe.Webhook.construct_event(
            request.body,
            request.META.get("HTTP_STRIPE_SIGNATURE"),
            settings.STRIPE_WEBHOOK_SECRET,
        )
    except (ValueError, stripe.error.SignatureVerificationError):
        return HttpResponse(status=400)

    if event["type"] == "checkout.session.completed":
        try:
            finalize_booking(event["data"]["object"]["id"])
        except HotelBooking.DoesNotExist:
            print("Webhook: no HotelBooking for this session (old-style payment)")
        except Exception as e:
            print(f"Webhook: finalize failed: {e}")

    return HttpResponse(status=200)
# OVERRIDES send_confirmation_email() above.
# The app's payment-success screen already calls /api/payment/send-confirmation/,
# so this keeps the same URL and the same response shape the app expects
# ({"sent": true, "email": ...} on success, {"error": ...} otherwise).
# Change: it now finishes the booking on Hotelbeds first; the email (with the
# booking number and Hotelbeds reference) is sent as part of that.
@csrf_exempt
@require_POST
def send_confirmation_email(request):
    try:
        session_id = str(json.loads(request.body).get("session_id", ""))
    except ValueError:
        return JsonResponse({"error": "Invalid JSON"}, status=400)

    if not session_id.startswith("cs_"):
        return JsonResponse({"error": "Invalid session"}, status=400)

    try:
        booking = finalize_booking(session_id)
    except HotelBooking.DoesNotExist:
        return JsonResponse({"error": "Booking not found"}, status=404)
    except Exception as e:
        return JsonResponse({"error": f"Could not confirm booking: {e}"}, status=502)

    if booking.status == "CONFIRMED":
        return JsonResponse({
            "sent": True,
            "email": booking.guest_email,
            # Extra fields (the current app ignores them; useful for a future booking screen)
            "status": booking.status,
            "orderNumber": booking.order_number,
            "hotelbedsReference": booking.hotelbeds_reference,
        })

    if booking.status == "REFUNDED":
        return JsonResponse(
            {"error": "Sorry, the room was no longer available. Your payment has been refunded.",
             "status": booking.status},
            status=409,
        )

    if booking.status == "PENDING_PAYMENT":
        return JsonResponse(
            {"error": "Your payment is still processing. Please check again shortly.",
             "status": booking.status},
            status=409,
        )

    return JsonResponse(
        {"error": "Something went wrong with your booking. Our team will contact you.",
         "status": booking.status},
        status=502,
    )