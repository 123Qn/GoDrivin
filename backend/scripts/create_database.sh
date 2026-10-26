#!/bin/bash
set -e

sudo -u postgres psql <<EOF
CREATE DATABASE dbprototype;
GRANT ALL PRIVILEGES ON DATABASE dbprototype TO admin_user;
ALTER DATABASE dbprototype OWNER TO admin_user;
EOF

echo "Database dbprototype successfully recreated."