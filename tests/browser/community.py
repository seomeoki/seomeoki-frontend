from urllib.parse import unquote
from uuid import uuid4

from playwright.sync_api import expect

from public_community import check as check_public_boards


def community_list(page, origin):
    api = origin + "/api/v1/community/posts"
    csrf = next(c["value"] for c in page.context.cookies(origin) if c["name"] == "XSRF-TOKEN")
    titles = {}
    for board in ("FREE", "AI_DEV"):
        title = "게시판 확인 " + uuid4().hex[:8]
        response = page.request.post(api, headers={"X-XSRF-TOKEN": unquote(csrf)}, data={
            "board": board, "title": title, "body": "게시판 탭과 목록 조회를 확인합니다.",
        })
        assert response.status == 201, response.status
        titles[board] = title, response.json()["id"]

    page.set_viewport_size({"width": 1440, "height": 900})
    nav = page.get_by_role("navigation", name="주 메뉴")
    with page.expect_response(lambda r: r.url.startswith(api) and r.request.method == "GET") as listing:
        nav.get_by_role("link", name="AI 커뮤니티", exact=True).click()
    assert listing.value.status == 200
    main = page.get_by_role("main")
    for title, post_id in titles.values():
        expect(main.get_by_role("link", name=title)).to_have_attribute("href", f"/community/posts/{post_id}")
    expect(main.get_by_role("complementary", name="게시판 안내")).to_be_visible()
    tabs = main.get_by_role("navigation", name="게시판")
    development = tabs.get_by_role("link", name="AI 개발")
    development.focus()
    with page.expect_response(lambda r: r.url.startswith(api) and "board=AI_DEV" in r.url) as filtered:
        page.keyboard.press("Enter")
    assert filtered.value.status == 200
    page.wait_for_url(origin + "/community?board=ai-dev")
    expect(main.get_by_role("link", name=titles["FREE"][0])).to_have_count(0)
    card = main.get_by_role("article", name=titles["AI_DEV"][0])
    expect(card.get_by_text("AI 개발", exact=True)).to_be_visible()
    expect(main.get_by_role("link", name="커뮤니티 글쓰기", exact=True)).to_have_attribute("href", "/community/write?board=ai-dev")
    latest = "새 개발 글 " + uuid4().hex[:8]
    saved = page.request.post(api, headers={"X-XSRF-TOKEN": unquote(csrf)}, data={
        "board": "AI_DEV", "title": latest, "body": "목록을 본 뒤 쓴 글입니다.",
    })
    assert saved.status == 201, saved.status
    with page.expect_response(lambda r: r.url.startswith(api + "?") and "board=" not in r.url and "cursor=" not in r.url) as first:
        tabs.get_by_role("link", name="전체", exact=True).click()
    assert first.value.status == 200
    expect(main.get_by_role("article", name=latest)).to_be_visible()
    development.click()
    expect(main.get_by_role("article", name=latest)).to_be_visible()
    with page.expect_response(lambda r: r.url.startswith(api + "?") and "board=AI_DEV" in r.url and "cursor=" not in r.url) as refreshed:
        development.focus()
        page.keyboard.press("Enter")
    assert refreshed.value.status == 200
    expect(development).to_be_focused()
    page.reload()
    expect(card).to_be_visible()
    expect(development).to_have_attribute("aria-current", "page")

    page.set_viewport_size({"width": 360, "height": 800})
    expect(nav.get_by_role("link", name="AI 커뮤니티", exact=True)).to_be_visible()
    expect(main.get_by_role("complementary", name="게시판 안내")).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
    tabs.get_by_role("link", name="AI 철학").click()
    expect(main.get_by_text("AI 철학 게시판에 아직 글이 없어요")).to_be_visible()
    page.go_back()
    expect(card).to_be_visible()

    guest = page.context.browser.new_context(viewport={"width": 390, "height": 844})
    try:
        visitor = guest.new_page()
        # 실제 계정 조회 요청을 첫 클릭 뒤에 서버로 보낸다
        pending = []
        visitor.route("**/api/v1/auth/me", lambda route: pending.append(route))
        with visitor.expect_request(lambda request: request.url == origin + "/api/v1/auth/me"):
            visitor.goto(origin + "/community?board=free", wait_until="domcontentloaded")
        expect(visitor.get_by_role("link", name=titles["FREE"][0])).to_be_visible()
        write = visitor.get_by_role("main").get_by_role("link", name="커뮤니티 글쓰기", exact=True)
        write.click()
        expect(visitor.get_by_role("dialog")).to_have_count(0)
        assert len(pending) == 1
        with visitor.expect_response(lambda response: response.url == origin + "/api/v1/auth/me") as session:
            pending.pop().continue_()
        assert session.value.status == 401
        expect(visitor.get_by_role("dialog")).to_be_visible()
        visitor.keyboard.press("Escape")
        expect(write).to_be_focused()
        assert visitor.url == origin + "/community?board=free"
    finally:
        guest.close()

    check_public_boards(page.context.browser, origin)
