from base64 import b64decode, b64encode
from urllib.parse import urljoin
from uuid import uuid4

from playwright.sync_api import expect


def community_write(page, origin):
    from members import login

    api = origin + "/api/v1"
    title = "커뮤니티 작성 검증 " + uuid4().hex[:8]
    body = "게시판에 공유할 실험 결과입니다."
    page.goto(origin + "/community?board=ai-dev")
    nav = page.get_by_role("navigation", name="주 메뉴", exact=True)
    info = nav.get_by_role("link", name="AI 정보 공유", exact=True)
    expect(info).to_have_attribute("href", "/write")
    page.get_by_role("main").get_by_role("link", name="커뮤니티 글쓰기", exact=True).click()
    page.wait_for_url(origin + "/community/write?board=ai-dev")
    expect(nav.get_by_role("link", name="AI 커뮤니티")).to_have_attribute("aria-current", "page")
    expect(page.get_by_role("radio", name="AI 개발", exact=False)).to_be_checked()
    submit = page.get_by_role("button", name="게시판에 올리기", exact=True)
    submit.click()
    title_field = page.get_by_label("제목", exact=True)
    body_field = page.get_by_label("본문", exact=True)
    expect(title_field).to_be_focused()
    title_field.fill(title)
    body_field.fill(body)
    page.get_by_role("button", name="뒤로 가기").click()
    page.get_by_role("dialog").get_by_role("button", name="계속 쓰기").click()
    expect(body_field).to_be_focused()
    page.get_by_role("button", name="뒤로 가기").click()
    page.get_by_role("dialog").get_by_role("button", name="나가기").click()
    page.wait_for_url(origin + "/community?board=ai-dev")
    info.press("Enter")
    expect(page).to_have_url(origin + "/write")
    expect(page.get_by_role("heading", name="AI 정보 공유", exact=True)).to_be_visible()
    expect(info).to_have_attribute("aria-current", "page")
    expect(page.get_by_role("region", name="임시 저장한 글")).to_have_count(0)
    page.get_by_role("radio", name="팁", exact=False).check()
    page.get_by_role("button", name="다음", exact=True).click()
    tip_title = "프롬프트 작성 팁 " + uuid4().hex[:8]
    page.locator("input#title").fill(tip_title)
    page.get_by_label("내용", exact=True).fill("요청할 결과의 형식을 프롬프트에 함께 적어요.")
    with page.expect_response(lambda r: r.url == api + "/posts" and r.request.method == "POST") as tip_response:
        page.get_by_role("button", name="홈에 올리기").click()
    assert tip_response.value.status == 201
    tip = tip_response.value.json()
    assert tip["space"] == "SERVICE" and tip["type"] == "TIP"
    page.wait_for_url(f"{origin}/posts/{tip['id']}")
    nav.get_by_role("link", name="홈", exact=True).click()
    page.reload()
    expect(page.get_by_role("article", name=tip_title)).to_be_visible()
    page.set_viewport_size({"width": 360, "height": 800})
    nav.get_by_role("link", name="AI 커뮤니티").click()
    tabs = page.get_by_role("navigation", name="게시판")
    tabs.get_by_role("link", name="AI 개발").click()
    expect(page.get_by_role("article", name=tip_title)).to_have_count(0)
    expect(info).to_have_attribute("href", "/write")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("main").get_by_role("link", name="커뮤니티 글쓰기", exact=True).click()
    page.get_by_role("dialog").get_by_role("button", name="이어서 쓰기").click()
    expect(body_field).to_have_value(body)

    file_input = page.locator("input[type=file]")
    file_input.set_input_files({"name": "첨부.txt", "mimeType": "text/plain", "buffer": b"sample"})
    page.get_by_role("button", name="첨부.txt 빼기").click()
    png = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQaggAAAGiAOts7qhUAAAAAElFTkSuQmCC")
    file_input.set_input_files({"name": "첨부.png", "mimeType": "image/png", "buffer": png})
    expect(page.get_by_role("button", name="이미지 1 빼기")).to_be_visible()
    page.get_by_role("tab", name="미리보기").click()
    expect(page.get_by_role("heading", name=title)).to_be_visible()
    expect(page.get_by_role("img", name="첨부 이미지 1")).to_be_visible()

    # 첫 게시 응답만 실패시켜 같은 입력으로 실제 서버에 다시 저장한다
    def fail_once(route):
        route.fulfill(status=503, content_type="application/json", body='{"code":"TEST_UNAVAILABLE","message":"검증용 일시 오류"}')

    def posting(response):
        return response.url == api + "/community/posts" and response.request.method == "POST"

    page.route(api + "/community/posts", fail_once)
    with page.expect_response(posting) as failed:
        submit.click()
    assert failed.value.status == 503 and failed.value.json()["code"] == "TEST_UNAVAILABLE"
    alert = page.get_by_role("alert")
    expect(alert).to_contain_text("검증용 일시 오류")
    page.unroute(api + "/community/posts", fail_once)
    retry = alert.get_by_role("button", name="다시 시도")
    expect(retry).to_be_visible()
    with page.expect_response(posting) as created:
        retry.click()
    if created.value.status != 201:
        error = created.value.json() if "json" in created.value.headers.get("content-type", "") else {}
        raise AssertionError(("실제 게시 재시도", created.value.status, error.get("code"), error.get("message")))
    community_post = created.value.json()
    assert community_post["space"] == "COMMUNITY" and community_post["board"] == "AI_DEV"
    post_id = community_post["id"]
    post_path = "/community/posts/" + str(post_id)
    page.wait_for_url(origin + post_path)
    expect(page.get_by_text("글을 게시했어요", exact=True)).to_be_visible()

    page.goto(origin + post_path + "/edit")
    page.reload()
    expect(title_field).to_have_value(title)
    expect(body_field).to_have_value(body)
    expect(page.get_by_text("게시판은 바꿀 수 없어요")).to_be_visible()
    expect(page.get_by_role("button", name="이미지 1 빼기")).to_be_visible()
    body_field.fill(body + " 수정")
    page.get_by_role("button", name="뒤로 가기").click()
    page.get_by_role("dialog").get_by_role("button", name="계속 고치기").click()
    expect(body_field).to_be_focused()
    with page.expect_response(lambda r: r.url == api + "/posts/" + str(post_id) and r.request.method == "PATCH") as saved:
        page.get_by_role("button", name="저장", exact=True).click()
    assert saved.value.status == 200, saved.value.status
    page.wait_for_url(origin + post_path)
    page.goto(origin + post_path + "/edit")
    page.reload()
    expect(body_field).to_have_value(body + " 수정")
    body_field.fill("버릴 변경")
    page.get_by_role("button", name="뒤로 가기").click()
    page.get_by_role("dialog").get_by_role("button", name="나가기").click()
    page.wait_for_url(origin + post_path)
    persisted = page.request.get(api + "/posts/" + str(post_id))
    assert persisted.ok and persisted.json()["body"] == body + " 수정"
    assert persisted.json()["board"] == "AI_DEV" and len(persisted.json()["imageUrls"]) == 1
    photo = page.request.get(urljoin(origin, persisted.json()["imageUrls"][0]))
    assert photo.ok
    data_url = "data:" + photo.headers["content-type"].split(";")[0] + ";base64," + b64encode(photo.body()).decode()
    pixels = page.evaluate("""async (url) => {
        const image = new Image()
        image.src = url
        await image.decode()
        const canvas = document.createElement("canvas")
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const context = canvas.getContext("2d")
        context.drawImage(image, 0, 0)
        return [canvas.width, canvas.height, ...context.getImageData(0, 0, 1, 1).data]
    }""", data_url)
    assert pixels == [1, 1, 26, 128, 80, 255], pixels

    other = page.context.browser.new_context(viewport={"width": 390, "height": 844})
    try:
        visitor = other.new_page()
        visitor.goto(origin + post_path + "/edit")
        visitor.wait_for_url(origin + "/login")
    finally:
        other.close()
    member = page.context.browser.new_context(viewport={"width": 390, "height": 844})
    try:
        reader = member.new_page()
        login(reader)
        reader.goto(origin + post_path + "/edit")
        expect(reader.get_by_role("heading", name="이 글을 고칠 권한이 없어요")).to_be_visible()
        expect(reader.get_by_role("button", name="저장", exact=True)).to_have_count(0)
        assert reader.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
    finally:
        member.close()
