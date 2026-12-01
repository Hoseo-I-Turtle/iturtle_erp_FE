import type { AdminDetail, AdminRow } from '../../../api/admin'

// @jemin6372
/**
 * 구성원 목록 행에 고른 사람 상세(역할 · 프리셋 · GitHub)를 더한 값이다.
 * 구성원 화면과 상세 · 계정 조치 카드, 졸업 모달이 함께 쓴다.
 */
export type SelectedMember = AdminRow & Partial<AdminDetail>
