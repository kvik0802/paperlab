import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getLab } from "@/lib/store";
import { LabViewer } from "@/components/LabViewer";

// Cache Components: params/data access must live inside a Suspense
// boundary so the static shell can prerender and the lab streams in.
async function LabContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lab = getLab(id);
  if (!lab) notFound();
  return <LabViewer lab={lab} />;
}

export default function LabPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main>
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-7xl px-4 py-16 text-sm text-zinc-500 sm:px-6">
            Loading lab…
          </div>
        }
      >
        <LabContent params={params} />
      </Suspense>
    </main>
  );
}
