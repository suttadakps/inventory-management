import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { matchLocale } from "@/lib/marketing/locales";

/**
 * "/" has no content of its own any more — each language lives at its own URL
 * so search engines can index all three. Send visitors to whichever matches
 * their browser.
 */
export default async function RootRedirect() {
  const acceptLanguage = (await headers()).get("accept-language");
  redirect(`/${matchLocale(acceptLanguage)}`);
}
