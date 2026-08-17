/*
SQL commands used to create the database
  "sudo -u postgres psql"

We may need some kind of script to re-create/destory the database each time?
DROP DATABASE GoDrivinPrototypeDB;
DROP USER admin_user;

*/ 

CREATE DATABASE GoDrivinPrototypeDB;
CREATE USER admin_user WITH PASSWORD 'admin_password';
-- MAY NEED TO USE .env FILE TO STORE THIS PASSWORD INSTEAD

GRANT ALL PRIVILEGES ON DATABASE GoDrivinPrototypeDB TO admin_user;

/* Newer PostgreSQL may also need:
GRANT ALL ON SCHEMA public TO admin_user;
*/