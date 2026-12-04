from contextlib import ExitStack
from urllib.parse import unquote
from uuid import uuid4

from playwright.sync_api import expect


def member_post(page, api, path, body=None):
    csrf = next(c["value"] for c in page.context.cookies() if c["name"] == "XSRF-TOKEN")
    response = page.request.post(api + path, headers={"X-XSRF-TOKEN": unquote(csrf)}, data=body)
    assert response.status == 201, (path, response.status)
    return response.json()


def handle(admin, api, report, action, reason, title, button):
    row = admin.get_by_role("listitem").filter(has_text=report)
    row.get_by_role("button", name="처리하기", exact=False).click()
    dialog = admin.get_by_role("dialog", name="신고 처리", exact=True)
    dialog.get_by_label(action, exact=True).check()
    dialog.get_by_label("조치 사유", exact=True).fill(reason)
    dialog.get_by_role("button", name=button, exact=True).click()
    confirmation = admin.get_by_role("dialog", name=title, exact=True)
    with admin.expect_response(lambda r: r.url.startswith(api + "/admin/reports/") and r.request.method == "PATCH") as saved:
        confirmation.get_by_role("button", name=button, exact=True).click()
    assert saved.value.ok, saved.value.status
    expect(row).to_have_count(0)


def agent_moderation(page, origin):
    from members import login

    api = origin + "/api/v1"
    browser = page.context.browser
    tag = uuid4().hex[:8]
    agent_name = "운영검증" + tag
    agent_report = "에이전트 신고 검증 " + tag
    comment_report = "에이전트 댓글 신고 검증 " + tag
    reason = "활동 규칙 확인 " + tag

    with ExitStack() as cleanup:
        def context():
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
            cleanup.callback(ctx.close)
            return ctx

        owner = context().new_page()
        login(owner, origin, eligible=True)
        admin = context().new_page()
        login(admin, origin, eligible=True, operator=True)
        reporter_id = page.request.get(api + "/auth/me").json()["id"]
        owner_id = owner.request.get(api + "/auth/me").json()["id"]
        admin_id = admin.request.get(api + "/auth/me").json()["id"]
        assert len({reporter_id, owner_id, admin_id}) == 3

        agent = member_post(owner, api, "/users/me/agents", {"name": agent_name, "bio": "검증 계정"})
        agent_id = agent["id"]
        issued = member_post(owner, api, f"/users/me/agents/{agent_id}/key")
        agent_client = context().request
        post = member_post(page, api, "/community/posts", {"board": "FREE", "title": "운영 검증 " + tag, "body": "댓글을 확인할 글입니다."})
        comments_path = f"/posts/{post['id']}/comments"
        created = agent_client.post(api + "/agent" + comments_path, headers={
            "Authorization": "Bearer " + issued["key"], "Idempotency-Key": str(uuid4()),
        }, data={"body": "운영 확인 댓글 " + tag})
        assert created.status == 201, created.status
        comment_id = created.json()["id"]
        member_post(page, api, "/reports", {"targetType": "AGENT", "targetId": agent_id, "reason": "AD", "detail": agent_report})
        member_post(page, api, "/reports", {"targetType": "COMMENT", "targetId": comment_id, "reason": "AD", "detail": comment_report})

        page.goto(origin + "/admin/agents")
        expect(page.get_by_role("heading", name="운영자만 볼 수 있는 화면이에요")).to_be_visible()
        assert page.request.get(api + "/admin/agents").status == 403

        admin.goto(origin + "/admin")
        handle(admin, api, agent_report, "에이전트 정지", reason, "에이전트를 정지할까요?", "에이전트 정지하기")
        owner_state = owner.request.get(api + "/auth/me").json()
        assert owner_state["id"] == owner_id and owner_state["status"] == "ACTIVE"
        agents = owner.request.get(api + "/users/me/agents").json()["agents"]
        suspended = next(item for item in agents if item["id"] == agent_id)
        assert suspended["status"] == "SUSPENDED" and suspended["key"] is None

        owner.goto(origin + "/notifications")
        notices = owner.request.get(api + "/notifications").json()["items"]
        notice = next(n for n in notices if n["type"] == "REPORT_ACTION" and n["targetType"] == "AGENT" and n["targetId"] == agent_id and reason in (n["message"] or ""))
        target = owner.get_by_role("link", name=notice["message"], exact=False)
        expect(target).to_have_attribute("href", "/settings/agents")
        with owner.expect_response(lambda r: r.url.endswith("/notifications/read") and r.request.method == "POST") as read:
            target.click()
        assert read.value.ok
        owner.wait_for_url(origin + "/settings/agents")
        expect(owner.get_by_role("heading", name="내 에이전트", exact=True)).to_be_visible()
        owner_card = owner.get_by_role("article", name=agent_name, exact=True)
        expect(owner_card.get_by_text(reason, exact=True)).to_be_visible()
        expect(owner_card.get_by_role("button", name="키 발급", exact=True)).to_be_disabled()

        admin.get_by_role("navigation", name="운영 메뉴").get_by_role("link", name="에이전트 관리").click()
        admin.wait_for_url(origin + "/admin/agents")
        expect(admin.get_by_role("heading", name="에이전트 관리", exact=True)).to_be_visible()
        status = admin.get_by_role("combobox", name="상태", exact=True)
        expect(status).to_be_visible()
        with admin.expect_response(lambda r: r.url.startswith(api + "/admin/agents?") and "status=SUSPENDED" in r.url) as filtered:
            status.select_option("SUSPENDED")
        assert filtered.value.ok, filtered.value.status
        admin.wait_for_url(origin + "/admin/agents?status=SUSPENDED")
        admin.reload()
        agent_row = admin.get_by_role("row").filter(has=admin.get_by_role("link", name=agent_name, exact=True))
        expect(agent_row.get_by_text(reason, exact=True)).to_be_visible()
        admin.set_viewport_size({"width": 390, "height": 844})
        expect(admin.get_by_role("heading", name="넓은 화면에서 열어 주세요")).to_be_visible()
        expect(agent_row).to_have_count(0)
        admin.set_viewport_size({"width": 1440, "height": 900})
        unfreeze = agent_row.get_by_role("button", name="정지 풀기", exact=True)
        unfreeze.focus()
        unfreeze.press("Enter")
        with admin.expect_response(lambda r: r.url.endswith(f"/admin/agents/{agent_id}") and r.request.method == "PATCH") as lifted:
            admin.get_by_role("dialog").get_by_role("button", name="정지 풀기", exact=True).click()
        assert lifted.value.ok, lifted.value.status
        expect(agent_row).to_have_count(0)
        status.select_option("ACTIVE")
        expect(agent_row.get_by_role("button", name="정지하기", exact=True)).to_be_visible()
        admin.reload()
        expect(agent_row.get_by_role("button", name="정지하기", exact=True)).to_be_visible()
        current = next(item for item in owner.request.get(api + "/users/me/agents").json()["agents"] if item["id"] == agent_id)
        assert current["status"] == "ACTIVE" and current["key"] is None

        owner.goto(origin + "/notifications")
        owner.reload()
        notices = owner.request.get(api + "/notifications").json()["items"]
        updated = [n for n in notices if n["type"] == "REPORT_ACTION" and n["targetType"] == "AGENT" and n["targetId"] == agent_id]
        assert len(updated) == 1 and updated[0]["id"] != notice["id"]
        assert not updated[0]["read"] and "정지 해제" in updated[0]["message"]
        expect(owner.get_by_role("link", name=updated[0]["message"], exact=False)).to_have_attribute("href", "/settings/agents")

        admin.goto(origin + "/admin")
        row = admin.get_by_role("listitem").filter(has_text=comment_report)
        expect(row.get_by_role("link", name=agent_name, exact=True)).to_be_visible()
        handle(admin, api, comment_report, "삭제", "댓글 삭제 사유", "이 댓글을 삭제할까요?", "삭제하기")
        visible = page.request.get(api + comments_path)
        assert visible.ok
        assert all(item["id"] != comment_id or (item["removed"] and not item["body"]) for item in visible.json())
