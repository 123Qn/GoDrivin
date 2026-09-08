from django.db import models


# The following 5 classes are all for storing the JSON API output:
#   Product, ProductPriceOption, ProductBookingField, ProductLocationAddress, and ProductImage.
# This is because some of the JSON data is nested (e.g. multiple pricing options per product), so multiple tables.

# optional fields require "null=True, blank=True" parameters

class Product(models.Model):
    productCode = models.TextField(unique=True) 

    productType = models.TextField()
    name = models.TextField()
    shortDescription = models.TextField()
    description = models.TextField()
    internalCode = models.TextField(null=True, blank=True)
    supplierId = models.IntegerField()
    supplierAlias = models.TextField()
    supplierName = models.TextField()
    timezone = models.TextField()
    advertisedPrice = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3)
    unitLabel = models.TextField()
    unitLabelPlural = models.TextField()
    quantityRequired = models.BooleanField()
    quantityRequiredMin = models.IntegerField(null=True, blank=True)
    quantityRequiredMax = models.IntegerField(null=True, blank=True)
    bookingMode = models.TextField()
    charter = models.BooleanField()
    terms = models.TextField(null=True, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    xeroAccount = models.TextField(null=True, blank=True)
    confirmMode = models.TextField(null=True, blank=True)
    confirmModeMinParticipants = models.IntegerField(null=True, blank=True)
    confirmModeMaxParticipants = models.IntegerField(null=True, blank=True)
    agentPaymentType = models.TextField()
    maxCommissionPercent = models.DecimalField(max_digits=5, decimal_places=2)
    commissionIncludesExtras = models.BooleanField()
    cancellationPolicyDays = models.IntegerField(null=True, blank=True)
    dateCreated = models.DateTimeField()
    minimumNoticeMinutes = models.IntegerField(null=True, blank=True)
    durationMinutes = models.IntegerField(null=True, blank=True)
    dateUpdated = models.DateTimeField(null=True, blank=True)
    pickupId = models.IntegerField(null=True, blank=True) 
    isApiBookingSupported = models.BooleanField()
    isMultiProductBookingSupported = models.BooleanField()


class ProductPriceOption(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="price_options")
    
    price = models.DecimalField(max_digits=10, decimal_places=2)
    label = models.TextField()
    productid = models.IntegerField() # in the JSON its "id", but Django won't allow that name
    seatsUsed = models.IntegerField()
    productCode = models.TextField()

    # Only 1 price option for each label
    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["product", "label"],
                name="unique_product_price_label"
            )
        ]


class ProductBookingField(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="booking_fields")
    
    label = models.TextField()
    requiredPerParticipant = models.BooleanField(null=True, blank=True)
    requiredPerBooking = models.BooleanField(null=True, blank=True)
    visiblePerParticipant = models.BooleanField(null=True, blank=True)
    visiblePerBooking = models.BooleanField(null=True, blank=True)
    fieldType = models.TextField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["product", "label"],
                name="unique_product_booking_label"
            )
        ]

class ProductImage(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="booking_images")
    
    imageid = models.IntegerField()  # in the JSON its "id", but Django won't allow that name

    itemUrl = models.TextField(null=True, blank=True)
    thumbnailUrl = models.TextField(null=True, blank=True)
    mediumSizeUrl = models.TextField(null=True, blank=True)
    largeSizeUrl = models.TextField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["product", "imageid"],
                name="unique_product_image"
            )
        ]

class ProductLocationAddress(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="location_addresses")

    addressLine = models.TextField(null=True, blank=True)
    postCost = models.TextField(null=True, blank=True)
    city = models.TextField(null=True, blank=True)
    state = models.TextField(null=True, blank=True)
    countryCode = models.TextField(null=True, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["product"],
                name="unique_product_location"
            )
        ]



#########################################################################################

# Other tables

class User(models.Model):
    providerUserID = models.TextField(unique=True) # The 3rd party login token (e.g. Google)
    provider = models.TextField()
    # No first name/last name? Counts as Personal Identifiable Information (PII)?

class Booking(models.Model):
    user = models.ForeignKey(User, to_field="providerUserID", on_delete=models.CASCADE, related_name="bookings")
    orderNumber = models.CharField(max_length=6,null=True,blank=True) # Rezdy docs examples contain numbers + letters
    
    # These might be unnessary? Rezdy docs says you can get all booking info with GET + orderNumber
    status = models.TextField() # e.g. CONFIRMED
    dateCreated = models.DateTimeField(auto_now_add=True) # I changed for autoadd, so that this date is automatically assigned on
    dateConfirmed = models.DateTimeField(null=True,blank=True)
    datePaid = models.DateTimeField(null=True,blank=True)
    
class ParticipatingVenue(models.Model):
    name = models.TextField(unique=True)
    address = models.TextField()
    phone = models.TextField()
    latitude = models.DecimalField(max_digits=12, decimal_places=8)
    longitude = models.DecimalField(max_digits=12, decimal_places=8)
    originalPrice = models.DecimalField(max_digits=10, decimal_places=2)
    specialPrice = models.DecimalField(max_digits=10, decimal_places=2)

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