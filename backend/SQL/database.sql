/*
This file contains the SQL commands used to create the database

We may need some kind of script to re-create/destory the database each time?
DROP DATABASE dbprototype;
REVOKE ALL ON SCHEMA public FROM admin;
DROP USER admin;

"sudo -u postgres psql"
"sudo -u postgres psql -d dbprototype"

*/ 

CREATE DATABASE dbprototype;
CREATE USER admin_user WITH PASSWORD 'admin_password';
GRANT ALL PRIVILEGES ON DATABASE dbprototype TO admin_user;

ALTER DATABASE dbprototype OWNER TO admin_user; -- This command fixed error messages

\connect dbprototype

-- Create a table for booking info
CREATE TABLE bookingOffers (
    id SERIAL PRIMARY KEY,
    venue_name VARCHAR(255) NOT NULL,
    address VARCHAR(500) NOT NULL,
    type VARCHAR(50) NOT NULL,
    regular_price DECIMAL(10, 2) NOT NULL,
    special_price DECIMAL(10, 2),
    expiry_date TIMESTAMP,
    description TEXT
);

-- Create a sample entry
INSERT INTO bookingOffers
    (venue_name, address, type, regular_price, special_price, expiry_date, description)
VALUES
    (
        'Test Venue',
        '123 George Street, Sydney, NSW',
        'Hotel',
        200.00,
        149.99,
        '2026-08-20 23:59:59',
        'Test Venue for mock database.'
    );

-- MAY NEED TO USE .env FILE TO STORE ADMIN PASSWORD INSTEAD


