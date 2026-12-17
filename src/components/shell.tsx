import Link from "next/link";
import { SideNav } from "@/components/side-nav";
import { ThemeSwitch } from "@/components/theme-switch";
import type { SessionUser } from "@/lib/auth/login";
import type { ThemeName } from "@/lib/auth/constants";

export function Shell({
  user,
  theme,
  children,
}: {
  user: SessionUser;
  theme: ThemeName;
  children: React.ReactNode;
}) {
  return (
    <div className="shell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link className="brand" href="/">
          <svg className="brand-icon" viewBox="0 0 32 32" aria-hidden="true">
            <rect
              x="5"
              y="4"
              width="16"
              height="24"
              rx="2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <path d="M21 4.6v22.8" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          <span>
            <span className="brand-mark">Margin</span>
            <span className="brand-sub">A quiet desk for essays</span>
          </span>
        </Link>
        <SideNav developer={user.role === "developer"} />
        <div className="sidebar-foot">
          <ThemeSwitch current={theme} persist />
          <p className="who">{user.name}</p>
          <form action="/api/auth/sign-out" method="post">
            <button className="btn btn-quiet" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="main" id="content">
        <div className="main-inner">{children}</div>
      </main>
    </div>
  );
}
