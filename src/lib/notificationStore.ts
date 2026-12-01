import { useSyncExternalStore } from 'react'
import { getDataMode } from './dataMode'
import { ApiError } from '../api/client'
import { whenLive } from '../api/useResource'
import { fetchNotificationPage, fetchUnreadCount, mockNotiItems, postNotificationsRead, type NotiItem } from '../api/communication'
import { appendUnique } from '../api/useLoadMore'

// @gaeul2854
/** 알림 저장소 상태(목록 · 안 읽은 수 · 불러오는 중 · 오류 · 페이지 상태). */
export type NotificationState = {
  items: NotiItem[]
  unreadCount: number
  loading: boolean
  error: string | null
  actionError: string | null
  page: number
  hasNext: boolean
  loadingMore: boolean
  moreError: string | null
}

const POLL_MS = 60_000
/** 지금 실서버 모드인지 알려 준다. */
const isLive = () => getDataMode() === 'live'
/** 안 읽은 알림 수를 센다. */
const countUnread = (items: NotiItem[]) => items.filter((n) => !n.read).length

const NO_MORE = { page: 0, hasNext: false, loadingMore: false, moreError: null }

/** 모드에 맞는 처음 상태를 만든다(목업은 목업 알림). */
const initial = (live: boolean): NotificationState =>
  live
    ? { items: [], unreadCount: 0, loading: true, error: null, actionError: null, ...NO_MORE }
    : { items: mockNotiItems, unreadCount: countUnread(mockNotiItems), loading: false, error: null, actionError: null, ...NO_MORE }
let stateLive = isLive()
let state: NotificationState = initial(stateLive)
const listeners = new Set<() => void>()
/** 상태를 바꾸고 구독자에게 알린다. */
const set = (patch: Partial<NotificationState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
/** 오류를 알림 화면 문구로 바꾼다. */
const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : '알림을 불러오지 못했어요.')

let loadSeq = 0
/** 알림 첫 페이지와 안 읽은 수를 불러온다(실서버만). */
async function load() {
  if (!isLive()) return
  const seq = ++loadSeq
  set({ loading: state.items.length === 0, error: null })
  try {
    const [first, unreadCount] = await Promise.all([fetchNotificationPage(0), fetchUnreadCount()])
    if (seq !== loadSeq) return
    const fresh = new Set(first.items.map((n) => n.id))
    const keepOlder = state.page > 0
    set({
      items: keepOlder ? [...first.items, ...state.items.filter((n) => !fresh.has(n.id))] : first.items,
      page: keepOlder ? state.page : first.page,
      hasNext: keepOlder ? state.hasNext : first.hasNext,
      unreadCount,
      loading: false,
      error: null,
    })
  } catch (e) {
    if (seq === loadSeq) set({ loading: false, error: errMsg(e) })
  }
}

/** 알림 다음 페이지를 이어 붙인다(알림 화면 목록 끝). */
async function loadMore() {
  if (!isLive() || !state.hasNext || state.loadingMore) return
  const from = state.page
  set({ loadingMore: true, moreError: null })
  try {
    const next = await fetchNotificationPage(from + 1)
    if (state.page !== from) return set({ loadingMore: false })
    set({ items: appendUnique(state.items, next.items, (n) => n.id), page: next.page, hasNext: next.hasNext, loadingMore: false })
  } catch (e) {
    set({ loadingMore: false, moreError: errMsg(e) })
  }
}

/** 안 읽은 수를 확인하고, 바뀌었으면 목록도 다시 부른다. 실패하면 다음 주기에 다시 부른다. */
async function poll() {
  try {
    const count = await fetchUnreadCount()
    if (count !== state.unreadCount) await load()
  } catch {
  }
}

let users = 0
let timer: number | undefined

export const notificationStore = {
  /** 상태가 바뀔 때 부를 구독자를 등록하고 해지 함수를 돌려준다. */
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
  get: () => state,
  reload: () => void load(),
  loadMore: () => void loadMore(),
  /** 실서버 모드에서 불러오기와 1분 주기 확인을 시작하고 멈추는 함수를 돌려준다. 여러 곳에서 불러도 주기는 하나만 돈다. */
  start() {
    if (stateLive !== isLive()) {
      stateLive = isLive()
      set(initial(stateLive))
    }
    if (!stateLive) return () => undefined
    users += 1
    if (users === 1) {
      void load()
      timer = window.setInterval(() => void poll(), POLL_MS)
    }
    return () => {
      users -= 1
      if (users === 0) window.clearInterval(timer)
    }
  },
  /** 알림 하나를 바로 읽음으로 바꾸고 서버에 알린다. 실패하면 안내하고 다시 불러온다. */
  markRead(id: number) {
    const target = state.items.find((n) => n.id === id)
    if (!target || target.read) return
    set({ items: state.items.map((n) => (n.id === id ? { ...n, read: true } : n)), unreadCount: Math.max(0, state.unreadCount - 1), actionError: null })
    whenLive(() => postNotificationsRead([id]))
      .then((r) => r && set({ unreadCount: r.unreadCount }))
      .catch((e) => {
        set({ actionError: `읽음 처리하지 못했어요. ${errMsg(e)}` })
        void load()
      })
  },
  /** 모든 알림을 바로 읽음으로 바꾸고 서버에 알린다. 실패하면 이전 상태로 되돌린다. */
  markAllRead() {
    const before = state
    set({ items: state.items.map((n) => ({ ...n, read: true })), unreadCount: 0, actionError: null })
    whenLive(() => postNotificationsRead())
      .then((r) => r && set({ unreadCount: r.unreadCount }))
      .catch((e) => set({ items: before.items, unreadCount: before.unreadCount, actionError: `모두 읽음 처리하지 못했어요. ${errMsg(e)}` }))
  },
}

/** 알림 저장소 상태를 구독해 돌려준다. 종 메뉴 · 알림 화면이 쓴다. */
export function useNotifications() {
  return useSyncExternalStore(notificationStore.subscribe, notificationStore.get)
}
