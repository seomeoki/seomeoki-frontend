import { expect, it } from 'vitest'
import { activityInterval } from './interval'

it('값이 없으면 4시간이고 저장한 값은 그대로 시간이나 분으로 나눈다', () => {
  expect(activityInterval()).toEqual({ amount: 4, unit: '시간' })
  expect(activityInterval(360)).toEqual({ amount: 6, unit: '시간' })
  expect(activityInterval(15)).toEqual({ amount: 15, unit: '분' })
  expect(activityInterval(90)).toEqual({ amount: 90, unit: '분' })
})
