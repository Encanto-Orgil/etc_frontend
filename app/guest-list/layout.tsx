import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Зочдын жагсаалт · Encanto",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
