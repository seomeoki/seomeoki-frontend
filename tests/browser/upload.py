import base64
import re
from time import monotonic, sleep
from urllib.parse import quote

from playwright.sync_api import expect


SAMPLE_PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQaggAAAGiAOts7qhUAAAAAElFTkSuQmCC")


def expect_sample_image(image):
    decoded = image.evaluate("""async image => {
        await image.decode();
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        const pixel = context.getImageData(0, 0, 1, 1).data;
        return [image.naturalWidth, image.naturalHeight, ...pixel];
    }""")
    assert decoded == [1, 1, 26, 128, 80, 255], decoded


def upload(page, origin):
    picture = {"name": "profile.png", "mimeType": "image/png", "buffer": SAMPLE_PNG}
    presign = origin + "/api/v1/files/presign"
    profile_api = origin + "/api/v1/users/me"
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(origin + "/settings")
    file = page.get_by_label("프로필 사진 파일")
    alert = page.get_by_role("alert")
    photo = page.get_by_role("group", name="프로필 사진")
    save = page.get_by_role("button", name="저장", exact=True)

    def choose():
        with page.expect_response(lambda response: response.url == presign and response.request.method == "POST") as signed:
            file.set_input_files(picture)
        return signed.value

    def save_profile():
        with page.expect_response(lambda response: response.url == profile_api and response.request.method == "PATCH") as saved:
            save.focus()
            save.press("Enter")
        assert saved.value.ok, saved.value.status
        return saved.value.json()

    first = choose()
    assert first.ok, first.status
    first_url = first.json()["fileUrl"]
    expect(photo.locator("img")).to_have_attribute("src", first_url)
    assert save_profile()["profileImageUrl"] == first_url
    page.wait_for_url("**/users/*")
    page.goto(origin + "/settings")
    nickname = "사진" + page.get_by_label("닉네임", exact=True).input_value()
    bio = "사진 제한 중 저장한 소개"
    page.get_by_label("닉네임", exact=True).fill(nickname)
    page.get_by_label("소개", exact=True).fill(bio)

    blocked = choose()
    assert blocked.status == 429 and blocked.json()["code"] == "RATE_LIMITED"
    seconds = int(blocked.headers["retry-after"])
    assert 1 <= seconds <= 60
    ready_at = monotonic() + seconds + 0.25
    expect(alert).to_contain_text("사진 업로드 횟수 제한")
    expect(alert).to_contain_text(re.compile(r"\d+월 \d+일.*\d{1,2}:\d{2}:\d{2}부터 다시 올릴 수 있어요"))
    expect(alert).to_contain_text("바꾼 닉네임과 소개는 지금 저장할 수 있어요")
    expect(save).to_be_enabled()
    saved = save_profile()
    assert (saved["nickname"], saved["bio"], saved["profileImageUrl"]) == (nickname, bio, first_url)
    page.wait_for_url("**/users/*")
    page.reload()
    expect(page.get_by_text(bio, exact=True)).to_be_visible()
    assert page.request.get(origin + "/api/v1/users/" + quote(nickname)).json()["profileImageUrl"] == first_url

    page.goto(origin + "/settings")
    expect(page.get_by_label("닉네임", exact=True)).to_have_value(nickname)
    expect(page.get_by_label("소개", exact=True)).to_have_value(bio)
    sleep(max(0, ready_at - monotonic()))
    retry = choose()
    assert retry.ok, retry.status
    next_url = retry.json()["fileUrl"]
    assert next_url != first_url
    expect(photo.locator("img")).to_have_attribute("src", next_url)
    assert save_profile()["profileImageUrl"] == next_url
    page.wait_for_url("**/users/*")
    page.reload()
    avatar = page.get_by_role("main").locator("img").first
    expect(avatar).to_have_attribute("src", next_url)
    expect_sample_image(avatar)

    # 일반 업로드 실패는 서명 요청 하나에만 오류를 주입한다
    page.goto(origin + "/settings")
    page.route(presign, lambda route: route.fulfill(status=503, json={"code": "STORAGE_UNAVAILABLE", "message": "저장소를 사용할 수 없어요"}))
    assert choose().status == 503
    expect(alert).to_contain_text("저장소를 사용할 수 없어요")
    expect(alert).not_to_contain_text("횟수 제한")
