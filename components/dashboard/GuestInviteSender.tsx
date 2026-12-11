"use client";

import { Alert, Button, Checkbox, Modal, Progress, Space, Table } from "antd";
import { useRef, useState } from "react";
import {
  clearInviteErrors,
  sendGuestInvites,
  type GuestEvent,
  type InviteChannel,
  type SendInvitesResult,
} from "@/lib/guestLists";

type Props = {
  open: boolean;
  event: GuestEvent;
  onClose: () => void;
  onEventChange: (event: GuestEvent) => void;
  onFinished: () => void;
};

type Totals = { sent: number; failed: number };
type Failure = SendInvitesResult["failures"][number];

const BATCH = 10;

export default function GuestInviteSender({ open, event, onClose, onEventChange, onFinished }: Props) {
  const [channels, setChannels] = useState<InviteChannel[]>(["email"]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totals, setTotals] = useState<Record<InviteChannel, Totals>>({
    email: { sent: 0, failed: 0 },
    sms: { sent: 0, failed: 0 },
  });
  const [failures, setFailures] = useState<Failure[]>([]);
  const stopRef = useRef(false);

  const emailLeft = Math.max(event.email_total - event.email_sent_total, 0);
  const smsLeft = Math.max(event.phone_total - event.sms_sent_total, 0);

  const reset = () => {
    setTotals({ email: { sent: 0, failed: 0 }, sms: { sent: 0, failed: 0 } });
    setFailures([]);
    setError(null);
    setDone(false);
  };

  const run = async () => {
    reset();
    setRunning(true);
    stopRef.current = false;
    try {
      // Failed guests from an earlier run are retried once more.
      onEventChange(await clearInviteErrors(event.id));
      while (!stopRef.current) {
        const result = await sendGuestInvites(event.id, { channels, limit: BATCH });
        onEventChange(result.event);
        setTotals((current) => ({
          email: {
            sent: current.email.sent + result.email.sent,
            failed: current.email.failed + result.email.failed,
          },
          sms: { sent: current.sms.sent + result.sms.sent, failed: current.sms.failed + result.sms.failed },
        }));
        if (result.failures.length) setFailures((current) => [...current, ...result.failures]);
        const processed = result.email.sent + result.email.failed + result.sms.sent + result.sms.failed;
        if (processed === 0) break;
      }
      setDone(true);
      onFinished();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Илгээж чадсангүй.");
    } finally {
      setRunning(false);
    }
  };

  const close = () => {
    if (running) {
      stopRef.current = true;
      return;
    }
    reset();
    onClose();
  };

  const toggle = (channel: InviteChannel, checked: boolean) =>
    setChannels((current) => (checked ? [...new Set([...current, channel])] : current.filter((c) => c !== channel)));

  const percent = (sent: number, total: number) => (total ? Math.round((sent / total) * 100) : 0);

  return (
    <Modal
      open={open}
      title="Send invitations to all guests"
      onCancel={close}
      width={560}
      maskClosable={!running}
      footer={
        done ? (
          <Button type="primary" onClick={close}>
            Done
          </Button>
        ) : (
          <Space>
            <Button onClick={close}>{running ? "Stop" : "Cancel"}</Button>
            <Button type="primary" loading={running} disabled={!channels.length} onClick={run}>
              Send
            </Button>
          </Space>
        )
      }
    >
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        <div style={{ fontSize: 13, color: "#555" }}>
          Every guest receives their own invitation link with a personal QR code. Guests who already received it are
          skipped, so it is safe to press Send again after adding more guests.
        </div>

        <div>
          <Checkbox
            checked={channels.includes("email")}
            disabled={running}
            onChange={(e) => toggle("email", e.target.checked)}
          >
            <strong>Email</strong> — invitation with QR code · {emailLeft} waiting · {event.email_total} guests have an
            email
          </Checkbox>
          <Progress
            percent={percent(event.email_sent_total, event.email_total)}
            size="small"
            strokeColor="#111111"
            format={() => `${event.email_sent_total}/${event.email_total}`}
          />
        </div>

        <div>
          <Checkbox
            checked={channels.includes("sms")}
            disabled={running || !event.sms_ready}
            onChange={(e) => toggle("sms", e.target.checked)}
          >
            <strong>SMS</strong> — table number + invitation link (Latin, 1 SMS) · {smsLeft} waiting · {event.phone_total} guests have a phone
          </Checkbox>
          <Progress
            percent={percent(event.sms_sent_total, event.phone_total)}
            size="small"
            strokeColor="#111111"
            format={() => `${event.sms_sent_total}/${event.phone_total}`}
          />
          {!event.sms_ready && (
            <Alert
              type="info"
              showIcon
              style={{ marginTop: 8 }}
              title="SMS provider is not connected yet"
              description="Add WESEND_API_KEY to the backend server .env to enable SMS."
            />
          )}
        </div>

        {(running || done) && (
          <Alert
            type={failures.length ? "warning" : done ? "success" : "info"}
            showIcon
            title={
              running
                ? "Sending…"
                : `Sent: ${totals.email.sent} email · ${totals.sms.sent} SMS${
                    failures.length ? ` · ${failures.length} failed` : ""
                  }`
            }
          />
        )}
        {error && <Alert type="error" showIcon title={error} />}
        {failures.length > 0 && (
          <Table
            size="small"
            rowKey={(row, index) => `${row.guest}-${row.channel}-${index}`}
            pagination={false}
            scroll={{ y: 200 }}
            dataSource={failures}
            columns={[
              { title: "Guest", dataIndex: "guest" },
              { title: "Channel", dataIndex: "channel", width: 80 },
              { title: "Reason", dataIndex: "reason" },
            ]}
          />
        )}
      </Space>
    </Modal>
  );
}
