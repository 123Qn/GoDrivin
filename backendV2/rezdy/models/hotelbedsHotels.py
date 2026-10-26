from django.db import models


# 12 tables for storing hotel data returned from hotelbeds API.
# "Hotel" is the main table, the others are for the nested data.

# Main hotel table
class Hotel(models.Model):
    code = models.PositiveIntegerField(unique=True, help_text="Hotel code from the API")
    giata_code = models.PositiveIntegerField(null=True, blank=True)
    license = models.CharField(max_length=50, blank=True)

    name = models.CharField(max_length=255)
    name_language_code = models.CharField(max_length=10, blank=True)
    description = models.TextField(blank=True)
    description_language_code = models.CharField(max_length=10, blank=True)

    # These three are for demo data. The API call that returns the real price and stars is
    #    based on live hotel availablility, which is a problem when doing live 
    #    demonstrations. (No available rooms = no data returned)
    price  = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    halfStars = models.IntegerField(null=True, blank=True)
    fullStars = models.IntegerField(null=True, blank=True)

    s2c = models.CharField(max_length=10, blank=True, help_text="e.g. '4*'")
    accommodation_type_code = models.CharField(max_length=20, blank=True)
    category_code = models.CharField(max_length=20, blank=True)
    category_group_code = models.CharField(max_length=20, blank=True)
    chain_code = models.CharField(max_length=20, blank=True)
    ranking = models.IntegerField(null=True, blank=True)
    exclusive_deal = models.IntegerField(null=True, blank=True)

    # Code lists (e.g. ["BB", "HB"] and [12, 37])
    board_codes = models.JSONField(default=list, blank=True)
    segment_codes = models.JSONField(default=list, blank=True)

    address = models.CharField(max_length=255, blank=True)
    address_language_code = models.CharField(max_length=10, blank=True)
    city = models.CharField(max_length=100, blank=True)
    city_language_code = models.CharField(max_length=10, blank=True)
    postal_code = models.CharField(max_length=20, blank=True)
    country_code = models.CharField(max_length=2, blank=True)
    state_code = models.CharField(max_length=10, blank=True)
    destination_code = models.CharField(max_length=10, blank=True)
    zone_code = models.IntegerField(null=True, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    email = models.EmailField(blank=True)
    web = models.CharField(max_length=255, blank=True)

    last_update = models.DateField(null=True, blank=True)

    def __str__(self):
        return f"{self.name} ({self.code})"


class HotelPhone(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="phones")
    # Have to store as text so that leading zeros / '+' prefixes are not lost
    phone_number = models.CharField(max_length=30)
    phone_type = models.CharField(max_length=30, blank=True)

    def __str__(self):
        return f"{self.phone_type}: {self.phone_number}"



# Hotel-level facilities, points of interest, issues, terminals
class HotelFacility(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="facilities")
    facility_code = models.IntegerField()
    facility_group_code = models.IntegerField()
    facility_name = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    description_language_code = models.CharField(max_length=10, blank=True)

    order = models.IntegerField(null=True, blank=True)
    number = models.IntegerField(null=True, blank=True)
    distance = models.IntegerField(null=True, blank=True)

    age_from = models.IntegerField(null=True, blank=True)
    age_to = models.IntegerField(null=True, blank=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, blank=True)
    application_type = models.CharField(max_length=10, blank=True)

    date_from = models.DateField(null=True, blank=True)
    date_to = models.DateField(null=True, blank=True)
    time_from = models.TimeField(null=True, blank=True)
    time_to = models.TimeField(null=True, blank=True)

    ind_fee = models.BooleanField(null=True, blank=True)
    ind_logic = models.BooleanField(null=True, blank=True)
    ind_yes_or_no = models.BooleanField(null=True, blank=True)
    voucher = models.BooleanField(null=True, blank=True)
    certification_level = models.CharField(max_length=50, blank=True)

    class Meta:
        verbose_name_plural = "hotel facilities"
        ordering = ["order"]


class HotelInterestPoint(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="interest_points")
    poi_name = models.CharField(max_length=255)
    distance = models.IntegerField(null=True, blank=True, help_text="Metres")
    facility_code = models.IntegerField(null=True, blank=True)
    facility_group_code = models.IntegerField(null=True, blank=True)
    fee = models.BooleanField(null=True, blank=True)
    order = models.IntegerField(null=True, blank=True)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.poi_name


class HotelIssue(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="issues")
    issue_code = models.CharField(max_length=100) #Changed from 20 to 100
    issue_type = models.CharField(max_length=100) #Changed from 50 to 100
    description = models.TextField(blank=True)
    description_language_code = models.CharField(max_length=10, blank=True)
    date_from = models.DateField(null=True, blank=True)
    date_to = models.DateField(null=True, blank=True)
    alternative = models.BooleanField(null=True, blank=True)
    order = models.IntegerField(null=True, blank=True)

    class Meta:
        ordering = ["order"]


class HotelTerminal(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="terminals")
    terminal_code = models.CharField(max_length=10)
    terminal_type = models.CharField(max_length=10, blank=True)
    name = models.CharField(max_length=255, blank=True)
    name_language_code = models.CharField(max_length=10, blank=True)
    description = models.TextField(blank=True)
    description_language_code = models.CharField(max_length=10, blank=True)
    distance = models.IntegerField(null=True, blank=True)



class HotelImage(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="images")
    path = models.CharField(max_length=500)
    image_type_code = models.CharField(max_length=20, blank=True)

    # "type": {"code": ..., "description": {...}}
    type_code = models.CharField(max_length=20, blank=True)
    type_description = models.CharField(max_length=255, blank=True)
    type_description_language_code = models.CharField(max_length=10, blank=True)

    room_code = models.CharField(max_length=50, blank=True)
    room_type = models.CharField(max_length=20, blank=True)
    characteristic_code = models.CharField(max_length=20, blank=True)
    pms_room_code = models.CharField(max_length=50, blank=True)

    order = models.IntegerField(null=True, blank=True)
    visual_order = models.IntegerField(null=True, blank=True)

    class Meta:
        ordering = ["visual_order", "order"]


class Room(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="rooms")
    room_code = models.CharField(max_length=50)
    room_type = models.CharField(max_length=20, blank=True)
    characteristic_code = models.CharField(max_length=20, blank=True)
    description = models.CharField(max_length=255, blank=True)
    pms_room_code = models.CharField(max_length=50, blank=True)
    is_parent_room = models.BooleanField(default=False)

    min_adults = models.PositiveSmallIntegerField(null=True, blank=True)
    max_adults = models.PositiveSmallIntegerField(null=True, blank=True)
    max_children = models.PositiveSmallIntegerField(null=True, blank=True)
    min_pax = models.PositiveSmallIntegerField(null=True, blank=True)
    max_pax = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["hotel", "room_code"], name="unique_room_per_hotel"),
        ]

    def __str__(self):
        return f"{self.room_code} - {self.description}"


class RoomFacility(models.Model):
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name="room_facilities")
    facility_code = models.IntegerField()
    facility_group_code = models.IntegerField()
    description = models.TextField(blank=True)
    description_language_code = models.CharField(max_length=10, blank=True)
    number = models.IntegerField(null=True, blank=True)
    order = models.IntegerField(null=True, blank=True)
    ind_fee = models.BooleanField(null=True, blank=True)
    ind_logic = models.BooleanField(null=True, blank=True)
    ind_yes_or_no = models.BooleanField(null=True, blank=True)
    voucher = models.BooleanField(null=True, blank=True)

    class Meta:
        verbose_name_plural = "room facilities"
        ordering = ["order"]


class RoomStay(models.Model):
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name="room_stays")
    stay_type = models.CharField(max_length=20)
    description = models.CharField(max_length=255, blank=True)
    order = models.IntegerField(null=True, blank=True)

    class Meta:
        ordering = ["order"]


class RoomStayFacility(models.Model):
    room_stay = models.ForeignKey(RoomStay, on_delete=models.CASCADE, related_name="room_stay_facilities")
    facility_code = models.IntegerField()
    facility_group_code = models.IntegerField()
    number = models.IntegerField(null=True, blank=True)
    description = models.TextField(blank=True, null=True)  # API may send null
    description_language_code = models.CharField(max_length=10, blank=True, null=True)

    class Meta:
        verbose_name_plural = "room stay facilities"


class HotelWildcard(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="wildcards")
    room_code = models.CharField(max_length=50)
    room_type = models.CharField(max_length=50, blank=True)
    characteristic_code = models.CharField(max_length=20, blank=True)
    hotel_room_description = models.CharField(max_length=255, blank=True)
    hotel_room_description_language_code = models.CharField(max_length=10, blank=True)