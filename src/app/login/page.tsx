import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LoginScreen from "@/components/login/LoginScreen";
import { getCurrentUser } from "@/lib/server/auth";
import { safeReturnPath } from "@/lib/returnPath";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).header.pageTitles.login };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, problem } = await searchParams;
  const returnPath = safeReturnPath(typeof next === "string" ? next : null);
  const user = await getCurrentUser();
  const signedOut = user?.churchTools === "signedOut";
  if (user && !signedOut) redirect(returnPath);

  return (
    <LoginScreen
      returnPath={returnPath}
      user={user}
      problem={problem === "code" || problem === "attempts" ? problem : null}
    />
  );
}
