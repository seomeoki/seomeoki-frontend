import argparse
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from profiles import community_home, upload
from recipe import freshness, stage


ORIGIN = "http://127.0.0.1:4173"


def login(page):
    page.goto(ORIGIN + "/login")
    page.get_by_role("button", name="네이버 로그인").click()
    nickname = "검증" + uuid4().hex[:10]
    page.get_by_label("닉네임", exact=True).fill(nickname)
    for label in ("이용 약관에 동의해요", "개인정보 처리방침에 동의해요", "위키 공개 라이선스에 동의해요"):
        page.get_by_text(label, exact=True).click()
    page.get_by_role("button", name="동의하고 시작하기").click()
    with page.expect_response(lambda r: r.url.endswith("/api/v1/users/me/onboarding") and r.request.method == "PUT") as saved:
        page.get_by_role("button", name="건너뛰기", exact=True).click()
    assert saved.value.status == 200, saved.value.status
    page.wait_for_url(ORIGIN + "/")
    page.reload()
    expect(page.get_by_role("heading", name="홈", exact=True)).to_have_count(1)
    response = page.request.get(ORIGIN + "/api/v1/auth/me")
    assert response.ok and response.json()["nickname"] == nickname


if __name__ == "__main__":
    cases = {"smoke": None, "upload": upload, "stage": stage, "freshness": freshness, "home": community_home}
    parser = argparse.ArgumentParser()
    parser.add_argument("scenario", choices=cases)
    scenario = parser.parse_args().scenario
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        page = browser.new_page(locale="ko-KR", timezone_id="Asia/Seoul")
        try:
            login(page)
            if cases[scenario]:
                cases[scenario](page, ORIGIN)
            print(f"Chrome 검증 통과: {scenario}")
        finally:
            browser.close()
