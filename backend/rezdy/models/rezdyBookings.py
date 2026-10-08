from django.db import models
from .users import User

class Booking(models.Model):
    user = models.ForeignKey(User, to_field="providerUserID", on_delete=models.CASCADE, related_name="bookings")
    orderNumber = models.CharField(max_length=6,null=True,blank=True) # Rezdy docs examples contain numbers + letters
    
    # These might be unnessary? Rezdy docs says you can get all booking info with GET + orderNumber
    status = models.TextField() # e.g. CONFIRMED
    dateCreated = models.DateTimeField(auto_now_add=True) # I changed for autoadd, so that this date is automatically assigned on
    dateConfirmed = models.DateTimeField(null=True,blank=True)
    datePaid = models.DateTimeField(null=True,blank=True)