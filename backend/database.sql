/*
SQL commands used to create the database
  "sudo -u postgres psql"

We may need some kind of script to re-create/destory the database each time?
DROP DATABASE dbprototype;
REVOKE ALL ON SCHEMA public FROM admin;
DROP USER admin;

*/ 

CREATE DATABASE dbprototype;
CREATE USER admin_user WITH PASSWORD 'admin_password';
GRANT ALL PRIVILEGES ON DATABASE dbprototype TO admin_user;



ALTER DATABASE dbprototype OWNER TO admin_user; -- This command fixed error messages


-- MAY NEED TO USE .env FILE TO STORE  PASSWORD INSTEAD


