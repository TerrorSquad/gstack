/** An address without its query and fragment: sign-in, invite and reset links carry their tokens there, so nothing
 *  that leaves the app (analytics, error reports) may hold them. */
export const bareUrl = (url: string) => url.split(/[?#]/, 1)[0]!
