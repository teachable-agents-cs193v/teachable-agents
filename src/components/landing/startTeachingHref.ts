/**
 * Where "Start teaching" on the public landing page goes. Teaching needs an
 * account, so a visitor is sent to sign up (with a link to log in). Afterwards
 * they land on Home, like every other login, where the lessons are one tap away
 * (team decision, Week 10 user testing: Home first, then pick a lesson). Logged-in
 * students never see the landing page (it redirects them to Home), and every
 * teaching route still checks the session on the server (requireUser).
 */
export const START_TEACHING_HREF = "/signup";
