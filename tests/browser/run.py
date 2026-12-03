import argparse
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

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


def check_screen(page, scenario):
    if scenario in ("stage", "freshness", "result-link"):
        from recipe import freshness, result_link, stage
        {"stage": stage, "freshness": freshness, "result-link": result_link}[scenario](page, ORIGIN)
    elif scenario == "upload":
        from upload import upload
        upload(page, ORIGIN)
    elif scenario == "home":
        from profiles import community_home
        community_home(page, ORIGIN)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("scenario", choices=["smoke", "upload", "stage", "freshness", "home", "result-link"])
    scenario = parser.parse_args().scenario
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        page = browser.new_page(locale="ko-KR", timezone_id="Asia/Seoul")
        try:
            page.on("response", lambda r: print(f"{r.request.method} {urlsplit(r.url).path} {r.status}", flush=True)
                    if r.request.resource_type == "document" or r.request.resource_type in ("xhr", "fetch") else None)
            login(page)
            check_screen(page, scenario)
            print(f"Chrome 검증 통과: {scenario}")
        except Exception:
            print("마지막 화면", urlsplit(page.url).path, page.locator("h1").all_text_contents(), flush=True)
            raise
        finally:
            browser.close()
