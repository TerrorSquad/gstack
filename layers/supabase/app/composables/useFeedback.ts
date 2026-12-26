// Feedback submission, RLS-scoped by the DB (feedback_insert_own). Append-only:
// there's a submit and an admin-facing list, no update/delete. Mirrors useNotes.
import type { Feedback } from '#shared/types'

type Attachment = { screenshot: string; context: string }

export function useFeedback() {
  const supabase = useSupabaseClient()

  async function submit(message: string, page: string, extra: Attachment) {
    const trimmed = message.trim()
    if (!trimmed) throw new Error('Feedback message is empty')

    const auth = useAuthStore()
    const profile = await auth.ensureProfile()
    if (!profile) throw new Error('No profile')

    const { error } = await supabase.from('feedback').insert({
      message: trimmed,
      page,
      ...extra,
      user_id: profile.id,
      tenant_id: profile.tenantId,
    })
    if (error) throw error
  }

  /** Admin/self view of submissions (RLS decides which rows come back). */
  async function list(): Promise<Feedback[]> {
    const rows = await allRows((from, to) =>
      supabase
        .from('feedback')
        .select('id, tenant_id, user_id, message, page, context, has_screenshot, created_at')
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to),
    )
    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      userId: r.user_id,
      message: r.message,
      page: r.page,
      context: r.context,
      hasScreenshot: !!r.has_screenshot,
      createdAt: r.created_at,
    }))
  }

  async function screenshot(id: string): Promise<string> {
    const { data, error } = await supabase
      .from('feedback')
      .select('screenshot')
      .eq('id', id)
      .single()
    if (error) throw error
    return data.screenshot
  }

  return { submit, list, screenshot }
}
