import Link from "next/link";

export default async function PlayPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ joinFriend?: string }>;
}) {
  const { id } = await params;
  const { joinFriend } = await searchParams;
  const src = `/engine/index.html?gameId=${encodeURIComponent(id)}${
    joinFriend ? `&joinFriend=${encodeURIComponent(joinFriend)}` : ""
  }`;

  return (
    <div className="flex h-screen flex-col bg-surface-0">
      <div className="flex h-10 items-center justify-between border-b border-surface-line bg-surface-1 px-3">
        <Link
          href={`/games/${id}`}
          className="text-xs font-medium text-zinc-300 hover:text-white"
        >
          ← Back to world
        </Link>
        <span className="font-mono text-[11px] text-zinc-500">Cleave Engine</span>
      </div>
      <iframe
        src={src}
        title="Cleave Game Runtime"
        className="w-full flex-1 border-0 bg-black"
        allow="autoplay; pointer-lock; fullscreen; microphone"
      />
    </div>
  );
}
