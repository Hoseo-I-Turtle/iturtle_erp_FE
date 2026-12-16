// @jbkim4040
// node --experimental-strip-types --test scripts/store-releases.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { appleStateLabel, candidateError, editable, progress, releaseSelection, states, validQaRun, resolved } from '../src/pages/projects/releases/checklist.ts'

const required = { scope: 'REQUIRED', status: 'DONE', evidence: '서명 대조' }
const conditional = { scope: 'CONDITIONAL', status: 'NA', evidence: '결제 기능 없음' }
const internal = { scope: 'INTERNAL', status: 'PENDING' }
const post = { ...internal, postRelease: true }

test('필수·조건 항목의 증빙이 있고 차단이 없을 때만 사전 점검을 통과한다', () => {
  assert.deepEqual(progress([required, conditional, internal, post]), { done: 2, total: 2, blocked: 0, ready: true })
  assert.equal(progress([required, conditional, { ...internal, status: 'BLOCKED' }]).ready, false)
  assert.equal(progress([required, { ...conditional, evidence: '  ' }]).ready, false)
  assert.equal(progress([required, { ...post, status: 'BLOCKED' }]).ready, true)
  assert.equal(progress([internal, conditional]).ready, false)
  assert.equal(progress([]).ready, false)
  assert.equal(resolved({ ...required, status: 'NA' }), false)
  assert.equal(resolved({ ...required, evidence: null }), false)
})

test('승인 이후와 스토어 전송 중인 후보는 수정하지 않는다', () => {
  for (const state of ['DRAFT', 'REJECTED']) assert.equal(editable(state), true)
  for (const state of ['APPROVED', 'STAGED', 'SUBMITTED', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'ACCEPTED', 'RELEASED']) assert.equal(editable(state), false)
})

test('심사 제출과 대기, 실제 심사 중 상태를 구분한다', () => {
  assert.equal(states.SUBMITTED, '심사 제출')
  assert.equal(states.WAITING_FOR_REVIEW, '심사 대기')
  assert.equal(states.IN_REVIEW, '심사 중')
})

test('배포 후보는 전체 커밋 해시, 플랫폼별 빌드 번호 및 버전 형식을 요구한다', () => {
  const candidate = { platform: 'ANDROID', version: '1.2.0', buildNumber: '2100000000', commit: 'abcd'.repeat(10) }
  assert.equal(candidateError(candidate), null)
  for (const patch of [{ commit: 'abcd' }, { buildNumber: '0' }, { buildNumber: '2100000001' }, { version: '1.2.3.4' }]) {
    assert.ok(candidateError({ ...candidate, ...patch }))
  }
  assert.equal(candidateError({ ...candidate, platform: 'IOS', buildNumber: '2100000001' }), null)
})

test('QA 실행 ID 또는 해당 프로젝트의 Lab 실행 상세 링크만 입력할 수 있다', () => {
  for (const value of ['127', 'https://lab.iturtle.win/qa/projects/LAB1/runs/127']) assert.ok(validQaRun('LAB1', value))
  for (const value of ['0', '127a', '참고', 'https://lab.iturtle.win/qa/projects/OTHER/runs/127', 'https://example.org/127']) {
    assert.equal(validQaRun('LAB1', value), false)
  }
})

test('스토어·앱·후보가 일치할 때만 상세와 승인 대상을 선택한다', () => {
  const apps = [
    { platform: 'IOS', appId: 'example.one' },
    { platform: 'ANDROID', appId: 'example.one' },
    { platform: 'ANDROID', appId: 'example.two' },
  ]
  const list = { apps, releases: apps.map((app, index) => ({ ...app, id: index + 1 })) }
  const select = (params) => releaseSelection(list, new URLSearchParams(params))
  assert.equal(select('').release.id, 1)
  assert.equal(select('store=ANDROID&app=example.two').release.id, 3)
  assert.equal(select('store=ANDROID&app=example.one').release.id, 2)
  for (const query of ['store=IOS&app=example.one&release=2', 'store=ANDROID&app=example.one&release=3', 'store=ANDROID&app=example.old']) {
    assert.equal(select(query).missing, true)
    assert.equal(select(query).release, undefined)
  }
})

test('App Store Connect 원본은 별도 표시하고 확인되지 않은 값은 그대로 둔다', () => {
  assert.equal(appleStateLabel('WAITING_FOR_REVIEW'), '심사 대기')
  assert.equal(appleStateLabel('IN_REVIEW'), '심사 중')
  assert.equal(appleStateLabel('PENDING_DEVELOPER_RELEASE'), '개발자 출시 대기')
  assert.equal(appleStateLabel('READY_FOR_DISTRIBUTION'), '배포 준비 완료')
  assert.equal(appleStateLabel('FUTURE_STATE'), 'FUTURE_STATE')
  assert.equal(appleStateLabel(null), '확인된 상태 없음')
  assert.equal(appleStateLabel(), '확인된 상태 없음')
  const ios = { platform: 'IOS', appId: 'example.one', storeState: 'IN_REVIEW', storeVersion: '1.3' }
  const list = { apps: [ios], releases: [] }
  assert.equal(releaseSelection(list, new URLSearchParams()).release, undefined)
  const next = { ...list, releases: [{ id: 45, platform: 'IOS', appId: ios.appId, state: 'DRAFT' }] }
  assert.equal(releaseSelection(next, new URLSearchParams()).release.state, 'DRAFT')
})
