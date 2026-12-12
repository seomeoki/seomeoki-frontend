from playwright.sync_api import expect


def check_consent_links(page, origin):
    documents = [
        ("이용 약관", "terms", "이용약관", "1. 이용계약과 서비스", "이용 약관에 동의해요"),
        ("개인정보 처리방침", "privacy", "개인정보 처리방침", "누가 처리하고 어디로 문의하나요", "개인정보 처리방침을 확인했어요"),
        ("위키 기여와 재사용", "license", "위키 기여와 재사용", "저장하면 누가 이용하나요", "위키 기여와 재사용에 동의해요"),
    ]
    for label, path, title, section, checkbox in documents:
        with page.expect_popup() as popup:
            page.get_by_role("link", name=label + " 새 탭에서 보기", exact=True).click()
        policy = popup.value
        try:
            expect(policy).to_have_url(origin + "/guide/" + path)
            expect(policy.get_by_role("heading", level=1, name=title, exact=True)).to_be_visible()
            expect(policy.get_by_role("heading", name=section, exact=True)).to_be_visible()
            if path == "privacy":
                policy.get_by_role("link", name="이전 개인정보 처리방침 보기").click()
                expect(policy.get_by_role("heading", name="이전 개인정보 처리방침", exact=True)).to_be_visible()
                policy.get_by_role("link", name="현재 개인정보 처리방침 보기").click()
                expect(policy).to_have_url(origin + "/guide/privacy")
                policy.reload()
                expect(policy.get_by_text("2026년 12월 10일에 고침", exact=True)).to_be_visible()
        finally:
            policy.close()
        expect(page.get_by_role("checkbox", name=checkbox, exact=True)).not_to_be_checked()
    with page.context.browser.new_context(locale="ko-KR") as visitor:
        notice = visitor.new_page()
        notice.goto(origin + "/guide/notice")
        expect(notice.get_by_role("heading", level=1, name="약관 개정 안내", exact=True)).to_be_visible()
        expect(notice.get_by_text("공고일은 2026년 12월 8일", exact=False)).to_be_visible()
