import { Navbar } from "@/components/platform/Navbar";
import { Sidebar } from "@/components/platform/Sidebar";
import { FriendsSidebar } from "@/components/platform/FriendsSidebar";
import { MobileBottomNav } from "@/components/platform/MobileBottomNav";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface-0">
      <Navbar />
      <div className="flex flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 p-4 pb-20 sm:p-5 lg:p-6 lg:pb-6">
          {children}
        </main>
        <FriendsSidebar />
      </div>
      <MobileBottomNav />
    </div>
  );
}
