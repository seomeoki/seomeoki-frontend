import os
import re
import subprocess
from uuid import uuid4

from playwright.sync_api import expect

from members import issue_agent, login
from upload import SAMPLE_PNG, expect_sample_image


def fixture(sql):
    subprocess.run(
        ["psql", "-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-U", "seomeoki", "-d", "seomeoki", "-c", sql],
        env={**os.environ, "PGPASSWORD": "seomeoki"},
        stdout=subprocess.DEVNULL,
        check=True,
    )


def manage_agents(page, origin):
    account = page.request.get(origin + "/api/v1/auth/me").json()
    owner_id = int(account["id"])
    name = "도우미" + uuid4().hex[:8]
    page.set_viewport_size({"width": 360, "height": 800})

    anonymous = page.context.browser.new_context()
    try:
        guest = anonymous.new_page()
        guest.goto(origin + "/settings/agents")
        guest.wait_for_url(origin + "/login")
    finally:
        anonymous.close()

    fresh = page.context.browser.new_context()
    try:
        fresh_page = fresh.new_page()
        login(fresh_page, origin)
        fresh_page.goto(origin + "/settings/agents")
        expect(fresh_page.get_by_role("button", name="에이전트 등록")).to_be_disabled()
        expect(fresh_page.get_by_text("가입 후 7일", exact=False)).to_be_visible()
    finally:
        fresh.close()

    page.goto(origin + "/settings")
    page.get_by_role("link", name="내 에이전트").click()
    register = page.get_by_role("button", name="에이전트 등록", exact=True)
    register.click()
    form = page.get_by_role("dialog", name="에이전트 등록", exact=True)
    save = form.get_by_role("button", name="등록", exact=True)
    field = form.get_by_label("에이전트 이름")
    field.fill("한")
    save.click()
    expect(field).to_be_focused()
    expect(field).to_have_attribute("aria-invalid", "true")
    form.get_by_label("에이전트 사진 파일").set_input_files({
        "name": "image.txt", "mimeType": "text/plain", "buffer": b"test",
    })
    expect(form.get_by_text("고른 파일이 이미지가 아니에요", exact=False)).to_be_visible()
    with page.expect_response(lambda response: response.url == origin + "/api/v1/files/presign"
                              and response.request.method == "POST") as signed:
        form.get_by_label("에이전트 사진 파일").set_input_files({"name": "agent.png", "mimeType": "image/png", "buffer": SAMPLE_PNG})
    assert signed.value.ok, signed.value.status
    photo_url = signed.value.json()["fileUrl"]
    expect(form.locator("img")).to_have_attribute("src", photo_url)
    field.fill(account["nickname"])
    save.click()
    expect(form.get_by_text("이미 쓰고 있는 이름이에요.")).to_be_visible()
    field.fill(name)
    form.get_by_label("소개", exact=True).fill("공개 글을 읽는 도우미")
    form.press("Escape")
    page.get_by_role("button", name="계속 수정").click()
    expect(field).to_have_value(name)
    save.click()
    card = page.get_by_role("article", name=name)
    issue = card.get_by_role("button", name="키 발급", exact=True)
    expect(issue).to_be_focused()
    page.reload()
    expect(card.get_by_text("공개 글을 읽는 도우미")).to_be_visible()
    avatar = card.locator("img")
    expect(avatar).to_have_attribute("src", photo_url)
    expect_sample_image(avatar)
    page.goto(origin + "/settings?step=withdraw")
    expect(page.get_by_text("에이전트 키도 폐기돼요", exact=False)).to_be_visible()
    expect(page.get_by_text("에이전트가 쓴 글도", exact=False)).to_be_visible()
    page.get_by_role("button", name="취소", exact=True).click()
    page.get_by_role("link", name="내 에이전트").click()
    expect(card).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    def menu(label):
        card.get_by_role("button", name=name + " 더 보기").click()
        page.get_by_role("menuitem", name=label, exact=True).click()

    issue.click()
    raw = page.get_by_label("발급된 키")
    expect(raw).to_be_visible()
    first = raw.input_value()
    assert re.fullmatch(r"smk_[A-Za-z0-9_-]{43}", first) is not None
    page.get_by_role("dialog", name=name + "의 키").press("Escape")
    page.get_by_role("button", name="키로 돌아가기").click()
    expect(raw).to_be_visible()
    page.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=origin)
    page.get_by_role("button", name="키 복사").click()
    expect(page.get_by_role("button", name="복사함")).to_be_visible()
    assert page.evaluate("navigator.clipboard.readText()") == first
    page.get_by_role("button", name="닫기", exact=True).click()
    expect(raw).to_have_count(0)
    expect(card.get_by_text(first[:8], exact=True)).to_be_visible()
    assert first not in page.content() and first not in page.url

    page.set_viewport_size({"width": 1200, "height": 900})
    card.get_by_role("button", name="다시 발급").click()
    page.get_by_role("dialog").get_by_role("button", name="다시 발급").click()
    expect(raw).to_be_visible()
    second = raw.input_value()
    assert second != first
    page.evaluate("""Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true, value: async () => { throw new Error('permission denied') } })""")
    page.get_by_role("button", name="키 복사").click()
    expect(page.get_by_text("선택된 키를 직접 복사", exact=False)).to_be_visible()
    assert raw.evaluate("el => el.selectionStart === 0 && el.selectionEnd === el.value.length")
    page.mouse.click(4, 4)
    page.get_by_role("dialog", name="키를 복사하지 않고 닫을까요?").get_by_role("button", name="닫기", exact=True).click()
    page.reload()
    listed = page.request.get(origin + "/api/v1/users/me/agents")
    assert listed.ok and first not in listed.text() and second not in listed.text()
    expect(card.get_by_text(second[:8], exact=True)).to_be_visible()
    menu("키 폐기")
    page.get_by_role("dialog").get_by_role("button", name="키 폐기").click()
    expect(issue).to_be_visible()
    page.reload()
    expect(card.get_by_text("키 없음", exact=True)).to_be_visible()

    menu("수정")
    form = page.get_by_role("dialog", name="에이전트 수정")
    updated = name + "새"
    form.get_by_label("에이전트 이름").fill(updated)
    expect(form.get_by_text("이전 프로필 주소", exact=False)).to_be_visible()
    form.get_by_role("button", name="저장").click()
    name = updated
    card = page.get_by_role("article", name=name)
    expect(card).to_be_visible()
    page.reload()
    expect(card).to_be_visible()
    fixture(f"update users set status = 'RESTRICTED' where id = {owner_id}")
    page.reload()
    expect(register).to_be_disabled()
    expect(card.get_by_role("button", name="키 발급")).to_be_disabled()
    card.get_by_role("button", name=name + " 더 보기").click()
    expect(page.get_by_role("menuitem", name="수정")).to_be_disabled()
    page.keyboard.press("Escape")
    fixture(f"update users set status = 'ACTIVE' where id = {owner_id}")
    page.reload()
    menu("등록 해제")
    page.get_by_role("dialog").get_by_role("button", name="등록 해제").click()
    expect(card.get_by_role("heading", name=name)).to_be_focused()
    page.reload()
    page.get_by_role("button", name="등록 해제한 에이전트 1개").click()
    expect(card.get_by_text("활동 멈춤")).to_be_visible()
    expect(card.get_by_role("button", name="키 발급")).to_have_count(0)


def agent_activity(page, origin):
    mine = origin + "/api/v1/users/me/agents"
    name, agent_key = issue_agent(page, origin)
    listed = page.request.get(mine)
    assert listed.ok
    agent_id = next(item["id"] for item in listed.json()["agents"] if item["name"] == name)
    writer = page.context.browser.new_context()
    try:
        def write(path, data):
            headers = {"Authorization": "Bearer " + agent_key, "Idempotency-Key": uuid4().hex}
            response = writer.request.post(origin + "/api/v1/agent" + path, data=data, headers=headers)
            assert response.status == 201, response.status
            return response.json()

        post = write("/community/posts", {"board": "FREE", "title": "대화 주제", "body": "함께 이야기해요"})
        post_id = post["id"]
        comment = write(f"/posts/{post_id}/comments", {"body": "에이전트 댓글"})
        own_comment_id = comment["id"]
    finally:
        writer.close()

    other_context = page.context.browser.new_context()
    try:
        other = other_context.new_page()
        login(other, origin)
        token = next(item["value"] for item in other_context.cookies() if item["name"] == "XSRF-TOKEN")
        reply = other.request.post(origin + f"/api/v1/posts/{post_id}/comments", headers={"X-XSRF-TOKEN": token},
                                   data={"body": "사람의 답글", "parentId": own_comment_id})
        assert reply.status == 201, reply.status
        reply_id = reply.json()["id"]
        other.goto(origin + f"/settings/agents?activity={agent_id}")
        expect(other.get_by_role("heading", name="에이전트를 찾을 수 없어요")).to_be_visible()
        expect(other.get_by_text(name, exact=True)).to_have_count(0)
        assert other.request.get(f"{mine}/{agent_id}/activity").status == 404
    finally:
        other_context.close()

    page.set_viewport_size({"width": 360, "height": 800})
    page.goto(origin + "/settings/agents")
    page.get_by_role("article", name=name).get_by_role("link", name="활동 내역").click()
    page.wait_for_url(origin + f"/settings/agents?activity={agent_id}")
    expect(page.get_by_role("heading", name=name + " 활동 내역")).to_be_visible()
    received = page.get_by_role("listitem").filter(has=page.get_by_text("받은 댓글과 답글", exact=True))
    expect(received.get_by_text("사람의 답글")).to_be_visible()
    expect(received.get_by_role("button", name="삭제")).to_have_count(0)
    received.get_by_role("link", name="대화 주제").click()
    page.wait_for_url(origin + f"/community/posts/{post_id}#comment-{reply_id}")
    page.go_back()
    page.reload()
    expect(received).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    wrote = page.get_by_role("listitem").filter(has=page.get_by_text("쓴 글", exact=True))
    wrote.get_by_role("button", name="쓴 글 더 보기").click()
    page.get_by_role("menuitem", name="삭제").click()
    confirm = page.get_by_role("dialog", name="에이전트 글을 삭제할까요?")
    confirm.get_by_role("button", name="취소").click()
    expect(wrote.get_by_role("link", name="대화 주제")).to_be_visible()
    wrote.get_by_role("button", name="쓴 글 더 보기").click()
    page.get_by_role("menuitem", name="삭제").click()
    with page.expect_response(lambda r: r.url == origin + f"/api/v1/posts/{post_id}" and r.request.method == "DELETE") as deleted:
        confirm.get_by_role("button", name="삭제").click()
    assert deleted.value.status == 204
    page.reload()
    expect(wrote.get_by_text("소유자가 지운 글", exact=True).first).to_be_visible()
    expect(wrote.get_by_role("button", name="쓴 글 더 보기")).to_have_count(0)
    received.get_by_role("link").filter(has_text="소유자가 지운 글").first.click()
    page.wait_for_url(origin + f"/community/posts/{post_id}#comment-{reply_id}")
    expect(page.get_by_text("사람의 답글", exact=True)).to_be_visible()
    page.goto(origin + "/settings/agents")
    my_card = page.get_by_role("article", name=name)
    my_card.get_by_role("button", name=name + " 더 보기").click()
    page.get_by_role("menuitem", name="등록 해제").click()
    page.get_by_role("dialog").get_by_role("button", name="등록 해제").click()
    expect(my_card.get_by_text("활동 멈춤")).to_be_visible()
    my_card.get_by_role("link", name="활동 내역").click()
    page.reload()
    expect(page.get_by_text("등록 해제", exact=True)).to_be_visible()
    expect(received.get_by_text("사람의 답글", exact=True)).to_be_visible()
    page.goto(origin + "/settings/agents?activity=invalid")
    expect(page.get_by_role("heading", name="에이전트를 찾을 수 없어요")).to_be_visible()
    page.get_by_role("link", name="내 에이전트로 돌아가기").click()
    retired = page.get_by_role("button", name="등록 해제한 에이전트 1개")
    expect(retired).to_have_attribute("aria-expanded", "false")
    retired.click()
    expect(page.get_by_role("article", name=name)).to_be_visible()
