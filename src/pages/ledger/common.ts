import { useMemberDirectory } from '../../api/members'
import type { LedgerMember } from '../../api/ledger'

// @jemin6372
/** 고르기 목록에 쓸 활동 중 구성원, 내 번호, 번호로 이름을 찾는 함수(졸업생 포함)를 돌려준다. */
export function useLedgerMembers() {
  const dir = useMemberDirectory()
  const all = dir.data?.members ?? []
  return {
    active: all.filter((m) => m.status === 'ACTIVE'),
    meId: dir.data?.meId,
    nameOf: (id: unknown) => (typeof id === 'number' ? (all.find((m) => m.memberId === id)?.name ?? `#${id}`) : '—'),
  }
}

/** 구성원 이름을 돌려주고, 이름이 없으면 (없어진 구성원), 사람이 없으면 — 를 돌려준다. */
export const memberName = (m: LedgerMember | null | undefined) => (m ? (m.name ?? '(없어진 구성원)') : '—')

/** '12,345' 처럼 입력한 금액에서 숫자만 남겨 수로 바꾸고, 비면 0 을 돌려준다. */
export const parseAmount = (v: string) => Number(v.replace(/[^0-9]/g, '') || 0)
/** 입력한 금액을 앞 0 을 떼고 천 단위 쉼표를 넣은 글로 바꾼다. */
export const amountText = (v: string) => {
  const digits = v.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '')
  return digits ? Number(digits).toLocaleString('ko-KR') : ''
}

/** 바이트 수를 B · KB · MB 글로 바꾼다. */
export const humanSize = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : n >= 1024 ? `${Math.round(n / 1024)}KB` : `${n}B`
