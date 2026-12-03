from urllib.parse import quote, unquote
from uuid import uuid4

from playwright.sync_api import expect


def community_home(page, origin):
    api = origin + "/api/v1"
    author = page.request.get(api + "/auth/me").json()["nickname"]
    topics = page.request.get(api + "/topics").json()
    tools = page.request.get(api + "/tools").json()
    title = "홈에서 찾는 질문 " + uuid4().hex[:8]
    csrf = next(c["value"] for c in page.context.cookies(origin) if c["name"] == "XSRF-TOKEN")
    post = page.request.post(api + "/posts", headers={"X-XSRF-TOKEN": unquote(csrf)}, data={
        "type": "QUESTION", "title": title, "body": "도구의 사용 방법이 궁금합니다.",
        "topicId": topics[0]["id"], "tools": [{"toolId": tools[0]["id"]}],
    })
    assert post.status == 201, post.status
    post_path = "/posts/" + str(post.json()["id"])

    # 추천에서 작성자 본인은 제외되므로 방문자 화면을 연다.
    guest = page.context.browser.new_context(viewport={"width": 1440, "height": 960}, locale="ko-KR")
    try:
        home = guest.new_page()
        home.goto(origin + "/")
        sidebar = home.get_by_role("complementary", name="홈 모아 보기")
        question = sidebar.get_by_role("link", name=title, exact=True)
        person = sidebar.get_by_role("link", name=author, exact=True)
        expect(question).to_be_visible()
        expect(person).to_be_visible()
        feed_link = home.get_by_role("article").get_by_role("link", name=title, exact=True)
        expect(feed_link).to_be_visible()
        feed_box, side_box = feed_link.bounding_box(), sidebar.bounding_box()
        assert side_box["x"] >= feed_box["x"] + feed_box["width"]

        question.focus()
        expect(question).to_be_focused()
        home.keyboard.press("Enter")
        home.wait_for_url(origin + post_path)
        expect(home.get_by_role("heading", name=title, exact=True)).to_be_visible()
        home.go_back()
        person.focus()
        expect(person).to_be_focused()
        home.keyboard.press("Enter")
        home.wait_for_url(origin + "/users/" + quote(author))
        expect(home.get_by_role("heading", name=author, exact=True)).to_be_visible()

        home.set_viewport_size({"width": 390, "height": 844})
        home.goto(origin + "/")
        expect(sidebar).to_have_count(0)
        expect(feed_link).to_be_visible()
        expect(home.get_by_role("navigation", name="주 메뉴")).to_be_visible()
        assert home.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
    finally:
        guest.close()
