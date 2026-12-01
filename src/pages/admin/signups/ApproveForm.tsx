import { Calendar, Check, Info, X } from 'lucide-react'
import { Button, Select } from '../../../components/ui'
import type { SignupsData } from '../../../api/admin'
import { StateBadge } from '../StateBadge'
import a from '../admin.module.css'
import s from '../SignupsPage.module.css'

// @jemin6372
/** 승인 설정 폼이 받는 값이다. 프리셋 목록 · 입력값과 승인 · 거절 콜백을 담는다. */
type Props = {
  presets: SignupsData['presets']
  loginId: string
  onLoginId: (v: string) => void
  checking: boolean
  taken: boolean
  valid: boolean
  joinDate: string
  onJoinDate: (v: string) => void
  preset: string
  onPreset: (v: string) => void
  rejectReason: string
  onRejectReason: (v: string) => void
  err: string
  busy: boolean
  onReject: () => void
  onApprove: () => void
}

/**
 * 가입 승인 설정(로그인 ID 중복 확인 · 입실일 · 권한 프리셋 · 거절 사유)을 입력받아 승인하거나 거절한다.
 * 가입 신청 화면(SignupsPage)이 쓴다.
 */
export function ApproveForm({
  presets,
  loginId,
  onLoginId,
  checking,
  taken,
  valid,
  joinDate,
  onJoinDate,
  preset,
  onPreset,
  rejectReason,
  onRejectReason,
  err,
  busy,
  onReject,
  onApprove,
}: Props) {
  return (
    <>
      <div className={a.muted}>승인 설정</div>
      <div className={s.approve}>
        <label className={a.field}>
          로그인 ID
          <span className={s.idInput}>
            <input value={loginId} onChange={(e) => onLoginId(e.target.value.toLowerCase())} />
            {loginId &&
              (checking ? (
                <StateBadge tone="info">확인 중</StateBadge>
              ) : taken ? (
                <StateBadge tone="bad">사용 중</StateBadge>
              ) : !valid ? (
                <StateBadge tone="warn">형식 확인</StateBadge>
              ) : (
                <StateBadge tone="ok">
                  <Check size={12} /> 사용 가능
                </StateBadge>
              ))}
          </span>
        </label>
        <label className={a.field}>
          입실일
          <span className={s.idInput}>
            <Calendar size={16} />
            <input type="date" value={joinDate} onChange={(e) => onJoinDate(e.target.value)} />
          </span>
        </label>
        <label className={a.field}>
          권한 프리셋
          <Select value={preset} label="권한 프리셋" options={presets.map((p) => ({ value: p.name, label: p.name }))} onChange={onPreset} />
        </label>
        <label className={a.field}>
          거절 사유 (거절할 때)
          <input className={a.input} maxLength={500} value={rejectReason} onChange={(e) => onRejectReason(e.target.value)} />
        </label>
      </div>
      {err && <p className={a.err}>{err}</p>}
      <div className={s.foot}>
        <span className={s.hint}>
          <Info size={14} /> 승인하면 임시 비밀번호가 한 번만 보여요. 신청자에게 직접 전달해 주세요.
        </span>
        <Button variant="secondary" icon={X} onClick={onReject} disabled={busy}>
          거절
        </Button>
        <Button icon={Check} onClick={onApprove} disabled={busy || checking || taken || !valid}>
          승인하고 계정 만들기
        </Button>
      </div>
    </>
  )
}
