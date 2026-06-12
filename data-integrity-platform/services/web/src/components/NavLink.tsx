"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Pill nav link that highlights when active. `exact` matches the exact path
 * (used for index routes like /admin); otherwise a prefix match is used.
 */
export default function NavLink({
  href,
  children,
  exact = false,
}: {
  href: string;
  children: React.ReactNode;
  exact?: boolean;
}) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link href={href} className={`nav-link${active ? " active" : ""}`}>
      {children}
    </Link>
  );
}
