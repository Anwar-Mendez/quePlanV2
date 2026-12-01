#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p artifacts/postman
export QA_DB_PASSWORD="$(node -e "process.stdout.write(require('node:crypto').randomBytes(24).toString('hex'))")"
export QA_JWT_SECRET="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
project="queplan-postman-qa-$$"
compose=(docker compose -p "$project" -f docs/postman/compose.qa.yml)
cleanup() { "${compose[@]}" down -v --remove-orphans; }
trap cleanup EXIT
"${compose[@]}" up -d
ready=0
for i in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:54390/ >/dev/null; then ready=1; break; fi
  sleep 2
done
test "$ready" = 1
token="$(node --input-type=module - <<'JS'
import { createHmac } from 'node:crypto';
const encode = x => Buffer.from(JSON.stringify(x)).toString('base64url');
const unsigned = encode({alg:'HS256',typ:'JWT'}) + '.' + encode({role:'qa_writer',exp:Math.floor(Date.now()/1000)+600});
console.log(unsigned + '.' + createHmac('sha256',process.env.QA_JWT_SECRET).update(unsigned).digest('base64url'));
JS
)"
npx --yes newman@6.2.3 run docs/postman/queplan-crud-qa.postman_collection.json --env-var "qa_token=$token" --bail -r cli,junit --reporter-junit-export artifacts/postman/crud.xml
