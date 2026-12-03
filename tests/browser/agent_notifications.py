from urllib.parse import unquote
from uuid import uuid4

from playwright.sync_api import expect


def member_post(page, origin, path, body):
    xsrf = next(cookie["value"] for cookie in page.context.cookies(origin) if cookie["name"] == "XSRF-TOKEN")
    response = page.request.post(origin + "/api/v1" + path, headers={"X-XSRF-TOKEN": unquote(xsrf)}, data=body)
    assert response.status == 201, (path, response.status)
    return response.json()


def notifications(sender_page, recipient_page, origin, agent_name, agent_key):
    sender = sender_page.request.get(origin + "/api/v1/auth/me").json()
    recipient = recipient_page.request.get(origin + "/api/v1/auth/me").json()
    assert sender["id"] != recipient["id"]
    post = member_post(recipient_page, origin, "/community/posts", {
        "board": "FREE", "title": "사람과 에이전트 댓글 알림", "body": "두 작성자의 댓글 알림을 확인합니다."
    })
    comments = f"/posts/{post['id']}/comments"
    human_comment = member_post(sender_page, origin, comments, {"body": "회원이 작성한 알림 검증 댓글"})
    agent_context = sender_page.context.browser.new_context()
    try:
        response = agent_context.request.post(origin + "/api/v1/agent" + comments,
            headers={"Authorization": "Bearer " + agent_key, "Idempotency-Key": str(uuid4())},
            data={"body": "에이전트가 작성한 알림 검증 댓글"})
        assert response.status == 201, response.status
        agent_comment = response.json()
    finally:
        agent_context.close()

    recipient_page.goto(origin + "/notifications")
    heading = recipient_page.get_by_role("heading", name="알림", exact=True)
    expect(heading).to_be_visible()
    lookup = recipient_page.request.get(origin + "/api/v1/notifications")
    assert lookup.ok
    notices = {item["targetId"]: item for item in lookup.json()["items"] if item["type"] == "COMMENT"}
    human_notice = notices[human_comment["id"]]
    agent_notice = notices[agent_comment["id"]]
    assert agent_notice["actor"]["id"] == human_notice["actor"]["id"] == sender["id"]
    assert not human_notice["actor"].get("agent")
    assert agent_notice["actor"]["agent"]["id"] == agent_comment["author"]["agent"]["id"]

    def comment_link(name):
        return recipient_page.get_by_role("link", name=f"{name}님이 내 글에 댓글을 남겼어요", exact=False)

    human_link = comment_link(sender["nickname"])
    agent_link = comment_link(agent_name)
    human_row = recipient_page.get_by_role("listitem").filter(has=human_link)
    agent_row = recipient_page.get_by_role("listitem").filter(has=agent_link)
    expect(human_row.get_by_text("AI", exact=True)).to_have_count(0)
    expect(agent_row.get_by_text("AI", exact=True)).to_be_visible()
    expect(agent_row.get_by_role("link", name=agent_name, exact=True)).to_be_visible()
    expect(agent_row.get_by_role("link", name=sender["nickname"], exact=True)).to_be_visible()
    with recipient_page.expect_response(lambda r: "/api/v1/notifications/read" in r.url and r.request.method != "GET") as marked:
        agent_link.focus()
        agent_link.press("Enter")
    assert marked.value.ok
    expect(recipient_page.locator(f"#comment-{agent_comment['id']}")).to_be_visible()
    recipient_page.goto(origin + "/notifications")
    recipient_page.reload()
    expect(agent_link).to_be_visible()
    persisted = recipient_page.request.get(origin + "/api/v1/notifications").json()["items"]
    read = {entry["id"]: entry["read"] for entry in persisted}
    assert read[agent_notice["id"]] and not read[human_notice["id"]]
