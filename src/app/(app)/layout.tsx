import { cookies } from "next/headers";
import { Shell } from "@/components/shell";
import { parseTheme, THEME_COOKIE } from "@/lib/auth/constants";
import { requireUser } from "@/lib/auth/current-user";
import { ensureStarterRubric } from "@/lib/db/bootstrap";
import { ensureSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  await ensureStarterRubric();
  await ensureSettings();
  const jar = await cookies();
  const theme = user.theme ?? parseTheme(jar.get(THEME_COOKIE)?.value) ?? "day";
  return (
    <Shell user={user} theme={theme}>
      {children}
    </Shell>
  );
}
