import type { SignupRequest } from '../../../mocks/admin'

// @jemin6372
/**
 * 가입 신청 상태 탭(대기 · 승인 · 거절) 값이다.
 * 가입 신청 화면과 목록(SignupList)이 쓴다.
 */
export type SignupTab = SignupRequest['status']
export const STATUS_LABEL: Record<SignupTab, string> = { PENDING: '대기', APPROVED: '승인', REJECTED: '거절' }
