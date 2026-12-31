import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/ssoAuth";
import { listLinks } from "@/lib/linksStore";
import AnalyticsClient from "@/components/AnalyticsClient";

async function AnalyticsContent({ searchParams }) {
  const session = await getSession();
  if (!session) {
    redirect("/login?next=/analitik");
  }

  const [links, params] = await Promise.all([listLinks(), searchParams]);
  const shortBaseUrl = process.env.NEXT_PUBLIC_SHORT_URL || "https://s.sreupnjatim.com";
  const initialSelectedId = typeof params?.link === "string" ? params.link : "";

  return (
    <AnalyticsClient
      session={session}
      initialLinks={links}
      shortBaseUrl={shortBaseUrl}
      initialSelectedId={initialSelectedId}
    />
  );
}

export default function AnalyticsPage({ searchParams }) {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#f6f7f6]" />}>
      <AnalyticsContent searchParams={searchParams} />
    </Suspense>
  );
}
