import { Suspense } from "react";
import { GroupOrderPage } from "@/components/group-order";

async function GroupShare({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <GroupOrderPage code={code} />;
}

export default function GroupSharePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main
          style={{
            minHeight: "100dvh",
            padding: "24px 16px 40px",
            background: "#1A1410",
            color: "#F6EFE4",
          }}
        >
          Opening the group table…
        </main>
      }
    >
      <GroupShare params={params} />
    </Suspense>
  );
}
