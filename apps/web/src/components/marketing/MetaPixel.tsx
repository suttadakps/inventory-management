"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

// Meta (Facebook) Pixel for the public marketing pages, so ads can reach people who visited the site and Meta can
// learn who gets in touch. It counts page views and clicks on the contact links (phone, LINE, Messenger, email).
// The id is public by design: it appears in every page that loads the pixel.
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "2986502645019049";

type Fbq = (...args: unknown[]) => void;

function fbq(...args: unknown[]) {
  const f = (window as unknown as { fbq?: Fbq }).fbq;
  if (f) f(...args);
}

// A link counts as a contact when it calls, opens LINE or Messenger, or writes an email.
export function isContactLink(href: string) {
  return /^(tel:|mailto:)/i.test(href) || /(^|\/\/)(line\.me|lin\.ee|m\.me|www\.messenger\.com|messenger\.com)\b/i.test(href);
}

export function MetaPixel() {
  const pathname = usePathname();
  const first = useRef(true);

  // The first page view is sent by the base code; later client-side navigations are sent here.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    fbq("track", "PageView");
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (link && isContactLink(link.getAttribute("href") ?? "")) fbq("track", "Contact");
    }
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${PIXEL_ID}');fbq('track','PageView');`}
      </Script>
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img height="1" width="1" style={{ display: "none" }} alt="" src={`https://www.facebook.com/tr?id=${PIXEL_ID}&ev=PageView&noscript=1`} />
      </noscript>
    </>
  );
}
