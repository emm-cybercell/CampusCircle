#!/usr/bin/env bash
set -euo pipefail

# Ensure non-interactive bash shells execute ~/.bashrc exports
sed -i '/case \$- in/,/esac/d' "$HOME/.bashrc" 2>/dev/null || true

# Configure GCS Maven Central mirror when ~/.m2/settings.xml is absent
# (avoids HTTP 429 rate limits from shared cloud egress IPs against repo.maven.apache.org)
mkdir -p "$HOME/.m2"
if [ ! -f "$HOME/.m2/settings.xml" ]; then
  cat <<'EOF' > "$HOME/.m2/settings.xml"
<settings xmlns="http://maven.apache.org/SETTINGS/1.0.0"
          xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
          xsi:schemaLocation="http://maven.apache.org/SETTINGS/1.0.0 https://maven.apache.org/xsd/settings-1.0.0.xsd">
  <mirrors>
    <mirror>
      <id>google-maven-central</id>
      <name>GCS Maven Central mirror</name>
      <url>https://maven-central.storage-download.googleapis.com/maven2</url>
      <mirrorOf>central</mirrorOf>
    </mirror>
  </mirrors>
</settings>
EOF
fi

# Pre-fetch backend Maven dependencies
mvn -f backend/pom.xml dependency:go-offline -B

# Ensure a local MySQL 8.0 dev container is available when Docker is running
# and port 3306 is not already served by another database instance
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  if docker ps -a --format '{{.Names}}' | grep -qx 'campuscircle-mysql-dev'; then
    docker start campuscircle-mysql-dev >/dev/null
  elif ! (exec 3<>/dev/tcp/127.0.0.1/3306) 2>/dev/null; then
    docker run -d --name campuscircle-mysql-dev \
      -e MYSQL_ROOT_PASSWORD=root \
      -e MYSQL_DATABASE=campus_circle \
      -p 127.0.0.1:3306:3306 \
      mysql:8.0 \
      --character-set-server=utf8mb4 \
      --collation-server=utf8mb4_0900_ai_ci \
      --default-authentication-plugin=mysql_native_password >/dev/null
  fi

  if docker ps --format '{{.Names}}' | grep -qx 'campuscircle-mysql-dev'; then
    for _ in $(seq 1 30); do
      if docker exec campuscircle-mysql-dev mysqladmin ping -h 127.0.0.1 -uroot -proot --silent >/dev/null 2>&1; then
        break
      fi
      sleep 1
    done
  fi
fi
