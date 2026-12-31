import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/ssoAuth";
import { listLinks, listLogs } from "@/lib/linksStore";
import AdminLogsClient from "@/components/AdminLogsClient";

async function AdminContent() {
  const session = await getSession();
  if (!session) {
    redirect("/login?next=/admin");
  }
  if (session.accountType !== "ADMIN") {
    redirect("/");
  }

  const [logs, links] = await Promise.all([listLogs(), listLinks()]);
  const shortBaseUrl = process.env.NEXT_PUBLIC_SHORT_URL || "https://s.sreupnjatim.com";
  let shortHost = "s.sreupnjatim.com";
  try {
    shortHost = new URL(shortBaseUrl).host;
  } catch {
    shortHost = "s.sreupnjatim.com";
  }

  return (
    <AdminLogsClient
      session={session}
      initialLogs={logs}
      initialLinks={links}
      shortHost={shortHost}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#f6f7f6]" />}>
      <AdminContent />
    </Suspense>
  );
}
