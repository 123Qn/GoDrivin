from django.db import models

# Create your models here.

class Product(models.Model):
    productType = models.TextField()
    name = models.TextField()
    shortDescription = models.TextField()
    description = models.TextField()
    productCode = models.TextField()
    internalCode = models.TextField()
    supplierId = models.IntegerField()
    supplierAlias = models.TextField()
    supplierName = models.TextField()
    timezone = models.TextField()
    advertisedPrice = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3)
    unitLabel = models.TextField()
    unitLabelPlural = models.TextField()
    quantityRequired = models.BooleanField()
    quantityRequiredMin = models.IntegerField()
    bookingMode = models.TextField()
    charter = models.BooleanField()
    terms = models.TextField()
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    xeroAccount = models.TextField()
    confirmMode = models.TextField()
    confirmModeMinParticipants = models.IntegerField()
    agentPaymentType = models.TextField()
    maxCommissionPercent = models.DecimalField(max_digits=5, decimal_places=2)
    commissionIncludesExtras = models.BooleanField()
    cancellationPolicyDays = models.IntegerField()
    dateCreated = models.DateTimeField()
    minimumNoticeMinutes = models.IntegerField()
    durationMinutes = models.IntegerField()
    dateUpdated = models.DateTimeField()
    pickupId = models.IntegerField()
    isApiBookingSupported = models.BooleanField()
    isMultiProductBookingSupported = models.BooleanField()


class ProductPriceOption(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="price_options")
    
    price = models.DecimalField(max_digits=10, decimal_places=2)
    label = models.TextField()
    id = models.IntegerField()
    seats_used = models.IntegerField()
    productCode = models.TextField()

class ProductBookingField(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="booking_fields")
    
    label = models.TextField()
    requiredPerParticipant = models.BooleanField()
    requiredPerBooking = models.BooleanField()
    visiblePerParticipant = models.BooleanField()
    visiblePerBooking = models.BooleanField()
    fieldType = models.TextField()


class ProductLocationAddress(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="location_addresses")

    addressLine = models.TextField()
    postCost = models.TextField()
    city = models.TextField()
    state = models.TextField()
    countryCode = models.TextField()
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)

class ProductImage(models.Model):
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="images"
    )
    item_url = models.URLField()
    thumbnail_url = models.URLField()
    medium_size_url = models.URLField()
    large_size_url = models.URLField()


# Languages and Tags?