import { useState, type ReactNode } from 'react'
import { Bell, Check, Plus, Search, TriangleAlert } from 'lucide-react'
import {
  Avatar,
  Button,
  Checkbox,
  ConfirmModal,
  IconButton,
  Input,
  Radio,
  Select,
  Tag,
  Textarea,
  useToast,
} from '../../shared/ui'
import styles from './UiPreviewPage.module.css'

// 개발 서버에서만 열리는 기본 구성 요소 견본
export default function UiPreviewPage() {
  const toast = useToast()
  const [confirm, setConfirm] = useState<'default' | 'destructive' | 'link' | null>(null)
  const [loading, setLoading] = useState(false)

  return (
    <div className={styles.page}>
      <title>구성 요소 견본 | 써머키</title>
      <h1 className="text-title-2">구성 요소 견본</h1>

      <Section title="Button">
        <Button>주요</Button>
        <Button variant="secondary" icon={<Plus aria-hidden />}>보조</Button>
        <Button variant="ghost">고스트</Button>
        <Button disabled>비활성</Button>
        <Button variant="secondary" loading>올리는 중</Button>
        <Button loading={loading} onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 1500) }}>눌러서 로딩</Button>
      </Section>

      <Section title="Icon button">
        <IconButton label="검색" icon={<Search />} />
        <IconButton label="알림" icon={<Bell />} badge={5} />
        <IconButton label="비활성" icon={<Search />} disabled />
      </Section>

      <Section title="Tag">
        <Tag>공부</Tag>
        <Tag kind="neutral">ChatGPT</Tag>
        <Tag kind="success" icon={<Check aria-hidden />}>성공</Tag>
        <Tag kind="warning" icon={<TriangleAlert aria-hidden />}>다시 확인 필요</Tag>
        <Tag kind="error" icon={<TriangleAlert aria-hidden />}>안 됨</Tag>
      </Section>

      <Section title="Avatar">
        <Avatar nickname="민서" size={24} />
        <Avatar nickname="민서" size={32} />
        <Avatar nickname="민서" size={40} />
        <Avatar nickname="민서" size={64} />
      </Section>

      <div className={styles.grid}>
        <Input label="닉네임" defaultValue="퀴즈만드는민서" helper="2자 이상 12자 이하" />
        <Input label="닉네임" defaultValue="퀴즈만드는민서" error="2자 이상 12자 이하로 적어 주세요" />
        <Input label="닉네임" defaultValue="퀴즈만드는민서" helper="2자 이상 12자 이하" disabled />
        <Textarea label="한마디" helper="다른 사람이 따라 할 때 도움이 되는 점을 적어 주세요" maxLength={500} showCounter />
        <Textarea label="한마디" defaultValue="결과가 좋았어요" error="500자까지 쓸 수 있어요" />
        <Select
          label="사용한 도구"
          placeholder="도구를 골라 주세요"
          options={[
            { value: 'chatgpt', label: 'ChatGPT' },
            { value: 'claude', label: 'Claude' },
            { value: 'gemini', label: 'Gemini' },
          ]}
        />
        <Select label="사용한 도구" placeholder="도구를 골라 주세요" options={[]} error="어떤 도구로 해 봤는지 골라 주세요" />
        <Select label="사용한 도구" options={[{ value: 'chatgpt', label: 'ChatGPT' }]} disabled />
      </div>

      <Section title="Checkbox">
        <Checkbox label="위키 기여는 익명으로 남는다는 것을 확인했어요" />
        <Checkbox label="체크됨" defaultChecked />
        <Checkbox label="비활성" disabled defaultChecked />
        <Checkbox label="오류" invalid />
      </Section>

      <fieldset className={styles.fieldset}>
        <legend className="text-label-2">신고 사유</legend>
        <Radio name="reason" label="광고" defaultChecked />
        <Radio name="reason" label="무단 전재" />
        <Radio name="reason" label="비활성" disabled />
        <Radio name="reason-error" label="오류" invalid />
      </fieldset>

      <Section title="Modal과 Toast">
        <Button variant="secondary" onClick={() => setConfirm('default')}>확인 모달</Button>
        <Button variant="secondary" onClick={() => setConfirm('destructive')}>삭제 모달</Button>
        <Button variant="secondary" onClick={() => setConfirm('link')}>링크 모달</Button>
        <Button variant="secondary" onClick={() => toast({ message: '프롬프트를 복사했어요' })}>성공 토스트</Button>
        <Button
          variant="secondary"
          onClick={() => toast({ kind: 'error', message: '저장하지 못했어요', action: { label: '다시 시도', onClick: () => toast({ kind: 'info', message: '다시 시도하는 중이에요' }) } })}
        >
          실패 토스트
        </Button>
      </Section>

      <ConfirmModal
        open={confirm === 'default'}
        title="글쓰기를 그만둘까요"
        body="지금 나가면 마지막 임시 저장 뒤에 쓴 내용은 사라져요."
        cancelLabel="계속 쓰기"
        confirmLabel="나가기"
        onCancel={() => setConfirm(null)}
        onConfirm={() => setConfirm(null)}
      />
      <ConfirmModal
        open={confirm === 'destructive'}
        kind="destructive"
        title="글을 삭제할까요"
        body="삭제한 글은 되돌릴 수 없어요. 연결된 결과물에는 원본이 삭제됐다고 표시돼요."
        confirmLabel="삭제하기"
        onCancel={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); toast({ message: '글을 삭제했어요' }) }}
      />
      <ConfirmModal
        open={confirm === 'link'}
        kind="link"
        title="외부 사이트로 이동할까요"
        body="새 회원이 올린 링크예요. 주소를 확인한 뒤 이동해 주세요."
        address="https://textbook.example.kr/english/2"
        confirmLabel="이동하기"
        onCancel={() => setConfirm(null)}
        onConfirm={() => setConfirm(null)}
      />
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className="text-headline">{title}</h2>
      <div className={styles.row}>{children}</div>
    </section>
  )
}
