import { useRouter } from "next/router";
import { useEffect } from "react";

import { InstagramTabPage } from "@/components/instagram/InstagramPage";
import { oldInstagramTabHref } from "@/lib/instagram";

/**
 * Instagram Home. Old links with ?tab= (Comments, DMs, Settings and the
 * older tab names) move to the page that has their own address now.
 * Instagram's login also comes back here with ?code=.
 */
export default function InstagramHomePage() {
  const router = useRouter();
  const oldHref = router.isReady ? oldInstagramTabHref(router.query.tab) : null;
  useEffect(() => {
    if (oldHref) void router.replace(oldHref);
  }, [oldHref, router]);
  return <InstagramTabPage tab="home" />;
}
