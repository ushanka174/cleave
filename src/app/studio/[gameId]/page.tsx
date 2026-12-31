import { StudioShell } from "@/components/studio/StudioShell";

export default async function StudioPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  return <StudioShell gameId={gameId} />;
}
