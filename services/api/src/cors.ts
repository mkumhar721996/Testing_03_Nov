// The web app is served from another origin and sends the guest id and the stand-in identity headers.
export const ALLOWED_HEADERS = ['content-type', 'x-guest-id', 'x-user-id', 'x-user-role', 'x-operator-id'];
