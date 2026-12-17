import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/sign-in-form";
import { ThemeSwitch } from "@/components/theme-switch";
import { parseTheme, THEME_COOKIE } from "@/lib/auth/constants";
import { getCurrentUser } from "@/lib/auth/current-user";
import { safeNextPath } from "@/lib/http/next-path";

export const metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/");
  const params = await searchParams;
  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value) ?? "day";

  return (
    <main className="signin">
      <div className="signin-card">
        <div className="signin-top">
          <div>
            <p className="kicker">Margin</p>
            <h1 className="page-title">Come in</h1>
          </div>
          <ThemeSwitch current={theme} persist={false} />
        </div>
        <p className="page-lead">
          This desk is private. Accounts are made by the person who keeps the server.
        </p>
        <SignInForm
          from={safeNextPath(params.from)}
          siteKey={process.env.TURNSTILE_SITE_KEY?.trim() ?? ""}
        />
        <p className="fine">
          Day is the paper on the desk. Lamplight is the same room after dark.
        </p>
      </div>
    </main>
  );
}
