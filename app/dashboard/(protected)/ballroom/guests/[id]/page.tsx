"use client";

import { notFound } from "next/navigation";
import { use } from "react";
import GuestEventDetail from "@/components/dashboard/GuestEventDetail";

export default function DashboardBallroomGuestEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const eventId = Number(id);

  if (!Number.isInteger(eventId) || eventId <= 0) {
    notFound();
  }

  return <GuestEventDetail eventId={eventId} />;
}
