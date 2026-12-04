import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { meQueryKey } from '../../features/auth'
import { emptyForm, readDraft } from '../../features/post/write/form'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import PostEditPage from '../post-edit/PostEditPage'
import PostWritePage from './PostWritePage'

const me = { id: 1, nickname: '나', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const topics = [{ id: 1, slug: 'study', name: '공부' }, { id: 7, slug: 'development', name: '개발' }]
const tools = [{ id: 3, slug: 'chatgpt', name: 'ChatGPT' }]
const detail = (extra: object = {}) => ({
  id: 30, type: 'STORY', title: '제목', body: '본문', topicId: null, tools: [], author: { id: 1, nickname: '나', profileImageUrl: null, withdrawn: false },
  tags: ['영어'], imageUrls: [], usedRecipe: null, recipe: null, acceptedCommentId: null, likeCount: 0, commentCount: 0, saveCount: 0,
  pinned: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', viewer: null, ...extra,
})

const routes = [{
  element: <AppLayout />,
  children: [
    { path: '/write', element: <PostWritePage /> },
    { path: '/posts/:id/edit', element: <PostEditPage /> },
    { path: '/posts/:id', element: <p>글 상세 화면</p> },
    { path: '/login', element: <p>로그인 화면</p> },
  ],
}]

type Setup = { viewer?: object | null; create?: (body: Record<string, unknown>) => Response; update?: (body: Record<string, unknown>) => Response; initialPost?: object; upload?: Promise<Response> }

function setup({ viewer = me, create, update, initialPost, upload }: Setup = {}) {
  const sent: Record<string, unknown>[] = []
  mockApi((url, init) => {
    const path = url.pathname.replace('/api/v1', '')
    const method = init.method ?? 'GET'
    if (path === '/auth/me') return viewer ? Response.json(viewer) : unauthorized()
    if (path === '/notifications/unread-count') return Response.json({ count: 0 })
    if (path === '/files/presign' && upload) return Response.json({
      uploadUrl: '/test-upload', method: 'PUT', headers: {}, fileUrl: '/images/first.png',
    })
    if (path === '/test-upload') return upload
    if (path === '/topics') return Response.json(topics)
    if (path === '/tools') return Response.json(tools)
    if (path === '/posts' && method === 'GET') return Response.json({ items: [], nextCursor: null })
    if (path === '/search' && url.searchParams.get('scope') === 'POSTS' && url.searchParams.get('type') === 'RECIPE') {
      return Response.json({ posts: { items: [detail({ id: 9, type: 'RECIPE', title: '공개 원본' })], nextCursor: null }, wiki: null })
    }
    if (path.endsWith('/tried') || path === '/users/me/saves') return Response.json({ items: [], nextCursor: null })
    if (path === '/posts' && method === 'POST') {
      const body = JSON.parse(String(init.body))
      sent.push(body)
      return create ? create(body) : Response.json(detail({ id: 31 }), { status: 201 })
    }
    if (path === '/posts/30' && method === 'GET') return Response.json(detail(initialPost))
    if (path === '/posts/40' && method === 'GET') return Response.json(detail({ id: 40, author: { id: 9, nickname: '남', profileImageUrl: null, withdrawn: false } }))
    if (path === '/posts/30' && method === 'PATCH') {
      const body = JSON.parse(String(init.body))
      sent.push(body)
      return update ? update(body) : Response.json(detail())
    }
  })
  return sent
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())

describe('글쓰기', () => {
  it('상단 뒤로 가기를 취소하면 입력 위치를 지키고 나가기 선택 시 마지막 입력을 복원한다', async () => {
    setup()
    const user = userEvent.setup()
    renderRoutes(routes, '/write')
    await user.click(await screen.findByRole('radio', { name: /^자유/ }))
    await user.click(screen.getByRole('button', { name: '다음' }))
    const body = screen.getByRole('textbox', { name: '내용' })
    await user.type(body, '마지막 입력')
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }))
    await user.click(screen.getByRole('button', { name: '계속 쓰기' }))
    await waitFor(() => expect(body).toHaveFocus())
    await user.type(body, '까지')
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }))
    await user.click(screen.getByRole('button', { name: '나가기' }))
    await user.click(await screen.findByRole('button', { name: '이어서 쓰기' }))
    expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('마지막 입력까지')
  })

  it('새로고침 직전의 입력과 비운 본문을 작성자 초안에 반영한다', async () => {
    setup()
    const user = userEvent.setup()
    renderRoutes(routes, '/write?type=TIP')
    const body = await screen.findByRole('textbox', { name: '내용' })
    await user.type(body, '새로고침')
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true)
    expect(readDraft(me.id, 'TIP')?.form.body).toBe('새로고침')
    await user.clear(body)
    window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    expect(readDraft(me.id, 'TIP')).toBeNull()
  })

  it('첫 이미지를 붙여넣고 나가려 하면 복구 제한을 안내하고 계속 쓰면 게시에 포함한다', async () => {
    let finish!: (response: Response) => void
    const upload = new Promise<Response>((resolve) => { finish = resolve })
    const sent = setup({ upload })
    const user = userEvent.setup()
    renderRoutes(routes, '/write?type=STORY')
    const body = await screen.findByRole('textbox', { name: '내용' })
    const image = new File(['사진'], 'first.png', { type: 'image/png' })
    fireEvent.paste(body, { clipboardData: { files: [image], items: [] } })
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }))
    expect(screen.getByText(/지금 나가면 올리는 중인 이미지는 복원할 수 없어요/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: '계속 쓰기' }))
    await user.type(body, '사진 설명')
    expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(false)
    expect(readDraft(me.id, 'STORY')?.form).toMatchObject({ body: '사진 설명', imageUrls: [] })
    await act(async () => { finish(new Response()) })
    await screen.findByText('이미지 1')
    expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(true)
    expect(readDraft(me.id, 'STORY')?.form.imageUrls).toEqual(['/images/first.png'])
    await user.click(screen.getByRole('button', { name: '홈에 올리기' }))
    await screen.findByText('글 상세 화면')
    expect(sent[0].imageUrls).toEqual(['/images/first.png'])
  })

  it('기기 저장 실패 시 입력을 보존하고 명시적으로 선택해야 저장 없이 나간다', async () => {
    setup()
    const user = userEvent.setup()
    const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('저장 공간 부족') })
    try {
      renderRoutes(routes, '/write?type=TIP')
      const body = await screen.findByRole('textbox', { name: '내용' })
      await user.type(body, '남겨 둘 입력')
      await user.click(screen.getByRole('button', { name: '뒤로 가기' }))
      await user.click(screen.getByRole('button', { name: '나가기' }))
      expect(screen.getByRole('button', { name: '저장하지 않고 나가기' })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: '계속 쓰기' }))
      expect(body).toHaveValue('남겨 둘 입력')
      expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false)
    } finally { storage.mockRestore() }
  })

  it('공개 레시피를 검색해 원본을 고르고 선택 전 취소와 연결 해제를 구분한다', async () => {
    setup()
    const user = userEvent.setup()
    renderRoutes(routes, '/write?type=RECIPE')
    const opener = await screen.findByRole('button', { name: '원본 고르기' })
    await user.click(opener)
    const search = screen.getByRole('searchbox', { name: '레시피 검색' })
    expect(search).toHaveFocus()
    await user.type(search, '공개')
    await user.click(await screen.findByRole('radio', { name: /공개 원본/ }))
    await user.click(screen.getByRole('button', { name: '닫기' }))
    expect(opener).toHaveFocus()
    expect(screen.queryByText('공개 원본')).not.toBeInTheDocument()
    await user.click(opener)
    await user.type(screen.getByRole('searchbox', { name: '레시피 검색' }), '공개')
    await user.click(await screen.findByRole('radio', { name: /공개 원본/ }))
    await user.click(screen.getByRole('button', { name: '원본으로 연결' }))
    expect(screen.getByText('공개 원본')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '원본 연결 해제' }))
    expect(screen.queryByText('공개 원본')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('유형을 고르면 그 유형의 양식이 열리고 필수 항목이 비면 첫 칸으로 포커스를 옮긴다', async () => {
    const sent = setup()
    const user = userEvent.setup()
    renderRoutes(routes, '/write')
    await user.click(await screen.findByRole('radio', { name: /^레시피/ }))
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(screen.getByRole('heading', { name: '레시피 쓰기' })).toBeInTheDocument()
    expect(screen.queryByText('고쳐도 확인 날짜는 그대로예요')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '홈에 올리기' }))
    expect(screen.getByText('제목을 적어 주세요')).toBeInTheDocument()
    expect(screen.getByText('결과 예시를 이미지, 글, 링크 중 하나 이상 넣어 주세요')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('textbox', { name: '제목' })).toHaveFocus())
    expect(sent).toEqual([])
  })

  it('검색에서 넘어온 질문은 유형과 제목을 채우고 게시하면 상세로 간다', async () => {
    const sent = setup()
    const user = userEvent.setup()
    renderRoutes(routes, '/write?type=QUESTION&title=%EC%97%91%EC%85%80')
    expect(await screen.findByRole('textbox', { name: '제목' })).toHaveValue('엑셀')
    await user.type(screen.getByRole('textbox', { name: '무엇이 막혔나요' }), '수식 오류가 나요')
    await user.selectOptions(screen.getByRole('combobox', { name: '주제' }), '1')
    await user.selectOptions(screen.getByRole('combobox', { name: '도구 1' }), '3')
    await user.type(screen.getByRole('textbox', { name: '태그 (선택)' }), '#엑셀{Enter}')
    await user.click(screen.getByRole('button', { name: '홈에 올리기' }))
    expect(await screen.findByText('글 상세 화면')).toBeInTheDocument()
    expect(sent[0]).toMatchObject({ type: 'QUESTION', title: '엑셀', body: '수식 오류가 나요', topicId: 1, tools: [{ toolId: 3 }], tags: ['엑셀'] })
    expect(await screen.findByText('질문을 게시했어요')).toBeInTheDocument()
  })

  it('주제별 공간에서 넘어오면 고른 유형에 주제를 채운다', async () => {
    setup()
    const user = userEvent.setup()
    renderRoutes(routes, '/write?topic=development')
    await user.click(await screen.findByRole('radio', { name: /^팁/ }))
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(screen.getByRole('combobox', { name: '주제 (선택)' })).toHaveValue('7')
  })

  it('인증 키처럼 보이면 묻고 그대로 올리면 confirm을 붙여 보낸다', async () => {
    const sent = setup()
    const user = userEvent.setup()
    renderRoutes(routes, '/write?type=STORY')
    await user.type(await screen.findByRole('textbox', { name: '내용' }), 'sk-abcdefghijklmnopqrstuv')
    await user.click(screen.getByRole('button', { name: '홈에 올리기' }))
    expect(screen.getByText('1번째 줄에 인증 키처럼 보이는 값이 있어요', { exact: false })).toBeInTheDocument()
    expect(sent).toEqual([])
    await user.click(screen.getByRole('button', { name: '그대로 올리기' }))
    await waitFor(() => expect(sent[0]).toMatchObject({ confirm: true }))
  })

  it('새 회원 제한과 서버 입력 오류를 알맞은 자리에 보여 준다', async () => {
    let limit = true
    setup({
      create: () => limit
        ? Response.json({ code: 'NEW_MEMBER_POST_LIMIT', message: '내일 다시 쓸 수 있어요.', fieldErrors: [] }, { status: 429 })
        : Response.json({ code: 'INVALID_INPUT', message: '입력값', fieldErrors: [{ field: 'title', message: '공백일 수 없습니다' }] }, { status: 400 }),
    })
    const user = userEvent.setup()
    renderRoutes(routes, '/write?type=STORY')
    await user.type(await screen.findByRole('textbox', { name: '내용' }), '처음 써 봐요')
    await user.click(screen.getByRole('button', { name: '홈에 올리기' }))
    expect(await screen.findByText('새 회원은 하루에 글 3개까지 쓸 수 있어요')).toBeInTheDocument()

    limit = false
    await user.click(screen.getByRole('button', { name: '홈에 올리기' }))
    expect(await screen.findByText('공백일 수 없습니다')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('처음 써 봐요')
  })

  it('유형으로 바로 들어가도 작성자의 임시 저장본만 읽고 같은 회원이 다시 쓸 수 있다', async () => {
    setup()
    const user = userEvent.setup()
    localStorage.setItem('seomeoki.draft.TIP', JSON.stringify({ savedAt: new Date().toISOString(), form: { ...emptyForm('TIP'), body: '이전 공용 초안' } }))
    const { client } = renderRoutes(routes, '/write?type=TIP')
    expect(await screen.findByRole('textbox', { name: '내용' })).toHaveValue('')
    await user.type(await screen.findByRole('textbox', { name: '내용' }), '회의록은 표로')
    expect(await screen.findByText(/임시 저장함/, {}, { timeout: 2000 })).toBeInTheDocument()

    client.setQueryData(meQueryKey, { ...me, id: 2 })
    await waitFor(() => expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue(''))
    cleanup()
    setup({ viewer: { ...me, id: 2 } })
    renderRoutes(routes, '/write')
    await screen.findByText('어떤 글을 쓸까요')
    expect(screen.queryByRole('button', { name: '지우기' })).not.toBeInTheDocument()

    cleanup()
    setup()
    renderRoutes(routes, '/write')
    expect(await screen.findByText('임시 저장한 글이 있어요')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '이어서 쓰기' }))
    expect(screen.getByRole('textbox', { name: '내용' })).toHaveValue('회의록은 표로')
  })

  it('방문자가 주소로 들어오면 로그인 화면으로 보낸다', async () => {
    setup({ viewer: null })
    renderRoutes(routes, '/write?type=STORY')
    expect(await screen.findByText('로그인 화면')).toBeInTheDocument()
    expect(sessionStorage.getItem('seomeoki.loginReturnTo')).toBe('/write?type=STORY')
  })
})

describe('글 수정', () => {
  it('레시피를 고칠 때 상세 화면의 확인 날짜 갱신 방법을 안내한다', async () => {
    setup({ initialPost: { type: 'RECIPE' } })
    renderRoutes(routes, '/posts/30/edit')
    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent('고쳐도 확인 날짜는 그대로예요')
    expect(note).toHaveTextContent('지금도 되는지 확인했어요')
  })

  it('닫히지 않은 코드 블록과 직접 쓴 소제목이 있어도 두 입력을 보존한다', async () => {
    const question = '예시\n\n## 해 본 것\n\n먼저 시도한 일\n\n```md\n코드 예시'
    const sent = setup({ initialPost: {
      type: 'QUESTION', body: question + '\n\n## 해 본 것\n\n다시 시도', questionAttemptsOffset: question.length, topicId: 1,
      tools: [{ ...tools[0], modelName: null }],
    } })
    const user = userEvent.setup()
    renderRoutes(routes, '/posts/30/edit')
    expect(await screen.findByRole('textbox', { name: '무엇이 막혔나요' })).toHaveValue(question)
    const attempts = screen.getByRole('textbox', { name: '해 본 것' })
    expect(attempts).toHaveValue('다시 시도')
    await user.clear(attempts)
    await user.type(attempts, '날짜 형식 변경')
    await user.click(screen.getByRole('tab', { name: '미리보기' }))
    expect(screen.getAllByRole('heading', { name: '해 본 것' })).toHaveLength(2)
    expect(screen.getByText('날짜 형식 변경')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(sent[0].body).toBe(question + '\n\n## 해 본 것\n\n날짜 형식 변경'))
    expect(sent[0].questionAttemptsOffset).toBe(question.length)
  })

  it('첫 파일을 올리는 동안 외부 경로 이동을 막고 계속 고친 뒤 저장할 수 있다', async () => {
    let finish!: (response: Response) => void
    const upload = new Promise<Response>((resolve) => { finish = resolve })
    const sent = setup({ upload })
    const user = userEvent.setup()
    const { router } = renderRoutes(routes, '/posts/30/edit')
    const picker = await screen.findByLabelText('이미지 (선택) 파일')
    expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(true)
    await user.upload(picker, new File(['사진'], 'first.png', { type: 'image/png' }))
    expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(false)
    await act(async () => { await router.navigate('/posts/30') })
    expect(screen.getByText(/지금 나가면 올리는 중인 이미지는 복원할 수 없어요/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: '계속 고치기' }))
    await act(async () => { finish(new Response()) })
    await screen.findByText('이미지 1')
    await user.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByText('글 상세 화면')
    expect(sent[0].imageUrls).toEqual(['/images/first.png'])
  })

  it('기존 값을 채우고 유형은 바꿀 수 없으며 저장하면 PATCH로 보낸다', async () => {
    const sent = setup()
    const user = userEvent.setup()
    renderRoutes(routes, '/posts/30/edit')
    expect(await screen.findByRole('heading', { name: '자유 글 고치기' })).toBeInTheDocument()
    expect(screen.queryByText('고쳐도 확인 날짜는 그대로예요')).not.toBeInTheDocument()
    const body = screen.getByRole('textbox', { name: '내용' })
    expect(body).toHaveValue('본문')
    await user.type(body, ' 더함')
    await user.click(screen.getByRole('button', { name: '저장' }))
    expect(await screen.findByText('글 상세 화면')).toBeInTheDocument()
    expect(sent[0]).toMatchObject({ body: '본문 더함', tags: ['영어'] })
    expect(sent[0]).not.toHaveProperty('title')
    expect(sent[0]).not.toHaveProperty('topicId')
    expect(sent[0].type).toBeUndefined()
  })

  it('작성자가 아니면 고칠 수 없다고 알린다', async () => {
    setup()
    renderRoutes(routes, '/posts/40/edit')
    expect(await screen.findByRole('heading', { name: '글을 쓴 사람만 고칠 수 있어요' })).toBeInTheDocument()
  })

  it('저장 응답이 끊긴 뒤 제목을 원래대로 되돌리면 이전에 전송한 제목만 다시 보낸다', async () => {
    let storedTitle: unknown = '제목'
    const sent = setup({ update: (body) => {
      if ('title' in body) storedTitle = body.title
      if (storedTitle === null) throw new TypeError('응답 연결 끊김')
      return Response.json(detail({ title: storedTitle }))
    } })
    const user = userEvent.setup()
    renderRoutes(routes, '/posts/30/edit')
    const title = await screen.findByRole('textbox', { name: '제목 (선택)' })
    await user.clear(title)
    await user.click(screen.getByRole('button', { name: '저장' }))
    expect(await screen.findByText('저장하지 못했어요')).toBeInTheDocument()
    expect(storedTitle).toBeNull()
    await user.type(title, '제목')
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('글 상세 화면')).toBeInTheDocument()
    expect(storedTitle).toBe('제목')
    expect(sent[1]).not.toHaveProperty('topicId')
  })
})
