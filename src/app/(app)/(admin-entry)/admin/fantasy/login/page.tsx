import { parseAdminPasswordError } from "@/lib/auth/admin-login-paths";
import { isAdminPasswordEnabled } from "@/lib/auth/admin-password";
import { AdminPasswordForm } from "./password-form";

export default async function AdminPasswordLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ link?: string | string[] }>;
}) {
  return (
    <AdminPasswordForm
      enabled={isAdminPasswordEnabled()}
      linkError={parseAdminPasswordError((await searchParams).link)}
    />
  );
}
