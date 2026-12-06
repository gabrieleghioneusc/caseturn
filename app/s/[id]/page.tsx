import { notFound } from "next/navigation";
import { Interview } from "@/components/interview";
import { getSession, publicView } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const s = await getSession((await params).id);
  return { title: s?.packet?.title ?? "New case" };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await getSession((await params).id);
  if (!s) notFound();
  return <Interview initial={publicView(s)} />;
}
