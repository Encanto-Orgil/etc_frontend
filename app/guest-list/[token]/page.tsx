"use client";

import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CHECK_IN_VIA_LABELS,
  GuestListError,
  compareTables,
  fetchPublicGuestList,
  formatClock,
  formatEventDate,
  normalizeSearch,
  phoneDigits,
  publicCheckIn,
  type GuestStats,
  type PublicGuestList,
  type PublicGuestRow,
} from "@/lib/guestLists";
import QrScanner, { type ScanFeedback } from "@/components/guests/QrScanner";
import styles from "./guestList.module.css";

type Filter = "all" | "pending" | "arrived";
type SortKey = "name" | "table" | "recent";
type Toast = { id: number; text: string; tone: "ok" | "warn" | "error" };

const POLL_MS = 8000;
const STAFF_KEY = "etc-guest-list-staff";

function rowMatches(guest: PublicGuestRow, query: string, digits: string) {
  if (!query) return true;
  if (guest.table_number && guest.table_number.toLowerCase() === query) return true;
  if (digits.length >= 3 && phoneDigits(guest.phone).includes(digits)) return true;
  return normalizeSearch(`${guest.name} ${guest.email ?? ""} ${guest.organization} ${guest.category} ${guest.note}`).includes(query);
}

export default function PublicGuestListPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [data, setData] = useState<PublicGuestList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<SortKey>("name");
  const [busy, setBusy] = useState<Set<number>>(new Set());
  const [flash, setFlash] = useState<number | null>(null);
  const [staffName, setStaffName] = useState("");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [online, setOnline] = useState(true);
  const searchRef = useRef<HTMLInputElement>(null);

  const toast = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 3200);
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await fetchPublicGuestList(token);
      setData(next);
      setError(null);
      setOnline(true);
    } catch (err) {
      if (err instanceof GuestListError && (err.status === 404 || err.status === 410)) {
        setError(err.message);
        setData(null);
      } else {
        setOnline(false);
      }
    }
  }, [token]);

  useEffect(() => {
    setStaffName(window.localStorage.getItem(STAFF_KEY) || "");
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const saveStaffName = (value: string) => {
    setStaffName(value);
    window.localStorage.setItem(STAFF_KEY, value.trim());
  };

  const applyResult = (guest: PublicGuestRow, stats: GuestStats) => {
    setData((current) =>
      current
        ? { ...current, stats, guests: current.guests.map((row) => (row.id === guest.id ? guest : row)) }
        : current,
    );
  };

  const [scannerOpen, setScannerOpen] = useState(false);

  const scan = useCallback(
    async (code: string): Promise<ScanFeedback> => {
      try {
        const result = await publicCheckIn(token, { code, staff_name: staffName.trim() });
        applyResult(result.guest, result.stats);
        const table = `Ширээ ${result.guest.table_number || "—"}`;
        if (result.already_checked_in) {
          return {
            tone: "warn",
            title: `${result.guest.name} — аль хэдийн ирсэн`,
            detail: `${formatClock(result.guest.checked_in_at)}-д бүртгэгдсэн · ${table}`,
          };
        }
        return { tone: "ok", title: `${result.guest.name} — ирлээ`, detail: table };
      } catch (err) {
        if (err instanceof GuestListError && err.status === 404) {
          return { tone: "error", title: "Бүртгэлгүй QR", detail: "Энэ урилга энэ event-ийн жагсаалтад алга." };
        }
        return { tone: "error", title: err instanceof Error ? err.message : "Алдаа гарлаа" };
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [token, staffName],
  );

  const mark = async (guest: PublicGuestRow, undo = false) => {
    if (undo && !window.confirm(`${guest.name} — ирсэн тэмдэглэгээг цуцлах уу?`)) return;
    setBusy((current) => new Set(current).add(guest.id));
    try {
      const result = await publicCheckIn(token, { guest_id: guest.id, undo, staff_name: staffName.trim() });
      applyResult(result.guest, result.stats);
      if (undo) {
        toast(`${guest.name} — цуцаллаа`, "warn");
      } else if (result.already_checked_in) {
        toast(`${guest.name} аль хэдийн ${formatClock(result.guest.checked_in_at)}-д ирсэн байна`, "warn");
      } else {
        setFlash(guest.id);
        window.setTimeout(() => setFlash(null), 1400);
        toast(`${guest.name} · Ширээ ${result.guest.table_number || "—"} · ирлээ`);
        if (search) {
          setSearch("");
          searchRef.current?.focus();
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Алдаа гарлаа", "error");
    } finally {
      setBusy((current) => {
        const next = new Set(current);
        next.delete(guest.id);
        return next;
      });
    }
  };

  const rows = useMemo(() => {
    if (!data) return [];
    const query = normalizeSearch(search);
    const digits = phoneDigits(search);
    const list = data.guests.filter((guest) => {
      if (filter === "pending" && guest.checked_in) return false;
      if (filter === "arrived" && !guest.checked_in) return false;
      return rowMatches(guest, query, digits);
    });
    return list.sort((a, b) => {
      if (sort === "table") return compareTables(a.table_number, b.table_number) || a.name.localeCompare(b.name);
      if (sort === "recent") return (b.checked_in_at || "").localeCompare(a.checked_in_at || "");
      return a.name.localeCompare(b.name);
    });
  }, [data, search, filter, sort]);

  if (error) {
    return (
      <main className={styles.empty}>
        <p>{error}</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className={styles.empty}>
        <p>Ачаалж байна…</p>
      </main>
    );
  }

  const { event, stats } = data;
  const arrivedCount = data.guests.filter((g) => g.checked_in).length;
  const filters: Array<[Filter, string]> = [
    ["all", `Бүгд ${data.guests.length}`],
    ["pending", `Ирээгүй ${data.guests.length - arrivedCount}`],
    ["arrived", `Ирсэн ${arrivedCount}`],
  ];

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.titleBlock}>
            <span className={styles.eyebrow}>Зочдын жагсаалт</span>
            <h1>{event.title}</h1>
            <p>{[formatEventDate(event.event_date, event.start_time), event.venue].filter(Boolean).join(" · ")}</p>
          </div>
          <dl className={styles.stats}>
            <div>
              <dt>Ирсэн зочин</dt>
              <dd>
                {stats.arrived_total}
                <small> / {stats.guest_total}</small>
              </dd>
            </div>
            <div>
              <dt>Үлдсэн</dt>
              <dd>{stats.guest_total - stats.arrived_total}</dd>
            </div>
          </dl>
        </div>
        <div className={styles.progress} aria-hidden>
          <span style={{ width: `${stats.guest_total ? (stats.arrived_total / stats.guest_total) * 100 : 0}%` }} />
        </div>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.toolbarInner}>
          <div className={styles.searchWrap}>
            <input
              ref={searchRef}
              className={styles.search}
              type="search"
              inputMode="search"
              autoComplete="off"
              placeholder="Нэр, утас, ширээ хайх"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button type="button" className={styles.clear} onClick={() => setSearch("")} aria-label="Цэвэрлэх">
                ×
              </button>
            )}
          </div>
          <button
            type="button"
            className={styles.scanBtn}
            onClick={() => setScannerOpen(true)}
            disabled={!event.is_active}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />
            </svg>
            QR уншуулах
          </button>
          <div className={styles.controls}>
            <div className={styles.segment} role="tablist">
              {filters.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  className={filter === key ? styles.segmentActive : undefined}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <select className={styles.select} value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="name">Нэрээр</option>
              <option value="table">Ширээгээр</option>
              <option value="recent">Сүүлд ирсэн</option>
            </select>
            <input
              className={styles.staff}
              placeholder="Таны нэр"
              value={staffName}
              onChange={(e) => saveStaffName(e.target.value)}
              title="Хэн тэмдэглэснийг бүртгэнэ"
            />
          </div>
        </div>
        {!online && <div className={styles.offline}>Сүлжээ тасарсан байна. Дахин холбогдохыг хүлээж байна…</div>}
      </div>

      <section className={styles.sheet}>
        <div className={`${styles.row} ${styles.headRow}`}>
          <span className={styles.cNum}>#</span>
          <span className={styles.cName}>Нэр</span>
          <span className={styles.cPhone}>Утас / Имэйл</span>
          <span className={styles.cTable}>Ширээ</span>
          <span className={styles.cAction}>Төлөв</span>
        </div>
        {rows.length === 0 && <div className={styles.noRows}>Илэрц олдсонгүй.</div>}
        {rows.map((guest, index) => (
          <div
            key={guest.id}
            className={[
              styles.row,
              guest.checked_in ? styles.rowArrived : "",
              flash === guest.id ? styles.rowFlash : "",
            ].join(" ")}
          >
            <span className={styles.cNum}>{index + 1}</span>
            <span className={styles.cName}>
              <strong>{guest.name}</strong>
              {guest.category && <em className={styles.badge}>{guest.category}</em>}
              <span className={styles.mobileMeta}>
                <b>Ширээ {guest.table_number || "—"}</b>
                {guest.phone || guest.email ? ` · ${guest.phone || guest.email}` : ""}
              </span>
              {(guest.organization || guest.note) && (
                <small>{[guest.organization, guest.note].filter(Boolean).join(" · ")}</small>
              )}
            </span>
            <span className={styles.cPhone} title={guest.phone ? undefined : guest.email || undefined}>
              {guest.phone || guest.email || "—"}
            </span>
            <span className={styles.cTable}>
              {guest.table_number || "—"}
            </span>
            <span className={styles.cAction}>
              {guest.checked_in ? (
                <button
                  type="button"
                  className={styles.arrivedBtn}
                  disabled={busy.has(guest.id)}
                  onClick={() => mark(guest, true)}
                  title={[CHECK_IN_VIA_LABELS[guest.checked_in_via], guest.checked_in_by].filter(Boolean).join(" · ")}
                >
                  ✓ {formatClock(guest.checked_in_at)}
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.markBtn}
                  disabled={busy.has(guest.id) || !event.is_active}
                  onClick={() => mark(guest)}
                >
                  Ирсэн
                </button>
              )}
            </span>
          </div>
        ))}
      </section>

      <QrScanner open={scannerOpen} onClose={() => setScannerOpen(false)} onScan={scan} />

      <div className={styles.toasts} aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`${styles.toast} ${styles[`toast_${item.tone}`]}`}>
            {item.text}
          </div>
        ))}
      </div>
    </main>
  );
}
