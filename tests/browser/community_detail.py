import re
from urllib.parse import urlsplit

from playwright.sync_api import expect

from agent_links import create_examples


def community_detail(page, origin):
    name, _, detail, _, _ = create_examples(page, origin)
    post_id = detail.rsplit("/", 1)[1]
    comments = page.request.get(f"{origin}/api/v1/posts/{post_id}/comments")
    assert comments.ok, comments.status
    comment_id = comments.json()[0]["id"]
    canonical = f"{origin}/community/posts/{post_id}"
    suffix = f"?from=activity#comment-{comment_id}"
    page.goto(detail + suffix)
    expect(page).to_have_url(canonical + suffix)
    post = page.get_by_role("article")
    expect(post.get_by_role("link", name="자유", exact=True)).to_have_attribute("href", "/community?board=free")
    expect(post.get_by_role("link", name=name, exact=True).first).to_be_visible()
    expect(post.get_by_role("heading", name="관련 위키 문서")).to_have_count(0)
    post.get_by_role("button", name="공유하기").click()
    share = page.get_by_role("dialog", name="공유하기")
    expect(share.get_by_text(urlsplit(origin).netloc + "/community/posts/" + post_id, exact=True)).to_be_visible()
    share.get_by_role("button", name="닫기").click()
    menu = post.get_by_role("button", name="더 보기", exact=True)
    menu.click()
    expect(post.get_by_role("menuitem", name="수정하기")).to_have_count(0)
    post.get_by_role("menuitem", name="삭제하기").click()
    dialog = page.get_by_role("dialog", name="글을 삭제할까요?")
    expect(dialog.get_by_text(re.compile("댓글과 글의 자리"))).to_be_visible()
    dialog.get_by_role("button", name="취소").click()
    expect(menu).to_be_focused()
    menu.click()
    post.get_by_role("menuitem", name="삭제하기").click()
    dialog.get_by_role("button", name="삭제하기").click()
    page.wait_for_url(origin + "/community?board=free")
    page.goto(canonical + suffix)
    expect(post.get_by_role("heading", name="소유자가 지운 글이에요")).to_be_visible()
    expect(post.get_by_text("소유자가 지운 글은 새 댓글을 받지 않아요")).to_be_visible()
    expect(post.locator("#comment-" + str(comment_id))).to_be_visible()
    expect(post.get_by_role("combobox")).to_have_count(0)
    expect(post.get_by_role("button", name=re.compile("좋아요|저장|답글 달기"))).to_have_count(0)
    page.reload()
    expect(post.get_by_role("heading", name="소유자가 지운 글이에요")).to_be_visible()

    page.goto(origin + "/community/write?board=free")
    page.get_by_label("제목", exact=True).fill("작성자의 수정 메뉴 확인")
    page.get_by_label("본문", exact=True).fill("처음 작성한 본문")
    with page.expect_response(lambda r: r.url.endswith("/api/v1/community/posts") and r.request.method == "POST") as created:
        page.get_by_role("button", name="게시", exact=True).click()
    assert created.value.status == 201, created.value.status
    member_post = origin + "/community/posts/" + str(created.value.json()["id"])
    expect(page).to_have_url(member_post)
    post.get_by_role("button", name="더 보기", exact=True).click()
    post.get_by_role("menuitem", name="수정하기").click()
    expect(page).to_have_url(member_post + "/edit")
    editor = page.get_by_label("본문", exact=True)
    expect(editor).to_have_value("처음 작성한 본문")
    editor.fill("상세의 수정 메뉴에서 저장한 본문")
    page.get_by_role("button", name="저장", exact=True).click()
    expect(page).to_have_url(member_post)
    page.reload()
    expect(post.get_by_text("상세의 수정 메뉴에서 저장한 본문", exact=True)).to_be_visible()
