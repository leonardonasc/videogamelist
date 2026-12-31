import "server-only";

export const STATE_COOKIE = "steam_state";

/** Endereço público do site: atrás de um proxy, o da requisição pode ser o interno. */
export const siteOrigin = (request: Request) => new URL(process.env.BETTER_AUTH_URL || request.url).origin;

/** Para onde a Steam devolve a pessoa. O código aleatório também vai num cookie, então só vale no navegador que começou. */
export const steamReturnUrl = (request: Request, state: string) => `${siteOrigin(request)}/api/steam/retorno?estado=${state}`;
