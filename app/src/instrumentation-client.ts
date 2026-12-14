import { initBotId } from "botid/client/core";

/**
 * Vercel BotID: an invisible challenge (no CAPTCHA to solve) attached to the
 * checkout form's request and to the request for a sign-in code, verified
 * server-side in app/api/orders and app/api/profile/login.
 */
initBotId({
  protect: [
    { path: "/api/orders", method: "POST" },
    { path: "/api/profile/login", method: "POST" },
  ],
});
