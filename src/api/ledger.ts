import { api } from './client'
import { todayKst } from './projects'
import { useResource } from './useResource'
import { ME_ID, members as mockMembers } from '../mocks/members'

// @jemin6372 @gaeul2854
/** 거래 종류: 수입 · 지출. */
export type EntryKind = 'INCOME' | 'EXPENSE'
/** 지출을 낸 곳: ACCOUNT 장부 계좌, MEMBER 구성원이 먼저 냄(돌려받을 돈). */
export type PaidFrom = 'ACCOUNT' | 'MEMBER'
/** 먼저 낸 돈 돌려줌 상태: NONE 해당 없음 · PENDING 돌려받을 돈 · DONE 돌려줌. */
export type Reimbursement = 'NONE' | 'PENDING' | 'DONE'
/** 거래 이전 모습이 남은 까닭: 고침 · 지움 · 돌려줌. */
export type VersionAction = 'UPDATED' | 'DELETED' | 'REIMBURSED'

/** 장부 응답의 구성원(없어진 구성원이면 name 이 null). */
export type LedgerMember = { memberId: number; name: string | null }

/** 거래 영수증 파일. 내려받기는 파일 API(fileUrl)로 한다. */
export type LedgerReceipt = { publicId: string; name: string; size: number; contentType: string; extension: string | null }

/** 장부 한 권과 요약. canManage 는 장부 고치기 · 이관 · 돌려줌 표시 권한(계좌 주인 · member-manage)이다. */
export type LedgerBook = {
  bookId: number
  name: string
  holder: LedgerMember | null
  bankName: string | null
  accountNumber: string | null
  note: string | null
  archived: boolean
  version: number
  balance: number
  pendingReimbursement: number
  monthIncome: number
  monthExpense: number
  entryCount: number
  canManage: boolean
}

/** 계좌 주인 이관 기록 한 건. */
export type LedgerHandover = {
  handoverId: number
  from: LedgerMember | null
  to: LedgerMember | null
  amount: number | null
  bankName: string | null
  accountNumber: string | null
  note: string | null
  handedOn: string
  recordedBy: LedgerMember | null
  recordedAt: string
}

/** 거래 한 건. canEdit 는 고치기 · 지우기 권한(적은 사람 · 계좌 주인 · member-manage)이다. */
export type LedgerEntry = {
  entryId: number
  bookId: number
  entryDate: string
  kind: EntryKind
  amount: number
  category: string
  title: string
  memo: string | null
  member: LedgerMember | null
  paidFrom: PaidFrom
  paidBy: LedgerMember | null
  reimbursement: Reimbursement
  reimbursedOn: string | null
  reimbursedBy: LedgerMember | null
  createdBy: LedgerMember | null
  createdAt: string
  updatedBy: LedgerMember | null
  updatedAt: string | null
  deleted: boolean
  deletedBy: LedgerMember | null
  deleteReason: string | null
  version: number
  balanceAfter: number
  receipts: LedgerReceipt[]
  canEdit: boolean
}

/** 거래의 이전 모습. snapshot 은 바뀌기 전 값이다. */
export type LedgerVersion = {
  version: number
  action: VersionAction
  snapshot: Record<string, unknown>
  changedBy: LedgerMember | null
  changedAt: string
}

/** 장부 목록 화면 데이터(LG-1). */
export type LedgerOverview = { books: LedgerBook[] }

/** 장부 하나의 거래 · 합계 · 분류 · 이관 기록(LG-5). */
export type LedgerEntryList = {
  book: LedgerBook
  entries: LedgerEntry[]
  totalIncome: number
  totalExpense: number
  categories: string[]
  handovers: LedgerHandover[]
}

/** 거래 하나와 이전 모습들(LG-7). */
export type LedgerEntryDetail = { entry: LedgerEntry; versions: LedgerVersion[] }

/** 거래 목록 거르기 조건(LG-5). 모두 비면 지운 것 빼고 전부 최근 순이다. */
export type EntryFilter = {
  from?: string
  to?: string
  kind?: EntryKind
  category?: string
  memberId?: number
  pendingOnly?: boolean
  query?: string
  includeDeleted?: boolean
}

/** 장부 만들기 · 고치기 본문(LG-2 · LG-3). 고칠 때는 보낸 칸만 바뀐다. */
export type BookInput = {
  name?: string
  holderId?: number
  bankName?: string
  accountNumber?: string
  note?: string
  archived?: boolean
  version?: number
}

/** 거래 적기 · 고치기 본문(LG-6 · LG-8). 고칠 때도 모든 칸을 보낸다. */
export type EntryInput = {
  entryDate: string
  kind: EntryKind
  amount: number
  category: string
  title: string
  memo?: string
  memberId?: number | null
  paidFrom?: PaidFrom
  paidBy?: number | null
  attachmentFileIds?: string[]
  version?: number
}

/** 계좌 주인 넘기기 본문(LG-4). */
export type HandoverInput = {
  toHolderId: number
  amount?: number
  bankName?: string
  accountNumber?: string
  note?: string
  handedOn?: string
}

export const KIND_LABEL: Record<EntryKind, string> = { INCOME: '수입', EXPENSE: '지출' }
export const VERSION_LABEL: Record<VersionAction, string> = { UPDATED: '고치기 전', DELETED: '지우기 전', REIMBURSED: '돌려줌 표시 전' }

/** 금액을 '12,345원' 처럼 바꾼다. */
export const won = (n: number | null | undefined) => `${(n ?? 0).toLocaleString('ko-KR')}원`

const DEFAULT_CATEGORIES = ['회비', '식비', '장비', '소모품', '행사', '기타']

/** 목업 구성원 ID 를 장부 구성원 참조로 바꾼다. */
const ref = (memberId: number): LedgerMember => ({ memberId, name: mockMembers.find((m) => m.memberId === memberId)?.name ?? null })

/** 목업 저장소의 거래(잔액 · 권한은 계산해서 붙인다). */
type MockEntry = Omit<LedgerEntry, 'balanceAfter' | 'canEdit'>
/** 목업 저장소의 장부(잔액 · 요약 · 권한은 계산해서 붙인다). */
type MockBook = Omit<LedgerBook, 'balance' | 'pendingReimbursement' | 'monthIncome' | 'monthExpense' | 'entryCount' | 'canManage'>

/** 날짜를 목업용 ISO 시각으로 바꾼다. */
const iso = (date: string) => `${date}T03:00:00Z`
const month = todayKst().slice(0, 7)
/** 이번 달 그날의 'YYYY-MM-DD' 를 만든다. */
const day = (d: number) => `${month}-${String(d).padStart(2, '0')}`
const lastMonth = (() => {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
})()

/** 목업 거래 한 건을 만든다. */
const mockEntry = (
  entryId: number,
  entryDate: string,
  kind: EntryKind,
  amount: number,
  category: string,
  title: string,
  by: number,
  extra: Partial<MockEntry> = {},
): MockEntry => ({
  entryId,
  bookId: 1,
  entryDate,
  kind,
  amount,
  category,
  title,
  memo: null,
  member: null,
  paidFrom: 'ACCOUNT',
  paidBy: null,
  reimbursement: 'NONE',
  reimbursedOn: null,
  reimbursedBy: null,
  createdBy: ref(by),
  createdAt: iso(entryDate),
  updatedBy: null,
  updatedAt: null,
  deleted: false,
  deletedBy: null,
  deleteReason: null,
  version: 0,
  receipts: [],
  ...extra,
})

const store = {
  seq: 100,
  books: [
    {
      bookId: 1,
      name: '연구실 운영비',
      holder: ref(ME_ID),
      bankName: '토스뱅크',
      accountNumber: '1000-1234-5678',
      note: '회비는 매달 10일까지 1만 원',
      archived: false,
      version: 0,
    },
    { bookId: 2, name: '2025 학회비', holder: ref(1), bankName: '국민은행', accountNumber: '123401-04-567890', note: null, archived: true, version: 1 },
  ] as MockBook[],
  entries: [
    mockEntry(1, `${lastMonth}-28`, 'INCOME', 50000, '회비', '이월 금액', 3, { memo: '지난 계좌 주인에게서 받음' }),
    mockEntry(2, day(3), 'INCOME', 10000, '회비', '11월 회비', 2, { member: ref(2) }),
    mockEntry(3, day(4), 'INCOME', 10000, '회비', '11월 회비', 4, { member: ref(4) }),
    mockEntry(4, day(8), 'EXPENSE', 23500, '소모품', '프린터 토너', 3, {
      receipts: [{ publicId: 'mock-r1', name: '토너-영수증.jpg', size: 182000, contentType: 'image/jpeg', extension: 'jpg' }],
    }),
    mockEntry(5, day(12), 'EXPENSE', 8000, '식비', '세미나 간식', 2, {
      paidFrom: 'MEMBER',
      paidBy: ref(2),
      reimbursement: 'PENDING',
      receipts: [{ publicId: 'mock-r2', name: '편의점.png', size: 64000, contentType: 'image/png', extension: 'png' }],
    }),
    mockEntry(6, day(14), 'EXPENSE', 12000, '식비', '회의 커피', 5, {
      paidFrom: 'MEMBER',
      paidBy: ref(5),
      reimbursement: 'DONE',
      reimbursedOn: day(15),
      reimbursedBy: ref(3),
    }),
    mockEntry(7, day(15), 'EXPENSE', 3000, '기타', '잘못 적음', 4, { deleted: true, deletedBy: ref(4), deleteReason: '같은 거래를 두 번 적음' }),
  ] as MockEntry[],
  handovers: [
    {
      handoverId: 1,
      from: ref(1),
      to: ref(ME_ID),
      amount: 50000,
      bankName: '토스뱅크',
      accountNumber: '1000-1234-5678',
      note: '학기 바뀌어서 넘김',
      handedOn: `${lastMonth}-28`,
      recordedBy: ref(1),
      recordedAt: iso(`${lastMonth}-28`),
    },
  ] as (LedgerHandover & { bookId?: number })[],
  versions: new Map<number, LedgerVersion[]>([
    [
      7,
      [
        {
          version: 1,
          action: 'DELETED',
          snapshot: { entryDate: day(15), kind: 'EXPENSE', amount: 3000, category: '기타', title: '잘못 적음', memo: null, paidFrom: 'ACCOUNT', reimbursement: 'NONE' },
          changedBy: ref(4),
          changedAt: iso(day(15)),
        },
      ],
    ],
  ]),
}
store.handovers[0].bookId = 1

/** 목업의 나가 그 장부의 계좌 주인인지 본다(첫 장부만 관리할 수 있다). */
const mockCanManage = (b: MockBook) => b.holder?.memberId === ME_ID
/** 목업에서 그 거래를 고칠 수 있는지 본다(닫은 장부 · 지운 거래는 못 고친다). */
const mockCanEdit = (e: MockEntry, b: MockBook) => !b.archived && !e.deleted && (e.createdBy?.memberId === ME_ID || mockCanManage(b))

/** 거래가 잔액에 더하는 금액을 구한다(수입 +, 계좌에서 낸 지출 −, 돌려준 먼저 낸 지출 −). */
const effect = (e: MockEntry) => {
  if (e.deleted) return 0
  if (e.kind === 'INCOME') return e.amount
  if (e.paidFrom === 'ACCOUNT' || e.reimbursement === 'DONE') return -e.amount
  return 0
}

/** 장부 거래를 날짜 순으로 쌓아 거래마다 뒤 잔액과 최종 잔액을 구한다. */
const withBalance = (book: MockBook) => {
  const sorted = store.entries.filter((e) => e.bookId === book.bookId).sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.entryId - b.entryId)
  let running = 0
  const balances = new Map<number, number>()
  for (const e of sorted) {
    running += effect(e)
    balances.set(e.entryId, running)
  }
  return { sorted, balances, balance: running }
}

/** 목업 장부에 잔액 · 돌려받을 돈 · 이번 달 수입 · 지출 요약을 붙인다. */
const mockBook = (b: MockBook): LedgerBook => {
  const { sorted, balance } = withBalance(b)
  const live = sorted.filter((e) => !e.deleted)
  const thisMonth = live.filter((e) => e.entryDate.startsWith(month))
  return {
    ...b,
    balance,
    pendingReimbursement: live.filter((e) => e.reimbursement === 'PENDING').reduce((n, e) => n + e.amount, 0),
    monthIncome: thisMonth.filter((e) => e.kind === 'INCOME').reduce((n, e) => n + e.amount, 0),
    monthExpense: thisMonth.filter((e) => e.kind === 'EXPENSE').reduce((n, e) => n + e.amount, 0),
    entryCount: live.length,
    canManage: mockCanManage(b),
  }
}

/** 목업 장부를 ID 로 찾는다(없으면 첫 장부). */
const findBook = (bookId: number) => store.books.find((b) => b.bookId === bookId) ?? store.books[0]

/** 목업 거래에 뒤 잔액과 고치기 권한을 붙인다. */
const mockFull = (e: MockEntry): LedgerEntry => {
  const book = findBook(e.bookId)
  return { ...e, balanceAfter: withBalance(book).balances.get(e.entryId) ?? 0, canEdit: mockCanEdit(e, book) }
}

/** 목업 장부 목록 화면 데이터를 만든다. */
const mockOverview = (): LedgerOverview => ({ books: store.books.map(mockBook) })

/** 목업 거래 목록을 거르기 조건대로 골라 합계 · 분류 · 이관 기록과 함께 만든다. */
const mockEntries = (bookId: number, f: EntryFilter): LedgerEntryList => {
  const book = findBook(bookId)
  const q = f.query?.trim().toLowerCase()
  const entries = store.entries
    .filter(
      (e) =>
        e.bookId === book.bookId &&
        (f.includeDeleted || !e.deleted) &&
        (!f.from || e.entryDate >= f.from) &&
        (!f.to || e.entryDate <= f.to) &&
        (!f.kind || e.kind === f.kind) &&
        (!f.category || e.category === f.category) &&
        (!f.pendingOnly || e.reimbursement === 'PENDING') &&
        (!q || `${e.title} ${e.memo ?? ''} ${e.category}`.toLowerCase().includes(q)),
    )
    .map(mockFull)
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.entryId - a.entryId)
  const counted = entries.filter((e) => !e.deleted)
  const used = store.entries.filter((e) => e.bookId === book.bookId).map((e) => e.category)
  return {
    book: mockBook(book),
    entries,
    totalIncome: counted.filter((e) => e.kind === 'INCOME').reduce((n, e) => n + e.amount, 0),
    totalExpense: counted.filter((e) => e.kind === 'EXPENSE').reduce((n, e) => n + e.amount, 0),
    categories: [...new Set([...DEFAULT_CATEGORIES, ...used])],
    handovers: store.handovers.filter((h) => h.bookId === book.bookId),
  }
}

/** 목업 거래 하나와 이전 모습을 찾는다. */
const mockDetail = (entryId: number): LedgerEntryDetail => {
  const e = store.entries.find((x) => x.entryId === entryId) ?? store.entries[0]
  return { entry: mockFull(e), versions: store.versions.get(e.entryId) ?? [] }
}

/** 거래의 지금 값을 이전 모습 snapshot 으로 뜬다. */
const snapshotOf = (e: MockEntry): Record<string, unknown> => ({
  entryDate: e.entryDate,
  kind: e.kind,
  amount: e.amount,
  category: e.category,
  title: e.title,
  memo: e.memo,
  memberId: e.member?.memberId ?? null,
  paidFrom: e.paidFrom,
  paidBy: e.paidBy?.memberId ?? null,
  reimbursement: e.reimbursement,
  updatedBy: e.updatedBy?.memberId ?? null,
})

/** 목업 거래가 바뀌기 전 모습을 버전 기록에 쌓는다. */
const pushVersion = (e: MockEntry, action: VersionAction) => {
  const list = store.versions.get(e.entryId) ?? []
  store.versions.set(e.entryId, [
    { version: e.version + 1, action, snapshot: snapshotOf(e), changedBy: ref(ME_ID), changedAt: new Date().toISOString() },
    ...list,
  ])
  e.version += 1
}

/** 영수증 ID 목록을 목업 영수증으로 바꾼다(이미 있던 것은 그대로 둔다). */
const mockReceipts = (ids: string[] | undefined, keep: LedgerReceipt[]): LedgerReceipt[] =>
  (ids ?? []).map(
    (id) => keep.find((r) => r.publicId === id) ?? { publicId: id, name: id.replace(/^mock-/, ''), size: 0, contentType: 'application/octet-stream', extension: null },
  )

export const mockLedger = {
  /** 목업 장부를 만든다(이름이 비면 연구실 운영비, 주인이 비면 나). */
  createBook(body: BookInput): LedgerBook {
    const b: MockBook = {
      bookId: ++store.seq,
      name: body.name?.trim() || '연구실 운영비',
      holder: ref(body.holderId ?? ME_ID),
      bankName: body.bankName || null,
      accountNumber: body.accountNumber || null,
      note: body.note || null,
      archived: false,
      version: 0,
    }
    store.books.push(b)
    return mockBook(b)
  },
  /** 목업 장부의 보낸 칸만 고치고 버전을 올린다. */
  updateBook(bookId: number, body: BookInput): LedgerBook {
    const b = findBook(bookId)
    if (body.name !== undefined) b.name = body.name
    if (body.bankName !== undefined) b.bankName = body.bankName || null
    if (body.accountNumber !== undefined) b.accountNumber = body.accountNumber || null
    if (body.note !== undefined) b.note = body.note || null
    if (body.archived !== undefined) b.archived = body.archived
    b.version += 1
    return mockBook(b)
  },
  /** 목업 장부의 계좌 주인을 넘기고 이관 기록을 맨 앞에 남긴다. */
  handOver(bookId: number, body: HandoverInput): LedgerBook {
    const b = findBook(bookId)
    store.handovers.unshift({
      handoverId: ++store.seq,
      bookId,
      from: b.holder,
      to: ref(body.toHolderId),
      amount: body.amount ?? null,
      bankName: body.bankName || b.bankName,
      accountNumber: body.accountNumber || b.accountNumber,
      note: body.note || null,
      handedOn: body.handedOn || todayKst(),
      recordedBy: ref(ME_ID),
      recordedAt: new Date().toISOString(),
    })
    b.holder = ref(body.toHolderId)
    if (body.bankName) b.bankName = body.bankName
    if (body.accountNumber) b.accountNumber = body.accountNumber
    b.version += 1
    return mockBook(b)
  },
  /** 목업 거래를 적는다. 구성원이 먼저 낸 지출이면 돌려받을 돈으로 둔다. */
  createEntry(bookId: number, body: EntryInput): LedgerEntryDetail {
    const member = body.paidFrom === 'MEMBER' && body.kind === 'EXPENSE'
    const e = mockEntry(++store.seq, body.entryDate, body.kind, body.amount, body.category, body.title, ME_ID, {
      bookId,
      memo: body.memo || null,
      member: body.memberId ? ref(body.memberId) : null,
      paidFrom: member ? 'MEMBER' : 'ACCOUNT',
      paidBy: member ? ref(body.paidBy ?? ME_ID) : null,
      reimbursement: member ? 'PENDING' : 'NONE',
      createdAt: new Date().toISOString(),
      receipts: mockReceipts(body.attachmentFileIds, []),
    })
    store.entries.push(e)
    return mockDetail(e.entryId)
  },
  /** 목업 거래를 고치고 바뀌기 전 모습을 버전 기록에 남긴다. */
  updateEntry(entryId: number, body: EntryInput): LedgerEntryDetail {
    const e = store.entries.find((x) => x.entryId === entryId)
    if (!e) return mockDetail(entryId)
    pushVersion(e, 'UPDATED')
    const member = body.paidFrom === 'MEMBER' && body.kind === 'EXPENSE'
    const samePayer = member && e.paidFrom === 'MEMBER'
    Object.assign(e, {
      entryDate: body.entryDate,
      kind: body.kind,
      amount: body.amount,
      category: body.category,
      title: body.title,
      memo: body.memo || null,
      member: body.memberId ? ref(body.memberId) : null,
      paidFrom: member ? 'MEMBER' : 'ACCOUNT',
      paidBy: member ? ref(body.paidBy ?? e.paidBy?.memberId ?? ME_ID) : null,
      reimbursement: member ? (samePayer ? e.reimbursement : 'PENDING') : 'NONE',
      updatedBy: ref(ME_ID),
      updatedAt: new Date().toISOString(),
      receipts: body.attachmentFileIds ? mockReceipts(body.attachmentFileIds, e.receipts) : e.receipts,
    })
    return mockDetail(entryId)
  },
  /** 목업 거래에 지운 표시와 까닭을 남긴다(이전 모습도 남긴다). */
  deleteEntry(entryId: number, reason: string): LedgerEntryDetail {
    const e = store.entries.find((x) => x.entryId === entryId)
    if (e && !e.deleted) {
      pushVersion(e, 'DELETED')
      Object.assign(e, { deleted: true, deletedBy: ref(ME_ID), deleteReason: reason })
    }
    return mockDetail(entryId)
  },
  /** 돌려받을 돈인 목업 거래를 돌려줌으로 표시한다. */
  reimburse(entryId: number, reimbursedOn?: string): LedgerEntryDetail {
    const e = store.entries.find((x) => x.entryId === entryId)
    if (e && e.reimbursement === 'PENDING') {
      pushVersion(e, 'REIMBURSED')
      Object.assign(e, { reimbursement: 'DONE', reimbursedOn: reimbursedOn || todayKst(), reimbursedBy: ref(ME_ID) })
    }
    return mockDetail(entryId)
  },
}

const BASE = '/ledger'

/** 장부 목록과 요약을 불러온다(LG-1). */
export function useLedgerOverview() {
  return useResource<LedgerOverview>('ledger-books', mockOverview, () => api<LedgerOverview>(`${BASE}/books`))
}

/** 장부 하나의 거래 · 합계 · 분류 · 이관 기록을 거르기 조건대로 불러온다(LG-5). */
export function useLedgerEntries(bookId: number, filter: EntryFilter) {
  return useResource<LedgerEntryList>(
    ['ledger-entries', bookId, filter],
    () => mockEntries(bookId, filter),
    async () => {
      type Dto = Omit<LedgerEntryList, 'entries'> & { entries?: LedgerEntry[]; page?: { content: LedgerEntry[]; hasNext: boolean } }
      const get = (page: number) =>
        api<Dto>(`${BASE}/books/${bookId}/entries`, {
          query: {
            from: filter.from || undefined,
            to: filter.to || undefined,
            kind: filter.kind,
            category: filter.category || undefined,
            memberId: filter.memberId,
            pendingOnly: filter.pendingOnly || undefined,
            query: filter.query?.trim() || undefined,
            includeDeleted: filter.includeDeleted || undefined,
            page,
            size: 100,
          },
        })
      const first = await get(0)
      const entries = [...(first.entries ?? first.page?.content ?? [])]
      for (let page = 1, more = first.page?.hasNext ?? false; more && page < 10; page++) {
        const next = await get(page)
        entries.push(...(next.page?.content ?? []))
        more = next.page?.hasNext ?? false
      }
      return { ...first, entries }
    },
  )
}

/** 거래 하나와 이전 모습을 불러온다(LG-7). */
export function useLedgerEntry(entryId: number) {
  return useResource<LedgerEntryDetail>(['ledger-entry', entryId], () => mockDetail(entryId), () => api<LedgerEntryDetail>(`${BASE}/entries/${entryId}`))
}

/** 장부를 만든다(LG-2, 구성원 누구나). */
export const createBook = (body: BookInput) => api<LedgerBook>(`${BASE}/books`, { method: 'POST', body })

/** 장부를 고치거나 닫는다(LG-3). version 이 다르면 서버가 L007 로 막는다. */
export const updateBook = (bookId: number, body: BookInput) => api<LedgerBook>(`${BASE}/books/${bookId}`, { method: 'PATCH', body })

/** 계좌 주인을 넘긴다(LG-4). */
export const handOverBook = (bookId: number, body: HandoverInput) =>
  api<LedgerBook>(`${BASE}/books/${bookId}/handover`, { method: 'POST', body })

/** 거래를 적는다(LG-6). 닫은 장부면 서버가 L005 로 막는다. */
export const createEntry = (bookId: number, body: EntryInput) =>
  api<LedgerEntryDetail>(`${BASE}/books/${bookId}/entries`, { method: 'POST', body })

/** 거래를 고친다(LG-8, 모든 칸을 보낸다). */
export const updateEntry = (entryId: number, body: EntryInput) => api<LedgerEntryDetail>(`${BASE}/entries/${entryId}`, { method: 'PATCH', body })

/** 거래를 지운다(LG-9). 행은 지운 표시로 남는다. */
export const deleteEntry = (entryId: number, reason: string, version?: number) =>
  api<LedgerEntryDetail>(`${BASE}/entries/${entryId}/delete`, { method: 'POST', body: { reason, version } })

/** 먼저 낸 돈을 돌려줬다고 표시한다(LG-10). */
export const reimburseEntry = (entryId: number, reimbursedOn?: string, version?: number) =>
  api<LedgerEntryDetail>(`${BASE}/entries/${entryId}/reimburse`, { method: 'POST', body: { reimbursedOn: reimbursedOn || undefined, version } })
