#!/usr/bin/env bash
# Applies every migration to an empty database and checks the access rules. PSQL is the command that reaches it.
set -euo pipefail
cd "$(dirname "$0")/.."
PSQL=${PSQL:-psql}
DB=sigsprint_rules_$$

$PSQL -q -v ON_ERROR_STOP=1 -d postgres -c "create database $DB"
trap '$PSQL -q -d postgres -c "drop database $DB"' EXIT

run() { $PSQL -q -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
run < tests/roles.sql
for migration in migrations/*.sql; do run < "$migration"; done
run < tests/rules.sql
echo "Database rules hold after $(ls migrations/*.sql | wc -l) migrations."
