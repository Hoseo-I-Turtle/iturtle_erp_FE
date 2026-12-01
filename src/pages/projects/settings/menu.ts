export const SETTINGS_MENU = ['일반', '참여자', '라벨', '연동 서비스', '서비스 권한', '보관 · 삭제'] as const
// @jemin6372
/**
 * 프로젝트 설정 왼쪽 메뉴 항목 하나다.
 * 프로젝트 설정 화면과 설정 메뉴가 쓴다.
 */
export type SettingsMenuItem = (typeof SETTINGS_MENU)[number]

export const MENU_TAB: Record<SettingsMenuItem, string> = {
  일반: 'general',
  참여자: 'members',
  라벨: 'labels',
  '연동 서비스': 'links',
  '서비스 권한': 'service',
  '보관 · 삭제': 'archive',
}
/** 주소의 ?tab= 값에 맞는 설정 메뉴 항목을 찾고, 없으면 '일반'을 돌려준다. */
export const menuOfTab = (tab: string | null): SettingsMenuItem =>
  (Object.entries(MENU_TAB).find(([, t]) => t === tab)?.[0] as SettingsMenuItem | undefined) ?? '일반'
