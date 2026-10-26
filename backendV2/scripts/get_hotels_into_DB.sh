#!/bin/bash

# Accessing this URL will call the hotelbeds API and store the 
# hotel data in the database.
URL="http://127.0.0.1:8000/get-hotelbeds-hotels/"

echo "Fetching Hotelbeds hotels..."

curl --fail-with-body \
    --show-error \
    --silent \
    --write-out "HTTP status: %{http_code}\n" \
    "$URL"

# Add this to the above curl command to save JSON response to file:
# --output hotelbeds_response.json \

if [ $? -eq 0 ]; then
    echo "Hotel import request completed successfully."
else
    echo "Hotel import request failed."
    exit 1
fi