"use server";

import { redirect } from "next/navigation";

import { clearAdminSession } from "./session";

export async function logoutAction(): Promise<never> {
  await clearAdminSession();
  redirect("/login");
}
