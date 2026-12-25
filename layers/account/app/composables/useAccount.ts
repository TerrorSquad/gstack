// The signed-in person's own profile and sign-in details. Each call throws when it fails.
export function useAccount() {
  const supabase = useSupabaseClient()
  const auth = useAuthStore()

  async function saveName(fullName: string) {
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: fullName })
      .eq('id', auth.profile!.id)
    if (error) throw error
    await auth.ensureProfile({ fresh: true })
  }

  async function uploadAvatar(file: File) {
    const ext = file.name.split('.').pop() || 'png'
    const path = `${auth.profile!.id}/avatar.${ext}`
    const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true })
    if (error) throw error
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    // Cache-bust so the new image shows immediately.
    const url = `${data.publicUrl}?t=${Date.now()}`
    await supabase.from('profiles').update({ avatar_url: url }).eq('id', auth.profile!.id)
    await auth.ensureProfile({ fresh: true })
  }

  /** Takes effect once the person confirms it from their mail. */
  async function changeEmail(email: string) {
    const { error } = await supabase.auth.updateUser({ email })
    if (error) throw error
  }

  return { saveName, uploadAvatar, changeEmail }
}
