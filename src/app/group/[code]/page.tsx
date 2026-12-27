import { GroupOrderPage } from "@/components/group-order";

export default async function GroupSharePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <GroupOrderPage code={code} />;
}
