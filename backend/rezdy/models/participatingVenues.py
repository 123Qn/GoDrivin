from django.db import models

# Hotels that partner with GoDrivin (samples for now)
class ParticipatingVenue(models.Model):
    name = models.TextField(unique=True)
    address = models.TextField()
    phone = models.TextField()
    latitude = models.DecimalField(max_digits=12, decimal_places=8)
    longitude = models.DecimalField(max_digits=12, decimal_places=8)
    originalPrice = models.DecimalField(max_digits=10, decimal_places=2)
    specialPrice = models.DecimalField(max_digits=10, decimal_places=2)