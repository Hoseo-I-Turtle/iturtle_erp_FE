import { Calendar, CalendarPlus, ClipboardList, LayoutGrid } from 'lucide-react'
import { openEventEditor } from '../../../api/calendarEvents'
import { Button, Card, Checkbox, SectionHead } from '../../../components/ui'
import { formatLongDay, ymd } from '../../../lib/date'
import { KIND_META, LAYER_META, type CalEvent, type EventLayer } from '../../../mocks/calendar'
import { EventRow } from './EventRow'
import s from '../CalendarPage.module.css'

// @jemin6372 @gaeul2854
/** 보기 카드가 받는 값이다. 일정 층별 켜짐 · 내 참석 일정만 여부 · 저장 오류와 바꾸기 콜백을 담는다. */
type LayerProps = {
  layers: Record<EventLayer, boolean>
  onlyMine: boolean
  saveError: string
  onChange: (layers: Record<EventLayer, boolean>, onlyMine: boolean) => void
}

/**
 * 일정 층을 켜고 끄거나 내가 참석자인 공용 일정만 보게 하는 보기 카드를 그린다.
 * 캘린더 화면(CalendarPage)이 쓴다.
 */
export function LayerFilterCard({ layers, onlyMine, saveError, onChange }: LayerProps) {
  return (
    <Card className={s.side}>
      <SectionHead icon={LayoutGrid} title="보기" />
      {(Object.keys(LAYER_META) as EventLayer[]).map((l) => (
        <Checkbox
          key={l}
          checked={layers[l]}
          color={LAYER_META[l].color}
          onChange={(v) => onChange({ ...layers, [l]: v }, onlyMine)}
        >
          <span className={s.layerText}>
            <strong>{LAYER_META[l].label}</strong>
            <small>{LAYER_META[l].desc}</small>
          </span>
        </Checkbox>
      ))}
      <Checkbox checked={onlyMine} onChange={(v) => onChange(layers, v)}>
        <span className={s.layerText}>
          <strong>내가 참석자인 공용 일정만</strong>
        </span>
      </Checkbox>
      {saveError && (
        <p className={s.empty} role="alert">
          {saveError}
        </p>
      )}
    </Card>
  )
}

/**
 * 일정 종류별 색 설명 카드를 그린다.
 * 캘린더 화면(CalendarPage)이 쓴다.
 */
export function KindLegendCard() {
  return (
    <Card>
      <SectionHead title="일정 종류" />
      <div className={s.legend}>
        {Object.values(KIND_META).map((k) => (
          <span key={k.label} className={s.legendItem}>
            <i style={{ background: k.color }} />
            {k.label}
          </span>
        ))}
      </div>
    </Card>
  )
}

/**
 * 고른 날의 일정 목록과 이 날 일정 추가 버튼을 보여 준다. 회의록 만들기 버튼은 아직 아무 데도 연결되지 않았다.
 * 캘린더 화면(CalendarPage)이 쓴다.
 */
export function SelectedDayCard({ selected, selectedEvents }: { selected: Date; selectedEvents: CalEvent[] }) {
  return (
    <Card className={s.selectedDay}>
      <SectionHead icon={Calendar} title={formatLongDay(selected)} />
      {selectedEvents.length === 0 && <p className={s.empty}>일정이 없어요.</p>}
      {selectedEvents.map((e) => (
        <EventRow key={e.id} e={e} compact />
      ))}
      <Button variant="tint" icon={CalendarPlus} className={s.minutesBtn} onClick={() => openEventEditor({ date: ymd(selected) })}>
        이 날 일정 추가
      </Button>
      <Button variant="tint" icon={ClipboardList} className={s.minutesBtn}>
        이 날 회의록 만들기
      </Button>
    </Card>
  )
}
