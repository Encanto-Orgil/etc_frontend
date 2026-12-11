import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Урилга · Encanto Grand Ballroom",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
