import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { AppLayout } from './layouts/AppLayout'
import { ProjectLayout } from './layouts/ProjectLayout'
import { AdminLayout } from './layouts/AdminLayout'
import { AdminMembersPage } from './pages/admin/AdminMembersPage'
import { PresetsPage } from './pages/admin/PresetsPage'
import { SignupsPage } from './pages/admin/SignupsPage'
import { RoleRequestsPage } from './pages/admin/RoleRequestsPage'
import { AuditPage } from './pages/admin/AuditPage'
import { CodesPage } from './pages/admin/CodesPage'
import { GithubPage } from './pages/admin/GithubPage'
import { CloudflarePage } from './pages/admin/CloudflarePage'
import { HomePage } from './pages/home/HomePage'
import { NoticeDetailPage } from './pages/notices/NoticeDetailPage'
import { NoticeListPage } from './pages/notices/NoticeListPage'
import { CalendarPage } from './pages/calendar/CalendarPage'
import { SchedulePollPage } from './pages/calendar/SchedulePollPage'
import { LibraryPage } from './pages/library/LibraryPage'
import { DocumentDetailPage } from './pages/library/detail/DocumentDetailPage'
import { ProjectFilesPage } from './pages/projects/files/ProjectFilesPage'
import { MembersPage } from './pages/members/MembersPage'
import { ProjectListPage } from './pages/projects/ProjectListPage'
import { StoreReleasesPage } from './pages/projects/releases/StoreReleasesPage'
import { ProjectHomePage } from './pages/projects/ProjectHomePage'
import { BoardPage } from './pages/projects/BoardPage'
import { ThreadPage } from './pages/projects/ThreadPage'
import { TaskDetailPage } from './pages/projects/TaskDetailPage'
import { MinutesPage } from './pages/projects/MinutesPage'
import { MinuteListPage } from './pages/projects/MinuteListPage'
import { PoliciesPage } from './pages/projects/PoliciesPage'
import { MinuteWritePage } from './pages/projects/MinuteWritePage'
import { ProjectLinkedServicesPage, ProjectSettingsPage } from './pages/projects/ProjectSettingsPage'
import { WeeklyReportPage } from './pages/reports/WeeklyReportPage'
import { LedgerPage } from './pages/ledger/LedgerPage'
import { SearchPage } from './pages/search/SearchPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { TaskListPage } from './pages/projects/TaskListPage'
import { SchedulePage } from './pages/projects/SchedulePage'
import { ProjectReportsPage } from './pages/projects/ProjectReportsPage'
import { MilestonesPage } from './pages/projects/MilestonesPage'
import { StartPage } from './pages/start/StartPage'
import { ModeGate } from './layouts/ModeGate'
import { LoginPage } from './pages/account/LoginPage'
import { LogoutPage } from './pages/account/LogoutPage'
import { PasswordChangePage } from './pages/account/PasswordChangePage'
import { AccountSetupPage } from './pages/account/AccountSetupPage'
import { SignupPage } from './pages/account/SignupPage'
import { ProfilePage } from './pages/account/ProfilePage'
import { SettingsPage, ThemeSettingsPage } from './pages/settings/SettingsPage'
import { NotificationsPage } from './pages/account/NotificationsPage'
import { IS_PROD } from './lib/dataMode'
import { applyLoginReturn } from './lib/loginReturn'

applyLoginReturn()

// @jemin6372 @gaeul2854 @jbkim4040
const router = createBrowserRouter([
  { path: '/start', element: IS_PROD ? <Navigate to="/" replace /> : <StartPage /> },
  { path: '/login', element: <ModeGate><LoginPage /></ModeGate> },
  { path: '/logout', element: <ModeGate><LogoutPage /></ModeGate> },
  { path: '/account/password', element: <ModeGate><PasswordChangePage /></ModeGate> },
  { path: '/account/setup', element: <ModeGate><AccountSetupPage /></ModeGate> },
  { path: '/password', element: <Navigate to="/account/password" replace /> },
  { path: '/signup', element: <SignupPage /> },
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/notices', element: <NoticeListPage /> },
      { path: '/notices/:id', element: <NoticeDetailPage /> },
      { path: '/calendar', element: <CalendarPage /> },
      { path: '/calendar/polls/:id', element: <SchedulePollPage /> },

      { path: '/projects', element: <ProjectListPage /> },
      {
        path: '/projects/:key',
        element: <ProjectLayout />,
        children: [
          { index: true, element: <ProjectHomePage /> },
          { path: 'board', element: <BoardPage /> },
          { path: 'schedule', element: <SchedulePage /> },
          { path: 'tasks', element: <TaskListPage /> },
          { path: 'tasks/:taskKey', element: <TaskDetailPage /> },
          { path: 'milestones', element: <MilestonesPage /> },
          { path: 'threads', element: <ThreadPage /> },
          { path: 'threads/new', element: <ThreadPage /> },
          { path: 'threads/:threadId', element: <ThreadPage /> },
          { path: 'minutes', element: <MinuteListPage /> },
          { path: 'minutes/new', element: <MinuteWritePage /> },
          { path: 'minutes/:minuteId', element: <MinutesPage /> },
          { path: 'minutes/:minuteId/edit', element: <MinuteWritePage /> },
          { path: 'policies', element: <PoliciesPage /> },
          { path: 'policies/new', element: <PoliciesPage /> },
          { path: 'policies/:policyKey', element: <PoliciesPage /> },
          { path: 'policies/:policyKey/edit', element: <PoliciesPage /> },
          { path: 'files', element: <ProjectFilesPage /> },
          { path: 'reports', element: <ProjectReportsPage /> },
          { path: 'settings', element: <ProjectSettingsPage /> },
          { path: 'store-releases', element: <StoreReleasesPage /> },
          { path: 'linked-services', element: <ProjectLinkedServicesPage /> },
        ],
      },
      { path: '/reports', element: <WeeklyReportPage /> },
      { path: '/ledger', element: <LedgerPage /> },

      { path: '/library', element: <LibraryPage /> },
      { path: '/library/:id', element: <DocumentDetailPage /> },
      { path: '/members', element: <MembersPage /> },
      { path: '/search', element: <SearchPage /> },
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="members" replace /> },
          { path: 'members', element: <AdminMembersPage /> },
          { path: 'presets', element: <PresetsPage /> },
          { path: 'signups', element: <SignupsPage /> },
          { path: 'role-requests', element: <RoleRequestsPage /> },
          { path: 'audit', element: <AuditPage /> },
          { path: 'codes', element: <CodesPage /> },
          { path: 'github', element: <GithubPage /> },
          { path: 'cloudflare', element: <CloudflarePage /> },
        ],
      },
      { path: '/profile', element: <ProfilePage /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/settings/theme', element: <ThemeSettingsPage /> },
      { path: '/me', element: <Navigate to="/profile" replace /> },
      { path: '/notifications', element: <NotificationsPage /> },
      { path: '*', element: <PlaceholderPage title="페이지를 찾을 수 없어요" /> },
    ],
  },
])

// @jemin6372 @gaeul2854
/**
 * 앱 전체 화면 주소와 레이아웃을 묶은 라우터를 그리는 최상위 컴포넌트. main.tsx 가 마운트한다.
 * /login · /account/password · /account/setup · / · /profile 은 백엔드가 브라우저를 보내는 주소라 바꾸면 백엔드도 같이 바꾼다.
 */
export default function App() {
  return <RouterProvider router={router} />
}
