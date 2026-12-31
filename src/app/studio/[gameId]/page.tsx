import { StudioShell } from "@/components/studio/StudioShell";

export default function StudioPage({ params }: { params: { gameId: string } }) {
  return <StudioShell gameId={params.gameId} />;
}
