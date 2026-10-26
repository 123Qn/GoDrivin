from django.db import models


# This table is for demo activities. It will contain sample data, not data returned from Rezdy/hotelbeds

class Activity(models.Model):
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    price  = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    halfStars = models.IntegerField(null=True, blank=True)
    fullStars = models.IntegerField(null=True, blank=True)

    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100, blank=True)
    postal_code = models.CharField(max_length=20, blank=True)
    state_code = models.CharField(max_length=10, blank=True)
    country_code = models.CharField(max_length=2, blank=True)

    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    destination_code = models.CharField(max_length=10, blank=True)  # Based on hotelbeds destination codes
    zone_code = models.IntegerField(null=True, blank=True)  # Based on hotelbeds zone codes
