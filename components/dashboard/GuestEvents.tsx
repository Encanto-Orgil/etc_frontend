"use client";

import { CopyOutlined, ExportOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { Button, Input, message, Progress, Space, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import GuestEventForm from "@/components/dashboard/GuestEventForm";
import { createGuestEvent, fetchGuestEvents, formatEventDate, type GuestEvent, type GuestEventPayload } from "@/lib/guestLists";
import styles from "./PropertyManagement.module.css";

export default function GuestEvents() {
  const router = useRouter();
  const [events, setEvents] = useState<GuestEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setEvents(await fetchGuestEvents(search.trim() || undefined));
    } catch (error) {
      message.error(error instanceof Error ? error.message : "Failed to load events.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const create = async (payload: GuestEventPayload) => {
    setSaving(true);
    try {
      const created = await createGuestEvent(payload);
      message.success("Event created. Upload the guest list next.");
      setFormOpen(false);
      router.push(`/dashboard/ballroom/guests/${created.id}`);
    } catch (error) {
      message.error(error instanceof Error ? error.message : "Failed to create event.");
    } finally {
      setSaving(false);
    }
  };

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    message.success("Link copied.");
  };

  const columns: ColumnsType<GuestEvent> = [
    {
      title: "Event",
      dataIndex: "title",
      render: (_, record) => (
        <Link href={`/dashboard/ballroom/guests/${record.id}`} className={styles.tableLink}>
          <strong>{record.title}</strong>
          <div className={styles.muted}>
            {[formatEventDate(record.event_date, record.start_time), record.venue].filter(Boolean).join(" · ") ||
              "No date set"}
          </div>
        </Link>
      ),
    },
    {
      title: "Guests",
      width: 110,
      align: "right",
      render: (_, record) => (
        <span>
          {record.guest_total}
        </span>
      ),
    },
    {
      title: "Arrived",
      width: 220,
      render: (_, record) => {
        const percent = record.guest_total ? Math.round((record.arrived_total / record.guest_total) * 100) : 0;
        return (
          <div>
            <Progress percent={percent} size="small" strokeColor="#111111" showInfo={false} />
            <span className={styles.muted}>
              {record.arrived_total} / {record.guest_total} guests
            </span>
          </div>
        );
      },
    },
    {
      title: "Status",
      width: 110,
      render: (_, record) => (record.is_active ? <Tag color="green">Open</Tag> : <Tag>Closed</Tag>),
    },
    {
      title: "Security list",
      width: 170,
      render: (_, record) => (
        <Space size={4}>
          <Button size="small" icon={<CopyOutlined />} onClick={() => copy(record.public_list_url)}>
            Copy
          </Button>
          <Button
            size="small"
            icon={<ExportOutlined />}
            href={record.public_list_url}
            target="_blank"
            rel="noreferrer"
          />
        </Space>
      ),
    },
  ];

  return (
    <div className={styles.shell}>
      <div className={styles.workspace}>
        <div className={styles.pageHead}>
          <div>
            <h1>Guest lists</h1>
            <p>Upload guests per event, send QR invitations, and let security check arrivals.</p>
          </div>
          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setFormOpen(true)}>
              New event
            </Button>
            <Button icon={<ReloadOutlined />} onClick={load}>
              Refresh
            </Button>
          </Space>
        </div>
        <div className={styles.searchArea}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Search events..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onPressEnter={load}
            style={{ maxWidth: 280 }}
          />
        </div>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={events}
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
          onRow={(record) => ({
            onDoubleClick: () => router.push(`/dashboard/ballroom/guests/${record.id}`),
          })}
          locale={{ emptyText: "No events yet. Create one to start a guest list." }}
          scroll={{ x: 820 }}
        />
      </div>
      <GuestEventForm open={formOpen} saving={saving} onCancel={() => setFormOpen(false)} onSubmit={create} />
    </div>
  );
}
