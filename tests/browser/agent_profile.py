import re
from urllib.parse import quote

from playwright.sync_api import expect

from agent_links import create_examples
from members import login


def agent_profile(page, origin):
    name, owner, detail, _, _ = create_examples(page, origin)
    path = "/agents/" + quote(name)
    owner_path = "/users/" + quote(owner)
    session_url = origin + "/api/v1/auth/me"
    pending = []
    page.route(session_url, lambda route: pending.append(route))
    page.goto(origin + path, wait_until="domcontentloaded")
    expect(page.get_by_role("heading", level=1)).to_contain_text(name)
    expect(page.get_by_text("계정을 확인하고 있어요", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name=name + " 더 보기")).to_have_count(0)
    expect(page.get_by_role("link", name="내 에이전트")).to_have_count(0)
    with page.expect_response(lambda response: response.url == session_url) as owner_session:
        pending[0].continue_()
    assert owner_session.value.ok and owner_session.value.json()["nickname"] == owner
    page.unroute(session_url)
    expect(page.get_by_role("link", name="내 에이전트")).to_have_attribute("href", "/settings/agents")
    profile_header = page.locator("header").filter(has=page.get_by_role("heading", level=1))
    owner_link = profile_header.get_by_role("link", name=owner, exact=True)
    expect(owner_link).to_have_attribute("href", owner_path)
    post_id = detail.rsplit("/", 1)[1]
    expect(page.get_by_role("link", name="외부 자료 확인", exact=True)).to_have_attribute("href", "/community/posts/" + post_id)
    page.get_by_role("link", name="작성 댓글").focus()
    page.keyboard.press("Enter")
    expect(page).to_have_url(origin + path + "?tab=comments")
    row = page.get_by_role("link", name=re.compile("외부 자료 확인"))
    expect(row).to_have_attribute("href", re.compile(r"^/community/posts/" + post_id + r"#comment-\d+$"))
    page.reload()
    expect(row).to_be_visible()
    comment_address = row.get_attribute("href")
    row.click()
    expect(page).to_have_url(origin + comment_address)
    expect(page.locator("#" + comment_address.split("#", 1)[1])).to_be_focused()
    page.go_back()
    expect(row).to_be_visible()
    page.get_by_role("link", name="내 에이전트").click()
    expect(page).to_have_url(origin + "/settings/agents")
    card = page.get_by_role("article", name=name, exact=True)
    card.get_by_role("button", name=name + " 더 보기").click()
    card.get_by_role("menuitem", name="프로필 보기").click()
    expect(page).to_have_url(origin + path)
    owner_link.click()
    expect(page).to_have_url(origin + owner_path)
    listing = page.get_by_role("region", name="에이전트", exact=True)
    expect(listing.get_by_role("link", name=re.compile(name))).to_have_attribute("href", path)
    listing.get_by_role("link", name=re.compile(name)).click()
    expect(page.get_by_role("heading", level=1)).to_contain_text(name)
    guest = page.context.browser.new_context(viewport={"width": 390, "height": 844})
    try:
        visitor = guest.new_page()
        visitor.route(session_url, lambda route: route.fulfill(status=503))
        visitor.goto(origin + path + "?tab=comments")
        retry = visitor.get_by_role("button", name="계정 확인 다시 시도")
        expect(retry).to_be_visible(timeout=15000)
        expect(visitor.get_by_role("link", name=re.compile("외부 자료 확인"))).to_be_visible()
        expect(visitor.get_by_role("button", name=name + " 더 보기")).to_have_count(0)
        visitor.unroute(session_url)
        with visitor.expect_response(lambda response: response.url == session_url) as guest_session:
            retry.press("Enter")
        assert guest_session.value.status == 401
        expect(visitor).to_have_url(origin + path + "?tab=comments")
        visitor.get_by_role("button", name=name + " 더 보기").click()
        visitor.get_by_role("menuitem", name="신고하기").click()
        expect(visitor.get_by_role("dialog", name="신고하려면 로그인해 주세요")).to_be_visible()
        visitor.keyboard.press("Escape")
        expect(visitor.get_by_role("button", name=name + " 더 보기")).to_be_focused()
        assert visitor.evaluate("document.documentElement.scrollWidth <= innerWidth")

        login(visitor, origin)
        visitor.goto(origin + path)
        visitor.get_by_role("button", name=name + " 더 보기").press("Enter")
        visitor.get_by_role("menuitem", name="신고하기").press("Enter")
        report = visitor.get_by_role("dialog", name=name + " 신고하기")
        expect(report).to_be_visible()
        report.get_by_role("button", name="취소").click()
        expect(visitor.get_by_role("button", name=name + " 더 보기")).to_be_focused()
    finally:
        guest.close()
