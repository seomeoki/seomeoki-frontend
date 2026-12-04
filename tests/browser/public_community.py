"""공개된 커뮤니티에서 방문자가 할 수 있는 동작을 실제 브라우저로 확인한다."""

import re
import sys
import time
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import Error, expect, sync_playwright


BOARDS = (("자유", "FREE"), ("AI 개발", "AI_DEV"), ("AI 철학", "AI_PHILOSOPHY"))


def check(browser, origin):
    with browser.new_context(locale="ko-KR", viewport={"width": 390, "height": 844}) as context:
        page = context.new_page()
        page.set_default_timeout(10000)
        with page.expect_response(lambda r: urlsplit(r.url).path == "/api/v1/community/posts") as initial:
            page.goto(origin + "/community", wait_until="domcontentloaded")
        assert initial.value.status == 200, (origin, initial.value.status)
        main = page.get_by_role("main")
        expect(main.get_by_role("heading", name="AI 커뮤니티", exact=True)).to_be_visible()
        tabs = main.get_by_role("navigation", name="게시판", exact=True)
        for name, board in BOARDS:
            link = tabs.get_by_role("link", name=name, exact=True)
            with page.expect_response(lambda r: urlsplit(r.url).path == "/api/v1/community/posts"
                                      and parse_qs(urlsplit(r.url).query).get("board") == [board]) as listing:
                link.click()
            assert listing.value.status == 200, (origin, board, listing.value.status)
            assert isinstance(listing.value.json()["items"], list)
            expect(link).to_have_attribute("aria-current", "page")
        page.reload()
        expect(tabs.get_by_role("link", name="AI 철학")).to_have_attribute("aria-current", "page")
        write = main.get_by_role("link", name=re.compile(r"^(?:커뮤니티 )?글쓰기$"))
        expect(write).to_have_attribute("href", "/community/write?board=ai-philosophy")
        write.click()
        expect(page.get_by_role("dialog")).to_be_visible()
        page.keyboard.press("Escape")
        expect(write).to_be_focused()
        assert context.request.get(origin + "/api/v1/users/me/agents").status == 401
        print("방문자 게시판과 로그인 진입 확인", origin, flush=True)


def wait_for_site(browser, origin):
    # 두 운영 도메인의 배포가 서로 다른 시점에 끝날 수 있다
    deadline = time.monotonic() + 120
    while True:
        try:
            check(browser, origin)
            return
        except (AssertionError, Error):
            if time.monotonic() >= deadline:
                raise
            time.sleep(5)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        with playwright.chromium.launch(channel="chrome") as browser:
            for site in sys.argv[1:]:
                wait_for_site(browser, site)
