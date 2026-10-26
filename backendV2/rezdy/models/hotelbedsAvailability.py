from django.db import models

from .hotelbedsHotels import Hotel, Room

# 6 tables for storing availability/rate data returned from the hotelbeds

class HotelAvailability(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="availabilities")

    # The stay dates are not in the hotel object itself; they come from the
    # top level of the availability response ("hotels.checkIn" / "hotels.checkOut").
    check_in = models.DateField()
    check_out = models.DateField()

    min_rate = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    max_rate = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3)

    # Rates go stale quickly, so record when this result was fetched
    fetched_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "hotel availabilities"
        ordering = ["-fetched_at"]

    def __str__(self):
        return f"{self.hotel} {self.check_in} to {self.check_out}"


class AvailableRoom(models.Model):
    availability = models.ForeignKey(HotelAvailability, on_delete=models.CASCADE, related_name="rooms")

    # Optional link to the static room content (Room table), if it has been
    # imported. room_code is kept separately so this works either way.
    room = models.ForeignKey(Room, on_delete=models.SET_NULL, null=True, blank=True,
                             related_name="available_rooms")
    room_code = models.CharField(max_length=50, help_text="e.g. 'DBL.ST'")
    name = models.CharField(max_length=255, blank=True)

    def __str__(self):
        return f"{self.room_code} - {self.name}"


class Rate(models.Model):
    available_room = models.ForeignKey(AvailableRoom, on_delete=models.CASCADE, related_name="rates")

    # Opaque key passed to the CheckRate / Booking APIs. Can be long, so TextField.
    rate_key = models.TextField()
    rate_class = models.CharField(max_length=10, blank=True, help_text="e.g. 'NOR', 'NRF'")
    rate_type = models.CharField(max_length=20, help_text="'BOOKABLE' or 'RECHECK'")

    net = models.DecimalField(max_digits=12, decimal_places=2)
    discount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    discount_pct = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    selling_rate = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)

    allotment = models.PositiveIntegerField(null=True, blank=True)
    rate_comments_id = models.CharField(max_length=50, blank=True)
    payment_type = models.CharField(max_length=20, blank=True, help_text="e.g. 'AT_WEB', 'AT_HOTEL'")
    packaging = models.BooleanField(null=True, blank=True)

    board_code = models.CharField(max_length=10, blank=True)
    board_name = models.CharField(max_length=100, blank=True)

    # Occupancy this rate was priced for
    rooms = models.PositiveSmallIntegerField(default=1, help_text="Number of rooms")
    adults = models.PositiveSmallIntegerField()
    children = models.PositiveSmallIntegerField(default=0)

    # From the "taxes" wrapper object (the list inside it goes in RateTax)
    taxes_all_included = models.BooleanField(null=True, blank=True)
    tax_scheme = models.CharField(max_length=20, blank=True)

    class Meta:
        ordering = ["net"]

    def __str__(self):
        return f"{self.board_code} {self.net} ({self.rate_type})"


class RateCancellationPolicy(models.Model):
    rate = models.ForeignKey(Rate, on_delete=models.CASCADE, related_name="cancellation_policies")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    # API key is "from", which is a Python keyword, so it is renamed here
    from_date = models.DateTimeField()

    class Meta:
        verbose_name_plural = "rate cancellation policies"
        ordering = ["from_date"]


class RateTax(models.Model):
    rate = models.ForeignKey(Rate, on_delete=models.CASCADE, related_name="taxes")
    tax_type = models.CharField(max_length=10, help_text="'TAX' or 'FEE'")
    sub_type = models.CharField(max_length=100, blank=True, help_text="e.g. 'City Tax'")
    included = models.BooleanField()

    # Some taxes are a fixed amount, some are a percentage (or both)
    amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, blank=True)

    client_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    client_currency = models.CharField(max_length=3, blank=True)

    class Meta:
        verbose_name_plural = "rate taxes"


class RateOffer(models.Model):
    rate = models.ForeignKey(Rate, on_delete=models.CASCADE, related_name="offers")
    code = models.CharField(max_length=20)
    name = models.CharField(max_length=255, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2, help_text="Usually negative")

    def __str__(self):
        return f"{self.name} ({self.amount})"