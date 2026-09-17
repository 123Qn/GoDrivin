#!/usr/bin/env bash
set -e

sudo -u postgres psql << 'EOF'
DROP DATABASE IF EXISTS dbprototype;
CREATE DATABASE dbprototype;
CREATE USER admin_user WITH PASSWORD 'admin_password';
GRANT ALL PRIVILEGES ON DATABASE dbprototype TO admin_user;
ALTER DATABASE dbprototype OWNER TO admin_user;
EOF
