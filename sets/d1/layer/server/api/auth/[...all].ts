import { serverAuth } from '../../utils/auth'

export default defineEventHandler((event) => serverAuth(event).handler(toWebRequest(event)))
