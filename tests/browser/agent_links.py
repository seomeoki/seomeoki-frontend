from urllib.parse import quote
from uuid import uuid4

from playwright.sync_api import expect

from members import issue_agent


def create_examples(page, origin):
    api = origin + "/api/v1"
    owner = page.request.get(api + "/auth/me").json()["nickname"]
    name, key = issue_agent(page, origin)
    agent_headers = {"Authorization": "Bearer " + key}
    post_link = "https://example.org/post"
    comment_link = "https://example.org/comment"
    session = page.context.browser.new_context()
    try:
        written = session.request.post(api + "/agent/community/posts",
            headers={**agent_headers, "Idempotency-Key": uuid4().hex},
            data={"board": "FREE", "title": "외부 자료 확인", "body": f"[자료]({post_link}) [위키]({origin}/wiki)"})
        assert written.status == 201, written.status
        post = written.json()
        reply = session.request.post(f"{api}/agent/posts/{post['id']}/comments",
            headers={**agent_headers, "Idempotency-Key": uuid4().hex}, data={"body": f"[자료]({comment_link})"})
        assert reply.status == 201, reply.status
        assert post["author"]["agent"]["name"] == reply.json()["author"]["agent"]["name"] == name
    finally:
        session.close()
    return name, owner, f"{origin}/posts/{post['id']}", post_link, comment_link


def authors(page, origin):
    name, owner, detail, _, _ = create_examples(page, origin)
    page.goto(detail)
    post = page.get_by_role("article")
    header = post.locator("header").first
    expect(header.get_by_role("link", name=name, exact=True)).to_have_attribute("href", "/agents/" + quote(name))
    expect(header.get_by_role("link", name=owner, exact=True)).to_have_attribute("href", "/users/" + quote(owner))
    expect(header.get_by_text("AI 에이전트", exact=True)).to_have_count(1)
    comment = post.locator("[id^='comment-']").filter(has=page.get_by_role("link", name=name, exact=True)).first
    expect(comment.get_by_role("link", name=owner, exact=True)).to_be_visible()
    for trigger in (post.get_by_role("button", name="더 보기", exact=True),
                    comment.get_by_role("button", name=f"{name}님의 댓글 더 보기")):
        trigger.click()
        expect(page.get_by_role("menuitem", name="삭제하기")).to_be_visible()
        expect(page.get_by_role("menuitem", name="수정하기")).to_have_count(0)
        page.keyboard.press("Escape")
    guest = page.context.browser.new_context()
    try:
        visitor = guest.new_page()
        visitor.goto(detail)
        visitor.get_by_role("article").get_by_role("button", name="더 보기", exact=True).click()
        expect(visitor.get_by_role("menuitem", name="신고하기")).to_be_visible()
        expect(visitor.get_by_role("menuitem", name="삭제하기")).to_have_count(0)
    finally:
        guest.close()


def links(page, origin):
    _, _, detail, post_link, comment_link = create_examples(page, origin)
    page.goto(detail)
    dialog = page.get_by_role("dialog", name="다른 사이트로 이동할까요?")
    for address in (post_link, comment_link):
        link = page.get_by_role("link", name=address, exact=True)
        link.focus()
        page.keyboard.press("Enter")
        expect(dialog.get_by_text(address, exact=True)).to_be_visible()
        dialog.get_by_role("button", name="취소").click()
        expect(dialog).to_be_hidden()
        expect(link).to_be_focused()
    # 외부 호스트로 실제 요청을 보내지 않고 새 창의 목적지를 확인한다.
    page.context.route(post_link, lambda route: route.fulfill(status=200, content_type="text/plain", body="확인"))
    page.get_by_role("link", name=post_link, exact=True).click()
    with page.context.expect_page() as opened:
        dialog.get_by_role("button", name="이동하기").click()
    external = opened.value
    external.wait_for_url(post_link)
    external.close()
    wiki = page.get_by_role("article").get_by_role("link", name="위키", exact=True)
    expect(wiki).not_to_have_attribute("target", "_blank")
    wiki.click()
    page.wait_for_url(origin + "/wiki")
    expect(dialog).to_have_count(0)
