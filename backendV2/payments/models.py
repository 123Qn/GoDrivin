from django.db import models


class HotelBooking(models.Model):
    """One hotel booking made through the app.

    Saved BEFORE the Stripe payment (status PENDING_PAYMENT) so that, after the
    payment, the server still has the rateKey and guest details to book on Hotelbeds.

    Status flow:
        PENDING_PAYMENT -> PAID -> CONFIRMED
                                -> FAILED -> REFUNDED   (Hotelbeds rejected the booking)
    """

    order_number = models.CharField(max_length=10, unique=True)  # Go Drivin booking number, e.g. "HK7M2Q9"
    status = models.CharField(max_length=20, default="PENDING_PAYMENT")

    # Room (taken from Hotelbeds by the server, never from the app)
    hotel_code = models.CharField(max_length=50)
    hotel_name = models.CharField(max_length=255)
    address = models.TextField(blank=True)
    room_name = models.CharField(max_length=255, blank=True)
    rate_key = models.TextField(blank=True)  # empty for local demo hotels
    check_in = models.CharField(max_length=10, blank=True)
    check_out = models.CharField(max_length=10, blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3, default="AUD")

    # Guest
    guest_first_name = models.CharField(max_length=100)
    guest_last_name = models.CharField(max_length=100)
    guest_email = models.EmailField()
    guest_phone = models.CharField(max_length=30, blank=True)

    # Stripe
    stripe_session_id = models.CharField(max_length=255, blank=True, db_index=True)
    stripe_payment_intent = models.CharField(max_length=255, blank=True)

    # Hotelbeds
    hotelbeds_reference = models.CharField(max_length=50, blank=True)  # e.g. "102-1234567"
    hotelbeds_response = models.JSONField(null=True, blank=True)       # full Hotelbeds booking response
    error_message = models.TextField(blank=True)                       # why a booking FAILED / was REFUNDED

    email_sent = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.order_number} - {self.hotel_name} ({self.status})"