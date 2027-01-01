import { NextResponse, type NextRequest } from "next/server";
import { canOpen, homeOf, type Role } from "@/lib/roles";
import { currentRole } from "@/server/page-access";

// Sends administrators and businesses from the visitors' pages to their own dashboard.
// The admin dashboard is not here: its page checks access itself.
export async function proxy(request: NextRequest) {
  const stays = (role: Role | null) => !role || canOpen(role, request.nextUrl.pathname);
  let role: Role | null;
  try {
    role = await currentRole(request, { trustToken: true });
    // The token can be minutes old. Without this, someone who just lost the administrator role
    // would be sent back and forth between here and the dashboard.
    if (!stays(role)) role = await currentRole(request);
  } catch {
    // Anyone may read these pages, so a database problem must not close them.
    return NextResponse.next();
  }
  if (!role || stays(role)) return NextResponse.next();
  return NextResponse.redirect(new URL(homeOf[role], request.nextUrl));
}

// Only runs with a session cookie, so visitors never wait for it. HTTPS adds the prefix.
export const config = {
  matcher: [
    { source: "/", has: [{ type: "cookie", key: "better-auth.session_token" }] },
    { source: "/", has: [{ type: "cookie", key: "__Secure-better-auth.session_token" }] },
    {
      source: "/(explore|plan|spin|deals|about|saved|business)",
      has: [{ type: "cookie", key: "better-auth.session_token" }],
    },
    {
      source: "/(explore|plan|spin|deals|about|saved|business)",
      has: [{ type: "cookie", key: "__Secure-better-auth.session_token" }],
    },
  ],
};
