import { redirect } from "next/navigation";
import { getSessionUser } from "./session";
import type { User } from "./users";

/**
 * Server-side guard for protected pages. Redirects to /login when unauthenticated.
 * Use inside Server Components / layouts.
 */
export async function requireUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** Like requireUser but also enforces the admin role. */
export async function requireAdmin(): Promise<User> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/app");
  return user;
}
