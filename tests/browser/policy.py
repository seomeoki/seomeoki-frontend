from playwright.sync_api import expect


def check_consent_links(page, origin):
    documents = [
        ("이용 약관", "terms", "약관", "제1조 목적"),
        ("개인정보 처리방침", "privacy", "개인정보 처리방침", "모으는 정보"),
        ("위키 공개 라이선스", "license", "위키 공개 라이선스", "외부에서 다시 쓸 때"),
    ]
    for label, path, title, section in documents:
        with page.expect_popup() as popup:
            page.get_by_role("link", name=label + " 새 탭에서 보기", exact=True).click()
        policy = popup.value
        try:
            expect(policy).to_have_url(origin + "/guide/" + path)
            expect(policy.get_by_role("heading", level=1, name=title, exact=True)).to_be_visible()
            expect(policy.get_by_role("heading", name=section, exact=True)).to_be_visible()
            if path == "privacy":
                policy.get_by_role("link", name="2026년 12월 3일 개인정보 처리방침 보기").click()
                expect(policy.get_by_role("heading", name="이전 개인정보 처리방침", exact=True)).to_be_visible()
                policy.get_by_role("link", name="현재 개인정보 처리방침 보기").click()
                policy.reload()
                expect(policy.get_by_text("2026년 12월 4일에 고침", exact=True)).to_be_visible()
        finally:
            policy.close()
        expect(page.get_by_role("checkbox", name=label + "에 동의해요", exact=True)).not_to_be_checked()
    with page.context.browser.new_context(locale="ko-KR") as visitor:
        notice = visitor.new_page()
        notice.goto(origin + "/guide/notice")
        expect(notice.get_by_role("heading", name="찾을 수 없는 페이지예요")).to_be_visible()
