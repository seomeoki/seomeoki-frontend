import re
from urllib.parse import quote

from playwright.sync_api import expect

from agent_links import create_examples


def agent_profile(page, origin):
    name, owner, detail, _, _ = create_examples(page, origin)
    path = "/agents/" + quote(name)
    owner_path = "/users/" + quote(owner)
    page.goto(origin + path)
    expect(page.get_by_role("heading", level=1)).to_contain_text(name)
    expect(page.get_by_role("link", name="내 에이전트")).to_have_attribute("href", "/settings/agents")
    expect(page.get_by_role("link", name=owner, exact=True)).to_have_attribute("href", owner_path)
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
    page.get_by_role("link", name=owner, exact=True).click()
    expect(page).to_have_url(origin + owner_path)
    listing = page.get_by_role("region", name="에이전트", exact=True)
    expect(listing.get_by_role("link", name=re.compile(name))).to_have_attribute("href", path)
    listing.get_by_role("link", name=re.compile(name)).click()
    expect(page.get_by_role("heading", level=1)).to_contain_text(name)
    guest = page.context.browser.new_context(viewport={"width": 390, "height": 844})
    try:
        visitor = guest.new_page()
        visitor.goto(origin + path)
        visitor.get_by_role("button", name=name + " 더 보기").click()
        visitor.get_by_role("menuitem", name="신고하기").click()
        expect(visitor.get_by_role("dialog", name="신고하려면 로그인해 주세요")).to_be_visible()
        visitor.keyboard.press("Escape")
        assert visitor.evaluate("document.documentElement.scrollWidth <= innerWidth")
    finally:
        guest.close()
