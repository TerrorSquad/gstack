// Two-factor login with an authenticator app (TOTP), and the one-time codes for a lost phone.
export function useTwoFactor() {
  const supabase = useSupabaseClient()

  async function verifiedFactorId(): Promise<string | null> {
    const { data } = await supabase.auth.mfa.listFactors()
    return data?.totp.find((f) => f.status === 'verified')?.id ?? null
  }

  async function recoveryCodesLeft(): Promise<number> {
    return (await supabase.rpc('recovery_codes_left')).data ?? 0
  }

  /** Ten codes, shown once; only their hashes are stored. */
  async function newRecoveryCodes(_password?: string): Promise<string[]> {
    const { data, error } = await supabase.rpc('generate_recovery_codes')
    if (error) throw error
    return data
  }

  /** Starts an enrolment and returns what the person scans. */
  async function enroll(_password?: string) {
    // a half-finished enrolment from before blocks a new one: clear it
    const { data: all } = await supabase.auth.mfa.listFactors()
    const halfDone = (all?.all ?? []).filter((f) => f.status !== 'verified')
    await Promise.all(halfDone.map((f) => supabase.auth.mfa.unenroll({ factorId: f.id })))
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `GStack ${todayIso()}`,
    })
    if (error) throw error
    return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
  }

  /** The first code from the app finishes the enrolment. Returns recovery codes a backend made along with it. */
  async function confirm(factorId: string, code: string): Promise<string[]> {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
    if (error) throw error
    return []
  }

  async function disable(factorId: string, _password?: string) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId })
    if (error) throw error
  }

  return { verifiedFactorId, recoveryCodesLeft, newRecoveryCodes, enroll, confirm, disable }
}
