/*
The rezdy API with the demo key returns JSON data.
Each "product" contains ~30 fields, some of these have subfields.
The API docs say to implement some form of caching instead of calling the API
    on every request.
*/


CREATE TABLE products (
    id SERIAL PRIMARY KEY,

    product_type VARCHAR(50),
    name VARCHAR(255) NOT NULL,
    short_description TEXT,
    description TEXT,

    product_code VARCHAR(50) UNIQUE NOT NULL,
    internal_code VARCHAR(100),

    supplier_id INTEGER,
    supplier_alias VARCHAR(255),
    supplier_name VARCHAR(255),

    timezone VARCHAR(100),

    advertised_price DECIMAL(10, 2),
    currency VARCHAR(3),

    unit_label VARCHAR(100),
    unit_label_plural VARCHAR(100),

    quantity_required BOOLEAN,
    quantity_required_min INTEGER,
    quantity_required_max INTEGER,

    booking_mode VARCHAR(50),
    charter BOOLEAN,
    terms TEXT,

    latitude DECIMAL(10, 7),
    longitude DECIMAL(10, 7),

    confirm_mode VARCHAR(50),
    confirm_mode_min_participants INTEGER,

    agent_payment_type VARCHAR(50),
    max_commission_percent DECIMAL(5, 2),
    commission_includes_extras BOOLEAN,

    date_created TIMESTAMP WITH TIME ZONE,
    minimum_notice_minutes INTEGER,
    duration_minutes INTEGER,
    date_updated TIMESTAMP WITH TIME ZONE,

    pickup_id INTEGER,
    wait_listing_enabled BOOLEAN,
    is_api_booking_supported BOOLEAN,

    languages TEXT[],   -- correct table?
    tags TEXT[]         -- correct table?
);

CREATE TABLE product_price_options (
    id SERIAL PRIMARY KEY,

    product_id INTEGER NOT NULL
        REFERENCES products(id)
        ON DELETE CASCADE,

    rezdy_id INTEGER,
    price DECIMAL(10, 2),
    label VARCHAR(100),
    seats_used INTEGER,
    product_code VARCHAR(50)
);

CREATE TABLE product_images (
    id SERIAL PRIMARY KEY,

    product_id INTEGER NOT NULL
        REFERENCES products(id)
        ON DELETE CASCADE,

    rezdy_id INTEGER,
    item_url TEXT,
    thumbnail_url TEXT,
    medium_size_url TEXT,
    large_size_url TEXT
);

CREATE TABLE product_booking_fields (
    id SERIAL PRIMARY KEY,

    product_id INTEGER NOT NULL
        REFERENCES products(id)
        ON DELETE CASCADE,

    label VARCHAR(255),
    required_per_participant BOOLEAN,
    required_per_booking BOOLEAN,
    visible_per_participant BOOLEAN,
    visible_per_booking BOOLEAN,
    list_options TEXT,
    field_type VARCHAR(50)
);

CREATE TABLE product_locations (
    id SERIAL PRIMARY KEY,

    product_id INTEGER UNIQUE NOT NULL
        REFERENCES products(id)
        ON DELETE CASCADE,

    address_line VARCHAR(255),
    post_code VARCHAR(20),
    city VARCHAR(100),
    state VARCHAR(100),
    country_code VARCHAR(10),
    latitude DECIMAL(10, 7),
    longitude DECIMAL(10, 7)
);