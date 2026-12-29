import { createClient } from "@supabase/supabase-js";
import { readAuthLink } from "./auth-link";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// Read before creating the client, which clears the hash once it has signed in.
export const authLink =
  typeof window === "undefined" ? null : readAuthLink(window.location.hash);
export const supabase = url && key ? createClient(url, key) : null;
