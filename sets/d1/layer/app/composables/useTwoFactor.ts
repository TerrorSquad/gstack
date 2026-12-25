import { renderSVG } from 'uqr'

// Two-factor login with an authenticator app (TOTP), and the one-time codes for a lost phone.
export function useTwoFactor() {
  /** The codes made at enrolment, held until it is confirmed and they can be shown. */
  let codes: string[] = []

  async function verifiedFactorId(): Promise<string | null> {
    const { data } = await authClient.getSession()
    return data?.user.twoFactorEnabled ? 'totp' : null
  }

  async function recoveryCodesLeft(): Promise<number> {
    return (await $fetch<{ left: number }>('/api/two-factor/codes')).left
  }

  /** Ten codes, shown once. */
  async function newRecoveryCodes(password = ''): Promise<string[]> {
    return (await unwrap(authClient.twoFactor.generateBackupCodes({ password }))).backupCodes
  }

  /** Starts an enrolment and returns what the person scans. */
  async function enroll(password = '') {
    const data = await unwrap(authClient.twoFactor.enable({ password }))
    if (!('totpURI' in data) || !data.totpURI) throw new Error('no authenticator address')
    codes = data.backupCodes
    return {
      id: 'totp',
      qr: `data:image/svg+xml,${encodeURIComponent(renderSVG(data.totpURI))}`,
      secret: new URL(data.totpURI).searchParams.get('secret') ?? '',
    }
  }

  /** The first code from the app finishes the enrolment. Returns the recovery codes to write down. */
  async function confirm(_factorId: string, code: string): Promise<string[]> {
    await unwrap(authClient.twoFactor.verifyTotp({ code }))
    return codes
  }

  async function disable(_factorId: string, password = '') {
    await unwrap(authClient.twoFactor.disable({ password }))
  }

  return { verifiedFactorId, recoveryCodesLeft, newRecoveryCodes, enroll, confirm, disable }
}
