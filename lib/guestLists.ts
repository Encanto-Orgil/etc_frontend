import { API_BASE } from "./api";
import { authFetch } from "./auth";

export type GuestEvent = {
  id: number;
  title: string;
  event_date: string | null;
  start_time: string | null;
  venue: string;
  host_name: string;
  notes: string;
  booking: number | null;
  is_active: boolean;
  list_token: string;
  public_list_url: string;
  guest_total: number;
  arrived_total: number;
  seat_total: number;
  arrived_seat_total: number;
  table_total: number;
  email_total: number;
  email_sent_total: number;
  phone_total: number;
  sms_sent_total: number;
  sms_ready: boolean;
  created_at: string;
  updated_at: string;
};

export type GuestEventPayload = Partial<
  Pick<GuestEvent, "title" | "event_date" | "start_time" | "venue" | "host_name" | "notes" | "is_active" | "booking">
>;

export type CheckInVia = "" | "list" | "qr" | "dashboard";

export type Guest = {
  id: number;
  event: number;
  name: string;
  phone: string;
  email: string;
  table_number: string;
  seat_count: number;
  organization: string;
  category: string;
  note: string;
  invite_token: string;
  invite_url: string;
  checked_in: boolean;
  checked_in_at: string | null;
  checked_in_via: CheckInVia;
  checked_in_via_label: string;
  checked_in_by: string;
  email_sent_at: string | null;
  email_error: string;
  sms_sent_at: string | null;
  sms_error: string;
  created_at: string;
  updated_at: string;
};

export type GuestPayload = Partial<
  Pick<Guest, "name" | "phone" | "email" | "table_number" | "organization" | "category" | "note">
> & { event?: number };

export type GuestImportResult = {
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; reason: string }>;
  columns: string[];
};

export type GuestStats = {
  guest_total: number;
  arrived_total: number;
  seat_total: number;
  arrived_seat_total: number;
  table_total: number;
};

export type PublicGuestEvent = {
  title: string;
  event_date: string | null;
  start_time: string | null;
  venue: string;
  host_name: string;
  is_active: boolean;
};

export type PublicGuestRow = {
  id: number;
  name: string;
  phone: string;
  email?: string;
  table_number: string;
  seat_count: number;
  organization: string;
  category: string;
  note: string;
  checked_in: boolean;
  checked_in_at: string | null;
  checked_in_via: CheckInVia;
  checked_in_by: string;
};

export type PublicGuestList = {
  event: PublicGuestEvent;
  stats: GuestStats;
  guests: PublicGuestRow[];
  server_time: string;
};

export type PublicCheckInResult = {
  already_checked_in: boolean;
  guest: PublicGuestRow;
  event: { id: number; title: string };
  stats: GuestStats;
};

export type PublicInvite = {
  guest: {
    name: string;
    table_number: string;
    seat_count: number;
    category: string;
    checked_in: boolean;
    checked_in_at: string | null;
  };
  event: PublicGuestEvent;
  invite_token: string;
  invite_url: string;
};

export class GuestListError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function readError(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}));
  if (typeof data.detail === "string") return data.detail;
  const first = Object.values(data).flat()[0];
  return typeof first === "string" ? first : fallback;
}

async function request<T>(path: string, init: RequestInit = {}, fallback = "Request failed."): Promise<T> {
  const res = await authFetch(path, init);
  if (!res.ok) throw new GuestListError(await readError(res, fallback), res.status);
  if (res.status === 204) return undefined as T;
  return res.json();
}

function unwrap<T>(data: T[] | { results: T[] }): T[] {
  return Array.isArray(data) ? data : data.results;
}

/* ------------------------------------------------------------ dashboard */

export async function fetchGuestEvents(search?: string) {
  const query = search ? `?search=${encodeURIComponent(search)}` : "";
  return unwrap(
    await request<GuestEvent[] | { results: GuestEvent[] }>(
      `/dashboard/ballroom/guest-events/${query}`,
      {},
      "Event-үүдийг ачаалж чадсангүй.",
    ),
  );
}

export function fetchGuestEvent(id: number) {
  return request<GuestEvent>(`/dashboard/ballroom/guest-events/${id}/`, {}, "Event олдсонгүй.");
}

export function createGuestEvent(payload: GuestEventPayload) {
  return request<GuestEvent>(
    "/dashboard/ballroom/guest-events/",
    { method: "POST", body: JSON.stringify(payload) },
    "Event үүсгэж чадсангүй.",
  );
}

export function updateGuestEvent(id: number, payload: GuestEventPayload) {
  return request<GuestEvent>(
    `/dashboard/ballroom/guest-events/${id}/`,
    { method: "PATCH", body: JSON.stringify(payload) },
    "Event хадгалж чадсангүй.",
  );
}

export function deleteGuestEvent(id: number) {
  return request<void>(`/dashboard/ballroom/guest-events/${id}/`, { method: "DELETE" }, "Устгаж чадсангүй.");
}

export function rotateGuestListLink(id: number) {
  return request<GuestEvent>(`/dashboard/ballroom/guest-events/${id}/rotate-link/`, { method: "POST" });
}

export function resetGuestCheckIns(id: number) {
  return request<GuestEvent>(`/dashboard/ballroom/guest-events/${id}/reset-checkins/`, { method: "POST" });
}

export function uploadGuestFile(id: number, file: File, mode: "append" | "replace") {
  const body = new FormData();
  body.append("file", file);
  body.append("mode", mode);
  return request<GuestImportResult & { stats: GuestStats }>(
    `/dashboard/ballroom/guest-events/${id}/upload/`,
    { method: "POST", body },
    "Файл оруулж чадсангүй.",
  );
}

async function downloadFile(path: string, filename: string) {
  const res = await authFetch(path);
  if (!res.ok) throw new GuestListError(await readError(res, "Татаж чадсангүй."), res.status);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadGuestTemplate() {
  return downloadFile("/dashboard/ballroom/guest-events/template/", "guest-list-template.xlsx");
}

export function exportGuestEvent(event: Pick<GuestEvent, "id" | "title">) {
  return downloadFile(`/dashboard/ballroom/guest-events/${event.id}/export/`, `${event.title || "guests"}.xlsx`);
}

export type InviteChannel = "email" | "sms";

export type SendInvitesResult = {
  email: { sent: number; failed: number; skipped: number };
  sms: { sent: number; failed: number; skipped: number };
  failures: Array<{ guest: string; channel: InviteChannel; reason: string }>;
  event: GuestEvent;
};

export function sendGuestInvites(
  eventId: number,
  payload: { channels: InviteChannel[]; guest_ids?: number[]; resend?: boolean; limit?: number },
) {
  return request<SendInvitesResult>(
    `/dashboard/ballroom/guest-events/${eventId}/send-invites/`,
    { method: "POST", body: JSON.stringify(payload) },
    "Урилга илгээж чадсангүй.",
  );
}

export function clearInviteErrors(eventId: number) {
  return request<GuestEvent>(`/dashboard/ballroom/guest-events/${eventId}/clear-send-errors/`, { method: "POST" });
}

export function downloadGuestQrCodes(event: Pick<GuestEvent, "id" | "title">) {
  return downloadFile(`/dashboard/ballroom/guest-events/${event.id}/qr-codes/`, `${event.title || "guests"} QR.zip`);
}

export function fetchGuests(eventId: number) {
  return request<Guest[]>(`/dashboard/ballroom/guests/?event=${eventId}`, {}, "Зочдыг ачаалж чадсангүй.");
}

export function createGuest(payload: GuestPayload) {
  return request<Guest>(
    "/dashboard/ballroom/guests/",
    { method: "POST", body: JSON.stringify(payload) },
    "Зочин нэмж чадсангүй.",
  );
}

export function updateGuest(id: number, payload: GuestPayload) {
  return request<Guest>(
    `/dashboard/ballroom/guests/${id}/`,
    { method: "PATCH", body: JSON.stringify(payload) },
    "Хадгалж чадсангүй.",
  );
}

export function deleteGuest(id: number) {
  return request<void>(`/dashboard/ballroom/guests/${id}/`, { method: "DELETE" }, "Устгаж чадсангүй.");
}

export function checkInGuest(id: number) {
  return request<Guest & { already_checked_in: boolean }>(`/dashboard/ballroom/guests/${id}/check-in/`, {
    method: "POST",
  });
}

export function undoCheckInGuest(id: number) {
  return request<Guest>(`/dashboard/ballroom/guests/${id}/undo-check-in/`, { method: "POST" });
}

/* ------------------------------------------------------------ public */

async function publicRequest<T>(path: string, init: RequestInit = {}, fallback = "Request failed."): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers || {}) },
    cache: "no-store",
  });
  if (!res.ok) throw new GuestListError(await readError(res, fallback), res.status);
  return res.json();
}

export function fetchPublicInvite(token: string) {
  return publicRequest<PublicInvite>(`/public/ballroom/invites/${encodeURIComponent(token)}/`, {}, "Урилга олдсонгүй.");
}

export function fetchPublicGuestList(token: string) {
  return publicRequest<PublicGuestList>(
    `/public/ballroom/guest-lists/${encodeURIComponent(token)}/`,
    {},
    "Жагсаалт олдсонгүй.",
  );
}

export function publicCheckIn(
  token: string,
  payload: { guest_id?: number; code?: string; undo?: boolean; staff_name?: string },
) {
  return publicRequest<PublicCheckInResult>(
    `/public/ballroom/guest-lists/${encodeURIComponent(token)}/checkin/`,
    { method: "POST", body: JSON.stringify(payload) },
    "Тэмдэглэж чадсангүй.",
  );
}

/* ------------------------------------------------------------ helpers */

const MN_MONTHS = [
  "1-р сар", "2-р сар", "3-р сар", "4-р сар", "5-р сар", "6-р сар",
  "7-р сар", "8-р сар", "9-р сар", "10-р сар", "11-р сар", "12-р сар",
];

export function formatEventDate(date: string | null, time?: string | null) {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  const text = `${y} оны ${MN_MONTHS[(m || 1) - 1]}ын ${d}`;
  return time ? `${text}, ${time.slice(0, 5)}` : text;
}

export function formatClock(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ulaanbaatar" });
}

/** Natural sort so table "2" comes before "10". */
export function compareTables(a: string, b: string) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function normalizeSearch(text: string) {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

export function phoneDigits(text: string) {
  return text.replace(/\D/g, "");
}

export const CHECK_IN_VIA_LABELS: Record<CheckInVia, string> = {
  "": "",
  list: "Жагсаалт",
  qr: "QR",
  dashboard: "Dashboard",
};
