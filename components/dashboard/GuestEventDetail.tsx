"use client";

import {
  ArrowLeftOutlined,
  CheckOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  ExportOutlined,
  FileExcelOutlined,
  MailOutlined,
  MessageOutlined,
  SendOutlined,
  PlusOutlined,
  QrcodeOutlined,
  ReloadOutlined,
  SearchOutlined,
  SyncOutlined,
  UndoOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Col,
  Dropdown,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Radio,
  Row,
  Segmented,
  Space,
  Spin,
  Statistic,
  Table,
  Tag,
  Upload,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import GuestEventForm from "@/components/dashboard/GuestEventForm";
import GuestInviteSender from "@/components/dashboard/GuestInviteSender";
import QrCode, { downloadQrPng } from "@/components/guests/QrCode";
import {
  CHECK_IN_VIA_LABELS,
  checkInGuest,
  compareTables,
  createGuest,
  deleteGuest,
  deleteGuestEvent,
  downloadGuestQrCodes,
  downloadGuestTemplate,
  exportGuestEvent,
  fetchGuestEvent,
  fetchGuests,
  formatClock,
  formatEventDate,
  normalizeSearch,
  phoneDigits,
  resetGuestCheckIns,
  sendGuestInvites,
  rotateGuestListLink,
  undoCheckInGuest,
  updateGuest,
  updateGuestEvent,
  uploadGuestFile,
  type Guest,
  type GuestEvent,
  type GuestEventPayload,
  type GuestImportResult,
  type GuestPayload,
} from "@/lib/guestLists";
import styles from "./PropertyManagement.module.css";

type StatusFilter = "all" | "arrived" | "pending";

function errorText(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

async function copyText(text: string, label = "Link copied.") {
  await navigator.clipboard.writeText(text);
  message.success(label);
}

export default function GuestEventDetail({ eventId }: { eventId: number }) {
  const router = useRouter();
  const [event, setEvent] = useState<GuestEvent | null>(null);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [busyId, setBusyId] = useState<number | null>(null);

  const [eventFormOpen, setEventFormOpen] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);

  const [guestForm] = Form.useForm<GuestPayload>();
  const [editingGuest, setEditingGuest] = useState<Guest | "new" | null>(null);
  const [savingGuest, setSavingGuest] = useState(false);

  const [qrGuest, setQrGuest] = useState<Guest | null>(null);
  const [listQrOpen, setListQrOpen] = useState(false);

  const [senderOpen, setSenderOpen] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [sendingGuest, setSendingGuest] = useState(false);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<"append" | "replace">("append");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<GuestImportResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [eventData, guestData] = await Promise.all([fetchGuestEvent(eventId), fetchGuests(eventId)]);
      setEvent(eventData);
      setGuests(guestData);
    } catch (error) {
      message.error(errorText(error, "Failed to load guest list."));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  const refreshEvent = useCallback(async () => {
    try {
      setEvent(await fetchGuestEvent(eventId));
    } catch {
      /* stats refresh is best-effort */
    }
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const query = normalizeSearch(search);
    const digits = phoneDigits(search);
    return guests
      .filter((guest) => {
        if (statusFilter === "arrived" && !guest.checked_in) return false;
        if (statusFilter === "pending" && guest.checked_in) return false;
        if (!query) return true;
        if (guest.table_number && guest.table_number.toLowerCase() === query) return true;
        if (digits.length >= 3 && phoneDigits(guest.phone).includes(digits)) return true;
        return normalizeSearch(`${guest.name} ${guest.email} ${guest.organization} ${guest.category}`).includes(query);
      })
      .sort((a, b) => compareTables(a.table_number, b.table_number) || a.name.localeCompare(b.name));
  }, [guests, search, statusFilter]);

  const replaceGuest = (next: Guest) => {
    setGuests((current) => current.map((guest) => (guest.id === next.id ? next : guest)));
  };

  const toggleCheckIn = async (guest: Guest) => {
    setBusyId(guest.id);
    try {
      const next = guest.checked_in ? await undoCheckInGuest(guest.id) : await checkInGuest(guest.id);
      replaceGuest(next);
      message.success(guest.checked_in ? `${guest.name}: arrival undone.` : `${guest.name} marked as arrived.`);
      refreshEvent();
    } catch (error) {
      message.error(errorText(error, "Failed to update arrival."));
    } finally {
      setBusyId(null);
    }
  };

  const saveEvent = async (payload: GuestEventPayload) => {
    setSavingEvent(true);
    try {
      setEvent(await updateGuestEvent(eventId, payload));
      setEventFormOpen(false);
      message.success("Event saved.");
    } catch (error) {
      message.error(errorText(error, "Failed to save event."));
    } finally {
      setSavingEvent(false);
    }
  };

  const openGuestForm = (guest: Guest | "new") => {
    setEditingGuest(guest);
    guestForm.resetFields();
    guestForm.setFieldsValue(
      guest === "new"
        ? { name: "", phone: "", email: "", table_number: "", organization: "", category: "", note: "" }
        : guest,
    );
  };

  const saveGuest = async () => {
    const values = await guestForm.validateFields();
    setSavingGuest(true);
    try {
      if (editingGuest === "new") {
        const created = await createGuest({ ...values, event: eventId });
        setGuests((current) => [...current, created]);
        message.success("Guest added.");
      } else if (editingGuest) {
        replaceGuest(await updateGuest(editingGuest.id, values));
        message.success("Guest saved.");
      }
      setEditingGuest(null);
      refreshEvent();
    } catch (error) {
      message.error(errorText(error, "Failed to save guest."));
    } finally {
      setSavingGuest(false);
    }
  };

  const sendOne = async (guest: Guest) => {
    const channels = [
      ...(guest.email ? (["email"] as const) : []),
      ...(guest.phone && event?.sms_ready ? (["sms"] as const) : []),
    ];
    if (!channels.length) {
      message.warning("This guest has no email (and SMS is not connected).");
      return;
    }
    setSendingGuest(true);
    try {
      const result = await sendGuestInvites(eventId, { channels: [...channels], guest_ids: [guest.id] });
      setEvent(result.event);
      const fresh = await fetchGuests(eventId);
      setGuests(fresh);
      setQrGuest(fresh.find((item) => item.id === guest.id) ?? null);
      if (result.failures.length) message.error(result.failures[0].reason);
      else message.success(`Invitation sent to ${guest.name}.`);
    } catch (error) {
      message.error(errorText(error, "Failed to send."));
    } finally {
      setSendingGuest(false);
    }
  };

  const removeGuest = async (guest: Guest) => {
    try {
      await deleteGuest(guest.id);
      setGuests((current) => current.filter((item) => item.id !== guest.id));
      message.success("Guest removed.");
      refreshEvent();
    } catch (error) {
      message.error(errorText(error, "Failed to remove guest."));
    }
  };

  const submitUpload = async () => {
    if (!uploadFile) {
      message.warning("Choose an Excel file first.");
      return;
    }
    setUploading(true);
    try {
      const result = await uploadGuestFile(eventId, uploadFile, uploadMode);
      setUploadResult(result);
      setUploadFile(null);
      message.success(`Imported: ${result.created} new, ${result.updated} updated.`);
      await load();
    } catch (error) {
      message.error(errorText(error, "Upload failed."));
    } finally {
      setUploading(false);
    }
  };

  const closeUpload = () => {
    setUploadOpen(false);
    setUploadFile(null);
    setUploadResult(null);
    setUploadMode("append");
  };

  const rotateLink = async () => {
    try {
      setEvent(await rotateGuestListLink(eventId));
      message.success("New security link created. The old link no longer works.");
    } catch (error) {
      message.error(errorText(error, "Failed to rotate link."));
    }
  };

  const resetArrivals = async () => {
    try {
      setEvent(await resetGuestCheckIns(eventId));
      setGuests(await fetchGuests(eventId));
      message.success("All arrivals cleared.");
    } catch (error) {
      message.error(errorText(error, "Failed to reset."));
    }
  };

  const removeEvent = async () => {
    try {
      await deleteGuestEvent(eventId);
      message.success("Event deleted.");
      router.push("/dashboard/ballroom/guests");
    } catch (error) {
      message.error(errorText(error, "Failed to delete event."));
    }
  };

  const columns: ColumnsType<Guest> = [
    {
      title: "Table",
      dataIndex: "table_number",
      width: 80,
      render: (value: string) => (value ? <strong>{value}</strong> : <span className={styles.muted}>—</span>),
    },
    {
      title: "Guest",
      dataIndex: "name",
      render: (_, guest) => (
        <div>
          <strong>{guest.name}</strong>
          {guest.category && (
            <Tag style={{ marginLeft: 8 }} variant="filled">
              {guest.category}
            </Tag>
          )}
          {(guest.organization || guest.note) && (
            <div className={styles.muted}>{[guest.organization, guest.note].filter(Boolean).join(" · ")}</div>
          )}
        </div>
      ),
    },
    {
      title: "Contact",
      width: 200,
      render: (_, guest) => (
        <div>
          <div>{guest.phone || <span className={styles.muted}>—</span>}</div>
          {guest.email && <div className={styles.muted}>{guest.email}</div>}
        </div>
      ),
    },
    {
      title: "Invitation",
      width: 120,
      render: (_, guest) => {
        const states: Array<[string, string | null, string, React.ReactNode]> = [
          ["Email", guest.email_sent_at, guest.email_error, <MailOutlined key="m" />],
          ["SMS", guest.sms_sent_at, guest.sms_error, <MessageOutlined key="s" />],
        ];
        const shown = states.filter(([, sent, err]) => sent || err);
        if (!shown.length) return <span className={styles.muted}>Not sent</span>;
        return (
          <Space size={4} wrap>
            {shown.map(([label, sent, err, icon]) => (
              <Tag
                key={label}
                icon={icon}
                color={sent ? "default" : "red"}
                title={sent ? `${label} sent ${formatClock(sent)}` : err}
                style={{ marginInlineEnd: 0 }}
              >
                {sent ? formatClock(sent) : "Failed"}
              </Tag>
            ))}
          </Space>
        );
      },
    },
    {
      title: "Arrival",
      width: 190,
      render: (_, guest) =>
        guest.checked_in ? (
          <div>
            <Tag color="green" icon={<CheckOutlined />}>
              {formatClock(guest.checked_in_at)}
            </Tag>
            <div className={styles.muted}>
              {[CHECK_IN_VIA_LABELS[guest.checked_in_via], guest.checked_in_by].filter(Boolean).join(" · ")}
            </div>
          </div>
        ) : (
          <span className={styles.muted}>Not arrived</span>
        ),
    },
    {
      title: "",
      width: 250,
      align: "right",
      render: (_, guest) => (
        <Space size={4}>
          <Button
            size="small"
            type={guest.checked_in ? "default" : "primary"}
            icon={guest.checked_in ? <UndoOutlined /> : <CheckOutlined />}
            loading={busyId === guest.id}
            onClick={() => toggleCheckIn(guest)}
          >
            {guest.checked_in ? "Undo" : "Arrived"}
          </Button>
          <Button size="small" icon={<QrcodeOutlined />} onClick={() => setQrGuest(guest)} title="Invitation QR" />
          <Button size="small" icon={<EditOutlined />} onClick={() => openGuestForm(guest)} title="Edit" />
          <Popconfirm title={`Remove ${guest.name}?`} okText="Remove" onConfirm={() => removeGuest(guest)}>
            <Button size="small" danger icon={<DeleteOutlined />} title="Remove" />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  if (!event) {
    return (
      <div className={styles.shell}>
        <Spin spinning={loading}>
          <div style={{ minHeight: 320 }} />
        </Spin>
      </div>
    );
  }

  const pending = event.guest_total - event.arrived_total;

  return (
    <div className={styles.shell}>
      <div className={styles.workspace}>
        <div className={styles.pageHead}>
          <Space align="start">
            <Button icon={<ArrowLeftOutlined />} onClick={() => router.push("/dashboard/ballroom/guests")} />
            <div>
              <h1 style={{ textTransform: "none" }}>
                {event.title} {event.is_active ? <Tag color="green">Open</Tag> : <Tag>Closed</Tag>}
              </h1>
              <p>
                {[formatEventDate(event.event_date, event.start_time), event.venue, event.host_name]
                  .filter(Boolean)
                  .join(" · ") || "No date set"}
              </p>
            </div>
          </Space>
          <Space wrap>
            <Button type="primary" icon={<SendOutlined />} onClick={() => setSenderOpen(true)} disabled={!guests.length}>
              Send invitations
            </Button>
            <Button icon={<UploadOutlined />} onClick={() => setUploadOpen(true)}>
              Upload Excel
            </Button>
            <Button icon={<PlusOutlined />} onClick={() => openGuestForm("new")}>
              Add guest
            </Button>
            <Button icon={<FileExcelOutlined />} onClick={() => exportGuestEvent(event).catch((e) => message.error(errorText(e, "Export failed.")))}>
              Export
            </Button>
            <Button
              icon={<QrcodeOutlined />}
              loading={downloadingQr}
              disabled={!guests.length}
              onClick={async () => {
                setDownloadingQr(true);
                try {
                  await downloadGuestQrCodes(event);
                } catch (e) {
                  message.error(errorText(e, "Download failed."));
                } finally {
                  setDownloadingQr(false);
                }
              }}
            >
              All QR codes
            </Button>
            <Button icon={<EditOutlined />} onClick={() => setEventFormOpen(true)}>
              Edit
            </Button>
            <Dropdown
              menu={{
                items: [
                  { key: "reset", label: "Clear all arrivals", icon: <UndoOutlined /> },
                  { key: "delete", label: "Delete event", icon: <DeleteOutlined />, danger: true },
                ],
                onClick: ({ key }) =>
                  Modal.confirm({
                    title: key === "reset" ? "Clear all arrivals?" : "Delete this event?",
                    content:
                      key === "reset"
                        ? "Every guest goes back to “not arrived”. Use this after a rehearsal or test."
                        : "The event, its guests and all invitation links are deleted permanently.",
                    okText: key === "reset" ? "Clear" : "Delete",
                    okButtonProps: { danger: true },
                    onOk: key === "reset" ? resetArrivals : removeEvent,
                  }),
              }}
            >
              <Button>More</Button>
            </Dropdown>
            <Button icon={<ReloadOutlined />} onClick={load} />
          </Space>
        </div>

        <Row gutter={[12, 12]} style={{ marginTop: 12 }}>
          <Col xs={12} lg={6}>
            <Card className={styles.statCard}>
              <Statistic title="Guests arrived" value={event.arrived_total} suffix={`/ ${event.guest_total}`} />
            </Card>
          </Col>
          <Col xs={12} lg={6}>
            <Card className={styles.statCard}>
              <Statistic
                title="Invitations sent (email / SMS)"
                value={`${event.email_sent_total} / ${event.sms_sent_total}`}
              />
            </Card>
          </Col>
          <Col xs={12} lg={6}>
            <Card className={styles.statCard}>
              <Statistic title="Not arrived yet" value={pending} />
            </Card>
          </Col>
          <Col xs={12} lg={6}>
            <Card className={styles.statCard}>
              <Statistic title="Tables" value={event.table_total} />
            </Card>
          </Col>
        </Row>

        <Card className={styles.statCard} style={{ marginTop: 12 }} styles={{ body: { padding: 16 } }}>
          <div className={styles.eyebrow} style={{ marginBottom: 8 }}>
            Security guest list link{event.is_active ? "" : " · closed"}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Input
              readOnly
              value={event.public_list_url}
              style={{ flex: "1 1 320px", minWidth: 0, fontFamily: "monospace", fontSize: 12 }}
              onFocus={(e) => e.target.select()}
            />
            <Space wrap>
              <Button icon={<CopyOutlined />} onClick={() => copyText(event.public_list_url)}>
                Copy
              </Button>
              <Button icon={<ExportOutlined />} href={event.public_list_url} target="_blank" rel="noreferrer">
                Open
              </Button>
              <Button icon={<QrcodeOutlined />} onClick={() => setListQrOpen(true)}>
                QR
              </Button>
              <Popconfirm
                title="Create a new link?"
                description="The current link stops working immediately."
                okText="Rotate"
                onConfirm={rotateLink}
              >
                <Button icon={<SyncOutlined />}>New link</Button>
              </Popconfirm>
            </Space>
          </div>
        </Card>

        <div className={styles.searchArea} style={{ justifyContent: "space-between", marginTop: 8 }}>
          <Segmented<StatusFilter>
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: `All ${guests.length}`, value: "all" },
              { label: `Arrived ${guests.filter((g) => g.checked_in).length}`, value: "arrived" },
              { label: `Pending ${guests.filter((g) => !g.checked_in).length}`, value: "pending" },
            ]}
          />
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Name, phone or table..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 300 }}
          />
        </div>

        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={filtered}
          size="middle"
          pagination={{ pageSize: 100, hideOnSinglePage: true, showSizeChanger: false }}
          scroll={{ x: 1100 }}
          locale={{
            emptyText: guests.length ? "No guests match." : "No guests yet. Upload an Excel file or add guests one by one.",
          }}
        />
      </div>

      <GuestEventForm
        open={eventFormOpen}
        event={event}
        saving={savingEvent}
        onCancel={() => setEventFormOpen(false)}
        onSubmit={saveEvent}
      />

      <Modal
        open={editingGuest !== null}
        title={editingGuest === "new" ? "Add guest" : "Edit guest"}
        okText="Save"
        confirmLoading={savingGuest}
        onOk={saveGuest}
        onCancel={() => setEditingGuest(null)}
        forceRender
      >
        {/* Browser contact autofill would overwrite the guest's name with the admin's own. */}
        <Form form={guestForm} name="guestForm" layout="vertical" requiredMark={false} autoComplete="off">
          <Form.Item name="name" label="Name" rules={[{ required: true, message: "Enter the guest's name" }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 80px 1.4fr", gap: 12 }}>
            <Form.Item name="phone" label="Phone">
              <Input inputMode="tel" autoComplete="off" />
            </Form.Item>
            <Form.Item name="table_number" label="Table">
              <Input autoComplete="off" />
            </Form.Item>
            <Form.Item name="email" label="Email" rules={[{ type: "email", message: "Invalid email" }]}>
              <Input inputMode="email" autoComplete="off" />
            </Form.Item>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Form.Item name="organization" label="Organisation">
              <Input autoComplete="off" />
            </Form.Item>
            <Form.Item name="category" label="Category" extra="e.g. VIP, Press, Family">
              <Input autoComplete="off" />
            </Form.Item>
          </div>
          <Form.Item name="note" label="Note for security">
            <Input autoComplete="off" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal open={qrGuest !== null} title="Invitation" footer={null} onCancel={() => setQrGuest(null)} width={420}>
        {qrGuest && (
          <div style={{ textAlign: "center" }}>
            <QrCode value={qrGuest.invite_url} size={240} />
            <div style={{ fontSize: 18, fontWeight: 600, marginTop: 8 }}>{qrGuest.name}</div>
            <div className={styles.muted}>
              {[qrGuest.table_number && `Table ${qrGuest.table_number}`, qrGuest.phone].filter(Boolean).join(" · ")}
            </div>
            <Input readOnly value={qrGuest.invite_url} style={{ margin: "16px 0 12px", fontFamily: "monospace", fontSize: 12 }} />
            {(qrGuest.email_sent_at || qrGuest.sms_sent_at || qrGuest.email_error || qrGuest.sms_error) && (
              <div className={styles.muted} style={{ marginBottom: 12, fontSize: 12 }}>
                {[
                  qrGuest.email_sent_at && `Email sent ${formatClock(qrGuest.email_sent_at)}`,
                  qrGuest.email_error && `Email failed: ${qrGuest.email_error}`,
                  qrGuest.sms_sent_at && `SMS sent ${formatClock(qrGuest.sms_sent_at)}`,
                  qrGuest.sms_error && `SMS failed: ${qrGuest.sms_error}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            )}
            <Space wrap style={{ justifyContent: "center" }}>
              <Button type="primary" icon={<SendOutlined />} loading={sendingGuest} onClick={() => sendOne(qrGuest)}>
                {qrGuest.email_sent_at || qrGuest.sms_sent_at ? "Send again" : "Send"}
              </Button>
              <Button icon={<CopyOutlined />} onClick={() => copyText(qrGuest.invite_url)}>
                Copy link
              </Button>
              <Button icon={<ExportOutlined />} href={qrGuest.invite_url} target="_blank" rel="noreferrer">
                Open invitation
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => downloadQrPng(qrGuest.invite_url, `invite-${qrGuest.table_number || ""}-${qrGuest.name}`)}
              >
                QR image
              </Button>
            </Space>
          </div>
        )}
      </Modal>

      <GuestInviteSender
        open={senderOpen}
        event={event}
        onClose={() => setSenderOpen(false)}
        onEventChange={setEvent}
        onFinished={() => fetchGuests(eventId).then(setGuests).catch(() => undefined)}
      />

      <Modal open={listQrOpen} title="Security list QR" footer={null} onCancel={() => setListQrOpen(false)} width={380}>
        <div style={{ textAlign: "center" }}>
          <QrCode value={event.public_list_url} size={240} />
          <p className={styles.muted} style={{ marginTop: 12 }}>
            Door staff scan this with their phone camera to open the live guest list.
          </p>
          <Button icon={<DownloadOutlined />} onClick={() => downloadQrPng(event.public_list_url, `guest-list-${event.title}`)}>
            Download QR
          </Button>
        </div>
      </Modal>

      <Modal
        open={uploadOpen}
        title="Upload guest list"
        okText={uploadResult ? "Done" : "Import"}
        confirmLoading={uploading}
        onOk={uploadResult ? closeUpload : submitUpload}
        onCancel={closeUpload}
        width={560}
      >
        {uploadResult ? (
          <Space orientation="vertical" style={{ width: "100%" }}>
            <Alert
              type={uploadResult.skipped ? "warning" : "success"}
              showIcon
              title={`${uploadResult.created} added · ${uploadResult.updated} updated · ${uploadResult.skipped} skipped`}
              description={`Columns read: ${uploadResult.columns.join(", ")}`}
            />
            {uploadResult.errors.length > 0 && (
              <Table
                size="small"
                rowKey={(row) => `${row.row}-${row.reason}`}
                pagination={false}
                scroll={{ y: 220 }}
                dataSource={uploadResult.errors}
                columns={[
                  { title: "Row", dataIndex: "row", width: 70 },
                  { title: "Reason", dataIndex: "reason" },
                ]}
              />
            )}
          </Space>
        ) : (
          <Space orientation="vertical" size={16} style={{ width: "100%" }}>
            <div style={{ fontSize: 13, color: "#555" }}>
              First row should be headers. Recognised columns: <strong>Нэр</strong> (required), <strong>Утас</strong>,{" "}
              <strong>Ширээний дугаар</strong>, <strong>Имэйл</strong>, Байгууллага, Ангилал, Тайлбар. English headers work too.
              Guests are matched by phone number, so re-uploading updates them instead of duplicating.{" "}
              <Button type="link" size="small" style={{ padding: 0 }} onClick={() => downloadGuestTemplate()}>
                Download template
              </Button>
            </div>
            <Upload.Dragger
              accept=".xlsx,.csv"
              maxCount={1}
              beforeUpload={(file) => {
                setUploadFile(file);
                return false;
              }}
              onRemove={() => setUploadFile(null)}
              fileList={uploadFile ? [{ uid: "file", name: uploadFile.name, status: "done" }] : []}
            >
              <p className="ant-upload-drag-icon">
                <FileExcelOutlined />
              </p>
              <p className="ant-upload-text">Click or drop an .xlsx / .csv file</p>
            </Upload.Dragger>
            <Radio.Group value={uploadMode} onChange={(e) => setUploadMode(e.target.value)}>
              <Space orientation="vertical">
                <Radio value="append">Add &amp; update — keep existing guests and their arrivals</Radio>
                <Radio value="replace">
                  Replace — delete all {guests.length} current guests first (invitation links change)
                </Radio>
              </Space>
            </Radio.Group>
          </Space>
        )}
      </Modal>
    </div>
  );
}
