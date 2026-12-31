import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/ssoAuth";
import { listLinks } from "@/lib/linksStore";
import DashboardClient from "@/components/DashboardClient";

async function DashboardContent() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const links = await listLinks();
  const shortBaseUrl = process.env.NEXT_PUBLIC_SHORT_URL || "https://s.sreupnjatim.com";

  return (
    <DashboardClient
      session={session}
      initialLinks={links}
      shortBaseUrl={shortBaseUrl}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#f4f7f5]" />}>
      <DashboardContent />
    </Suspense>
  );
}
