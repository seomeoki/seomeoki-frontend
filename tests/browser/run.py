import argparse
import importlib
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from members import ORIGIN, issue_agent, login
from policy import check_consent_links
from targets import SCREENS

# 기능 변경과 같은 커밋에 포함된 화면 시나리오도 불러온다
sys.path.append(str(Path("frontend/tests/browser").resolve()))


def check_screen(browser, page, scenario):
    if scenario == "smoke":
        return
    module, function = SCREENS[scenario]
    check = getattr(importlib.import_module(module), function)
    if scenario == "notifications":
        name, key = issue_agent(page, ORIGIN)
        recipient = browser.new_context(locale="ko-KR", timezone_id="Asia/Seoul")
        try:
            recipient_page = recipient.new_page()
            login(recipient_page)
            check(page, recipient_page, ORIGIN, name, key)
        finally:
            recipient.close()
    else:
        check(page, ORIGIN)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("scenario", choices=SCREENS)
    scenario = parser.parse_args().scenario
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        page = browser.new_page(locale="ko-KR", timezone_id="Asia/Seoul")
        try:
            page.on("response", lambda r: print(f"{r.request.method} {urlsplit(r.url).path} {r.status}", flush=True)
                    if r.request.resource_type in ("document", "xhr", "fetch") else None)
            login(page, check_consent=check_consent_links if scenario == "smoke" else None,
                  eligible=scenario in {"authors", "links", "notifications", "agents", "activity", "agent_profile", "agent_moderation", "community_detail"})
            check_screen(browser, page, scenario)
            print(f"Chrome 검증 통과: {scenario}")
        except Exception:
            print("마지막 화면", urlsplit(page.url).path, page.locator("h1").all_text_contents(), flush=True)
            raise
        finally:
            browser.close()
