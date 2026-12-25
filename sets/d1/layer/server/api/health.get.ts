import { d1 } from '../utils/d1'

export default defineEventHandler(async (event) => {
  try {
    await d1(event).prepare('select 1 from user limit 1').all()
    return { status: 'ok', db: 'ok' }
  } catch {
    setResponseStatus(event, 503)
    return { status: 'degraded', db: 'unreachable' }
  }
})
