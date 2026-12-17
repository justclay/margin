"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Desk", also: [] as string[] },
  { href: "/stack", label: "Stack", also: ["/stacks"] },
  { href: "/rubrics", label: "Rubric Shelf", also: [] as string[] },
  { href: "/settings", label: "Settings", also: [] as string[] },
];

export function SideNav({ developer }: { developer: boolean }) {
  const path = usePathname();
  const links = developer
    ? [...items, { href: "/diagnostics", label: "Diagnostics", also: [] as string[] }]
    : items;
  return (
    <nav className="nav" aria-label="Primary">
      {links.map((item) => {
        const active =
          item.href === "/"
            ? path === "/"
            : path === item.href ||
              path.startsWith(`${item.href}/`) ||
              item.also.some(
                (prefix) => path === prefix || path.startsWith(`${prefix}/`),
              );
        return (
          <Link
            key={item.href}
            href={item.href}
            className="nav-link"
            aria-current={active ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
