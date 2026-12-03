#!/usr/bin/env bash
set -euo pipefail

test "$(git -C frontend rev-parse HEAD)" = "$TARGET_SHA"
echo "Frontend $TARGET_SHA Backend $BACKEND_SHA"

# 로그인 제공자와 저장소는 이 실행의 루프백에만 연결한다
python3 harness/tests/browser/provider.py &
provider_pid=$!
export SPRING_APPLICATION_JSON='{"spring.security.oauth2.client.provider.naver.authorization-uri":"http://127.0.0.1:8090/authorize","spring.security.oauth2.client.provider.naver.token-uri":"http://127.0.0.1:8090/token","spring.security.oauth2.client.provider.naver.user-info-uri":"http://127.0.0.1:8090/me","app.rate-limit.per-minute.upload":1}'
export SERVER_ADDRESS=127.0.0.1
export LOGIN_SUCCESS_URL=http://127.0.0.1:4173/
export LOGIN_FAILURE_URL='http://127.0.0.1:4173/?loginError=true'
export SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_NAVER_REDIRECTURI=http://127.0.0.1:4173/api/v1/auth/oauth2/code/naver
export STORAGE_ENDPOINT=http://127.0.0.1:4173
export STORAGE_INTERNAL_ENDPOINT=http://127.0.0.1:8333
export STORAGE_PUBLIC_URL=http://127.0.0.1:4173/seomeoki
java -jar backend/app.jar >"$RUNNER_TEMP/browser-api.log" 2>&1 &
api_pid=$!
(cd frontend && exec node_modules/.bin/vite preview --config ../harness/tests/browser/preview.mjs) &
web_pid=$!
trap 'kill "$api_pid" "$web_pid" "$provider_pid" 2>/dev/null || true' EXIT
for attempt in {1..90}; do
  if curl --fail --silent http://127.0.0.1:8080/api/v1/topics >/dev/null && curl --fail --silent http://127.0.0.1:4173/api/v1/topics >/dev/null; then
    "$RUNNER_TEMP/browser/bin/python" harness/tests/browser/run.py "$SCENARIO"
    exit 0
  fi
  if ! kill -0 "$api_pid" 2>/dev/null; then break; fi
  sleep 1
done
tail -n 60 "$RUNNER_TEMP/browser-api.log"
exit 1
