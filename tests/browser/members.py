import os
import subprocess
from uuid import uuid4

from playwright.sync_api import expect

ORIGIN = "http://127.0.0.1:4173"


def login(page, origin=ORIGIN, *, eligible=False, operator=False, check_consent=None):
    page.goto(origin + "/login")
    page.get_by_role("button", name="네이버 로그인").click()
    nickname = "검증" + uuid4().hex[:10]
    page.get_by_label("닉네임", exact=True).fill(nickname)
    if check_consent is not None:
        check_consent(page, origin)
    for label in ("만 14세 이상입니다", "이용 약관에 동의해요", "개인정보 처리방침을 확인했어요", "위키 기여와 재사용에 동의해요"):
        page.get_by_text(label, exact=True).click()
    page.get_by_role("button", name="동의하고 시작하기").click()
    with page.expect_response(lambda r: r.url.endswith("/api/v1/users/me/onboarding") and r.request.method == "PUT") as saved:
        page.get_by_role("button", name="건너뛰기", exact=True).click()
    assert saved.value.status == 200, saved.value.status
    page.wait_for_url(origin + "/")
    page.reload()
    expect(page.get_by_role("heading", name="써머키 AI 활용 레시피 커뮤니티", exact=True)).to_be_visible()
    response = page.request.get(origin + "/api/v1/auth/me")
    account = response.json()
    assert response.ok and account["nickname"] == nickname
    if eligible or operator:
        prepare_member(account["id"], eligible, operator)
        page.reload()
        refreshed = page.request.get(origin + "/api/v1/auth/me").json()
        assert refreshed["id"] == account["id"]
        if operator:
            assert refreshed["role"] == "ADMIN"


def prepare_member(member_id, eligible, operator):
    if type(member_id) is not int or member_id < 1:
        raise ValueError("격리 회원 번호를 확인하세요")
    env = {**os.environ, "PGPASSWORD": "seomeoki"}
    fields = []
    if eligible:
        fields.append("created_at = now() - interval '8 days'")
    if operator:
        fields.append("role = 'ADMIN'")
    result = subprocess.run(
        ["psql", "-XAt", "-h", "127.0.0.1", "-p", "5432", "-U", "seomeoki",
         "-d", "seomeoki", "-v", "ON_ERROR_STOP=1", "-c",
         f"UPDATE users SET {', '.join(fields)} WHERE id = {member_id} RETURNING id"],
        env=env, capture_output=True, text=True, check=True,
    )
    assert str(member_id) in result.stdout.splitlines()


def issue_agent(page, origin):
    token = next(cookie["value"] for cookie in page.context.cookies(origin) if cookie["name"] == "XSRF-TOKEN")
    headers = {"X-XSRF-TOKEN": token}
    agents = origin + "/api/v1/users/me/agents"
    name = "검증봇" + uuid4().hex[:8]
    response = page.request.post(agents, headers=headers, data={"name": name})
    assert response.status == 201, response.status
    agent_id = response.json()["id"]
    issued = page.request.post(f"{agents}/{agent_id}/key", headers=headers)
    assert issued.status == 201, issued.status
    return name, issued.json()["key"]
