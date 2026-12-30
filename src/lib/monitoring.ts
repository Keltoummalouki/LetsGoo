// Error monitoring. Without NEXT_PUBLIC_SENTRY_DSN nothing loads and nothing is sent.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

// Addresses can carry sign-in tokens after # and searches after ?.
export const bareUrl = (url: string) => url.replace(/[?#][\s\S]*$/, "");

const options = {
  dsn,
  // Errors only: no performance traces and nothing that identifies a visitor.
  tracesSampleRate: 0,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
  },
};
async function load() {
  const sentry = await import("@sentry/nextjs");
  if (!sentry.getClient())
    sentry.init({
      ...options,
      beforeSend(event) {
        if (event.request?.url) event.request.url = bareUrl(event.request.url);
        delete event.request?.query_string;
        delete event.user;
        return event;
      },
      beforeBreadcrumb(crumb) {
        // Typed text and logged values stay in the browser.
        if (crumb.category === "console" || crumb.category?.startsWith("ui.")) return null;
        for (const key of ["url", "from", "to"])
          if (typeof crumb.data?.[key] === "string")
            crumb.data[key] = bareUrl(crumb.data[key]);
        return crumb;
      },
    });
  return sentry;
}
export async function startMonitoring() {
  if (dsn) await load();
}
export async function reportProblem(error: unknown) {
  if (!dsn) return;
  try {
    (await load()).captureException(error);
  } catch {
    // A failing monitor must not cause a second problem for the visitor.
  }
}
