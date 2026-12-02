import { Kanban, ListChecks, SquareCheck } from 'lucide-react'
import { Card, Loadable, SectionHead } from '../../components/ui'
import { PageHeader } from '../../layouts/PageHeader'
import {
  useHomeMustCheck,
  useHomeMyTasks,
  useHomeProjects,
  useHomeRecentNotices,
  useHomeReviewTasks,
  useHomeServices,
  useHomeWeekEvents,
} from '../../api/communication'
import { RecentNoticesCard, ServiceLinksCard, WeekEventsCard } from './sections/HomeSideCards'
import { MustCheckSection } from './sections/MustCheckSection'
import { MyProjectsGrid } from './sections/MyProjectsGrid'
import { TaskList } from './sections/TaskList'
import { ThemeObjects } from '../../components/theme/ThemeObjects'
import s from './HomePage.module.css'

// @jemin6372 @jbkim4040 @gaeul2854
/**
 * 홈 화면을 그린다. 꼭 확인할 것 · 내 작업 · 검토 대기 작업 · 내 프로젝트 · 이번 주 일정 · 최근 공지 · 서비스 바로 가기를 칸마다 따로 불러, 한 칸이 실패해도 나머지는 보인다.
 * 라우터(App)가 첫 화면으로 둔다.
 */
export function HomePage() {
  const mustCheck = useHomeMustCheck()
  const myTasks = useHomeMyTasks()
  const reviewTasks = useHomeReviewTasks()
  const myProjects = useHomeProjects()
  const weekEvents = useHomeWeekEvents()
  const recentNotices = useHomeRecentNotices()
  const services = useHomeServices()

  const showReview = !!reviewTasks.data?.length || !!reviewTasks.error

  return (
    <>
      <PageHeader title="홈" subtitle="오늘 확인할 것과 내 일을 한눈에" />

      <div className={s.body}>
        <div className={s.left}>
          <MustCheckSection mustCheck={mustCheck} />

          <Card className={s.tasksCard}>
            <ThemeObjects slot="tasks" />
            <SectionHead icon={ListChecks} title="내 작업" link={{ to: '/projects', label: '모두 보기' }} />
            <Loadable resource={myTasks} label="내 작업">
              {(tasks) => <TaskList tasks={tasks} empty="담당한 작업이 없어요." />}
            </Loadable>
          </Card>

          {showReview && (
            <Card className={s.tasksCard}>
              <SectionHead icon={SquareCheck} title="검토를 기다리는 작업" />
              <Loadable resource={reviewTasks} label="검토를 기다리는 작업">
                {(tasks) => <TaskList tasks={tasks} empty="검토할 작업이 없어요." />}
              </Loadable>
            </Card>
          )}

          <SectionHead icon={Kanban} title="내 프로젝트" link={{ to: '/projects', label: '프로젝트 목록' }} onPage />
          <MyProjectsGrid myProjects={myProjects} />
        </div>

        <div className={s.right}>
          <WeekEventsCard weekEvents={weekEvents} />

          <RecentNoticesCard recentNotices={recentNotices} />

          <ServiceLinksCard services={services} />
        </div>
      </div>
      <ThemeObjects slot="homeBottom" />
    </>
  )
}
