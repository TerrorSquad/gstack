import type { H3Event } from 'h3'

/** A message with one link. Without a Resend key it is printed, which is all a local run needs. */
export async function sendMail(event: H3Event, to: string, subject: string, link: string) {
  const { resendKey, mailFrom } = useRuntimeConfig(event)
  if (!resendKey) {
    console.info(`[mail] to ${to}: ${subject}\n${link}`)
    return
  }
  await $fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${resendKey}` },
    body: { from: mailFrom, to, subject, text: `${subject}:\n\n${link}\n` },
  })
}
