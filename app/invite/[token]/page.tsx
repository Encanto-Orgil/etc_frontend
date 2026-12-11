"use client";

import { use, useEffect, useState } from "react";
import Logo from "@/components/Logo";
import QrCode, { downloadQrPng } from "@/components/guests/QrCode";
import { fetchPublicInvite, formatClock, formatEventDate, type PublicInvite } from "@/lib/guestLists";
import styles from "./invite.module.css";

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [invite, setInvite] = useState<PublicInvite | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchPublicInvite(token)
      .then((data) => alive && setInvite(data))
      .catch(() => alive && setError("Урилга олдсонгүй. Линкээ дахин шалгана уу."));
    return () => {
      alive = false;
    };
  }, [token]);

  if (error) {
    return (
      <main className={styles.page}>
        <div className={styles.message}>{error}</div>
      </main>
    );
  }

  if (!invite) {
    return (
      <main className={styles.page}>
        <div className={styles.message}>Ачаалж байна…</div>
      </main>
    );
  }

  const { guest, event } = invite;
  const when = formatEventDate(event.event_date, event.start_time);

  return (
    <main className={styles.page}>
      <article className={styles.card}>
        <header className={styles.head}>
          <Logo variant="muted" height={34} priority />
          <span className={styles.eyebrow}>Урилга</span>
        </header>

        <section className={styles.event}>
          <h1 className={styles.title}>{event.title}</h1>
          {when && <p className={styles.meta}>{when}</p>}
          {event.venue && <p className={styles.meta}>{event.venue}</p>}
          {event.host_name && <p className={styles.host}>Зохион байгуулагч: {event.host_name}</p>}
        </section>

        <section className={styles.guest}>
          <span className={styles.label}>Хүндэт зочин</span>
          <p className={styles.guestName}>{guest.name}</p>
          <div className={styles.facts}>
            <div className={styles.fact}>
              <span className={styles.label}>Ширээ</span>
              <strong>{guest.table_number || "—"}</strong>
            </div>
            {guest.category && (
              <div className={styles.fact}>
                <span className={styles.label}>Ангилал</span>
                <strong>{guest.category}</strong>
              </div>
            )}
          </div>
        </section>

        <section className={styles.qrBlock}>
          <QrCode value={invite.invite_url} size={208} alt="Урилгын QR код" />
          <p className={styles.qrHint}>Орох хаалган дээр энэ QR кодыг харуулна уу.</p>
          {guest.checked_in && (
            <p className={styles.arrived}>Таныг {formatClock(guest.checked_in_at)}-д ирсэн гэж бүртгэсэн.</p>
          )}
          <button
            type="button"
            className={styles.button}
            onClick={() => downloadQrPng(invite.invite_url, `urilga-${guest.name}`)}
          >
            QR зураг хадгалах
          </button>
        </section>
      </article>
      <p className={styles.footer}>Encanto Trade Center · Grand Ballroom</p>
    </main>
  );
}
