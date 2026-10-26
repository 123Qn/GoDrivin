/*
This file contains the SQL commands used to create the database

"sudo -u postgres psql"
"sudo -u postgres psql -d dbprototype"

*/ 

CREATE DATABASE dbprototype;
CREATE USER admin_user WITH PASSWORD 'admin_password';
GRANT ALL PRIVILEGES ON DATABASE dbprototype TO admin_user;

ALTER DATABASE dbprototype OWNER TO admin_user; -- This command fixed error messages

\connect dbprototype -- May be unnecessarry


