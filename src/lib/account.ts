export type Account = {
  id: string;
  email: string;
  name: string;
  admin: boolean;
  // Manages at least one place, or did.
  business: boolean;
  created_at: string;
  terms_version: string | null;
  // How they can sign in: "credential" is a password.
  providers: string[];
};
// Accounts opened with Google have no password to ask for.
export const hasPassword = ({ providers }: Pick<Account, "providers">) =>
  providers.includes("credential");
