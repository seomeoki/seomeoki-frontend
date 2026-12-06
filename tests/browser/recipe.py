from datetime import datetime
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect


def publish(page):
    with page.expect_response(
        lambda response: response.request.method == "POST"
        and urlsplit(response.url).path == "/api/v1/posts"
    ) as saved:
        page.get_by_role("button", name="홈에 올리기", exact=True).click()
    response = saved.value
    assert response.status == 201, response.status
    post = response.json()
    page.wait_for_url(f"**/posts/{post['id']}")
    if post.get("title"):
        expect(page.get_by_role("heading", name=post["title"], exact=True)).to_be_visible()
    return post


def create_recipe(page, origin, title, design=False, result_link=None):
    page.goto(origin + "/write?type=RECIPE")
    page.get_by_label("제목", exact=True).fill(title)
    page.get_by_label("한 줄 소개").fill("처음 소개")
    page.get_by_label("주제", exact=True).select_option(label="개발")
    tool = page.get_by_label("도구 1", exact=True)
    expect(tool.locator("option").nth(1)).to_be_attached()
    tool.select_option(index=1)
    page.get_by_label("도구 1의 모델명").fill("검증 모델")
    page.get_by_label("난이도", exact=True).select_option("BEGINNER")
    if design:
        page.get_by_label("개발 단계 (선택)").select_option(label="디자인")
    page.get_by_label("프롬프트", exact=True).fill("한 줄로 요약해 주세요")
    page.get_by_label("결과 글 (선택)").fill("검증 결과")
    if result_link:
        page.get_by_label("결과 링크 (선택)").fill(result_link)
    return publish(page)


def stage(page, origin):
    post = create_recipe(page, origin, "개발 단계 검증", design=True)
    assert post["recipe"]["devStage"] == "DESIGN"
    expect(page.get_by_text("디자인", exact=True)).to_be_visible()
    page.goto(origin + "/topics/development")
    group = page.get_by_role("group", name="개발 단계")
    design = group.get_by_role("button", name="디자인", exact=True)
    with page.expect_response(
        lambda response: urlsplit(response.url).path == "/api/v1/posts"
        and parse_qs(urlsplit(response.url).query).get("devStage") == ["DESIGN"]
    ) as filtered:
        design.focus()
        design.press("Enter")
    assert filtered.value.ok
    assert post["id"] in [item["id"] for item in filtered.value.json()["items"]]
    page.reload()
    expect(design).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_role("heading", name="디자인 단계 글")).to_be_visible()
    link = page.get_by_role("link", name=post["title"]).first
    link.click()
    expect(page.get_by_role("heading", name=post["title"])).to_be_visible()
    page.goto(f"{origin}/posts/{post['id']}/edit")
    expect(page.get_by_label("개발 단계 (선택)")).to_have_value("DESIGN")
    expect(page.locator("#devStage option:checked")).to_have_text("디자인")


def freshness(page, origin):
    note = page.get_by_text("고쳐도 확인 날짜는 그대로예요", exact=True)
    post = create_recipe(page, origin, "확인 날짜 검증")
    detail = f"{origin}/posts/{post['id']}"
    api = f"{origin}/api/v1/posts/{post['id']}"
    before = page.request.get(api).json()["recipe"]["verifiedAt"]
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(detail + "/edit")
    expect(note).to_be_visible()
    assert page.locator("html").evaluate("(el) => el.scrollWidth <= el.clientWidth")
    page.get_by_label("한 줄 소개").fill("수정한 소개")
    with page.expect_response(lambda r: r.url == api and r.request.method == "PATCH") as saved:
        page.get_by_role("button", name="저장", exact=True).click()
    assert saved.value.ok
    page.wait_for_url(detail)
    page.reload()
    expect(page.get_by_text("수정한 소개", exact=True)).to_be_visible()
    after_edit = page.request.get(api).json()["recipe"]["verifiedAt"]
    assert after_edit == before, (before, saved.value.json()["recipe"]["verifiedAt"], after_edit)
    with page.expect_response(lambda r: r.url == api + "/verify" and r.request.method == "POST") as confirmed:
        page.get_by_role("button", name="지금도 되는지 확인했어요").click()
    assert confirmed.value.ok
    after = page.request.get(api).json()["recipe"]["verifiedAt"]
    print(f"확인 날짜: 저장 전 {before}, 편집 후 {after_edit}, 재확인 후 {after}")
    assert datetime.fromisoformat(after.replace("Z", "+00:00")) > datetime.fromisoformat(before.replace("Z", "+00:00"))
    page.reload()
    expect(page.get_by_text("수정한 소개", exact=True)).to_be_visible()
    assert page.request.get(api).json()["recipe"]["verifiedAt"] == after
    page.goto(origin + "/write?type=RECIPE")
    expect(page.get_by_role("heading", name="레시피 쓰기")).to_be_visible()
    expect(note).to_have_count(0)
    page.goto(origin + "/write?type=STORY")
    page.get_by_label("내용", exact=True).fill("일반 글의 수정 안내 검증")
    expect(page.get_by_role("heading", name="자유 글 쓰기")).to_be_visible()
    story = publish(page)
    assert story["type"] == "STORY"
    page.goto(f"{origin}/posts/{story['id']}/edit")
    expect(page.get_by_role("heading", name="자유 글 고치기")).to_be_visible()
    expect(note).to_have_count(0)
    page.goto(origin + "/")
    page.get_by_role("button", name="자유", exact=True).click()
    card = page.get_by_role("article", name="일반 글의 수정 안내 검증")
    expect(card.get_by_text("자유", exact=True)).to_be_visible()
    page.reload()
    expect(card).to_be_visible()

def result_link(page, origin):
    address = "http://127.0.0.1:8080/robots.txt"
    post = create_recipe(page, origin, "결과 링크 검증", result_link=address)
    assert post["recipe"]["resultLink"] == address
    page.reload()
    link = page.get_by_role("link", name=address)
    link.focus()
    link.press("Enter")
    dialog = page.get_by_role("dialog")
    expect(dialog.get_by_text(address, exact=True)).to_be_visible()
    dialog.get_by_role("button", name="취소").click()
    expect(dialog).to_have_count(0)
    expect(link).to_be_focused()
    link.press("Enter")
    with page.context.expect_page() as opened:
        dialog.get_by_role("button", name="이동하기").click()
    opened.value.wait_for_url(address)
    assert page.url == f"{origin}/posts/{post['id']}"
    opened.value.close()
