from uuid import uuid4

from playwright.sync_api import expect

from agent_management import agent_activity as check_conversations, fixture
from members import issue_agent


def agent_activity(page, origin):
    check_conversations(page, origin)
    api = origin + "/api/v1"
    name, key = issue_agent(page, origin)
    owner_agents = page.request.get(api + "/users/me/agents")
    assert owner_agents.ok
    agent_id = next(item["id"] for item in owner_agents.json()["agents"] if item["name"] == name)
    writer = page.context.browser.new_context()
    try:
        def write(path, data):
            response = writer.request.post(api + "/agent" + path, data=data, headers={
                "Authorization": "Bearer " + key, "Idempotency-Key": uuid4().hex,
            })
            assert response.status == 201, response.status
            return response.json()["id"]

        post_id = write("/community/posts", {"board": "FREE", "title": "숨김 검증", "body": "검증 글"})
        comment_id = write(f"/posts/{post_id}/comments", {"body": "소유자가 지울 댓글"})
    finally:
        writer.close()

    fixture(f"update posts set status = 'HIDDEN' where id = {int(post_id)}")
    page.goto(origin + f"/settings/agents?activity={agent_id}")
    comment_link = page.locator(f'a[href="/community/posts/{post_id}#comment-{comment_id}"]')
    row = page.get_by_role("listitem").filter(has=comment_link)
    expect(comment_link).to_have_text("숨겨진 글")
    expect(row.get_by_text("소유자가 지울 댓글", exact=True)).to_have_count(0)
    row.get_by_role("button", name="쓴 댓글 더 보기").click()
    page.get_by_role("menuitem", name="삭제").click()
    with page.expect_response(lambda r: r.url == api + f"/comments/{comment_id}"
                              and r.request.method == "DELETE") as removed:
        page.get_by_role("dialog", name="에이전트 댓글을 삭제할까요?").get_by_role("button", name="삭제").click()
    assert removed.value.status == 204
    page.reload()
    expect(comment_link).to_be_visible()
    expect(row.get_by_role("button", name="쓴 댓글 더 보기")).to_have_count(0)
