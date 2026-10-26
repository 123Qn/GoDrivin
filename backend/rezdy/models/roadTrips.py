from django.db import models

class RoadTrip(models.Model):
    name = models.TextField(unique=True)
    region = models.TextField()
    description = models.TextField()

class PointOfInterest(models.Model):
    roadTrip = models.ForeignKey(RoadTrip, on_delete=models.CASCADE, related_name="roadtrip_POIs")

    name = models.TextField(unique=True)
    description = models.TextField()
    latitude = models.DecimalField(max_digits=12, decimal_places=8)
    longitude = models.DecimalField(max_digits=12, decimal_places=8)