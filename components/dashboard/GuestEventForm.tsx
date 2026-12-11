"use client";

import { DatePicker, Form, Input, Modal, Switch, TimePicker } from "antd";
import dayjs from "dayjs";
import type { GuestEvent, GuestEventPayload } from "@/lib/guestLists";

type Props = {
  open: boolean;
  event?: GuestEvent | null;
  saving?: boolean;
  onCancel: () => void;
  onSubmit: (payload: GuestEventPayload) => void;
};

type Values = {
  title: string;
  event_date?: dayjs.Dayjs | null;
  start_time?: dayjs.Dayjs | null;
  venue?: string;
  host_name?: string;
  notes?: string;
  is_active?: boolean;
};

export default function GuestEventForm({ open, event, saving, onCancel, onSubmit }: Props) {
  const [form] = Form.useForm<Values>();

  const initialValues: Values = {
    title: event?.title ?? "",
    event_date: event?.event_date ? dayjs(event.event_date) : null,
    start_time: event?.start_time ? dayjs(event.start_time, "HH:mm:ss") : null,
    venue: event?.venue ?? "Encanto Grand Ballroom",
    host_name: event?.host_name ?? "",
    notes: event?.notes ?? "",
    is_active: event?.is_active ?? true,
  };

  const submit = async () => {
    const values = await form.validateFields();
    onSubmit({
      title: values.title.trim(),
      event_date: values.event_date ? values.event_date.format("YYYY-MM-DD") : null,
      start_time: values.start_time ? values.start_time.format("HH:mm") : null,
      venue: values.venue?.trim() ?? "",
      host_name: values.host_name?.trim() ?? "",
      notes: values.notes?.trim() ?? "",
      is_active: values.is_active ?? true,
    });
  };

  return (
    <Modal
      open={open}
      title={event ? "Edit event" : "New event"}
      okText={event ? "Save" : "Create event"}
      confirmLoading={saving}
      onOk={submit}
      onCancel={onCancel}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" requiredMark={false} initialValues={initialValues} preserve={false}>
        <Form.Item name="title" label="Event name" rules={[{ required: true, message: "Enter the event name" }]}>
          <Input placeholder="e.g. Year-end gala 2026" />
        </Form.Item>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Form.Item name="event_date" label="Date">
            <DatePicker style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="start_time" label="Start time">
            <TimePicker format="HH:mm" minuteStep={5} style={{ width: "100%" }} />
          </Form.Item>
        </div>
        <Form.Item name="venue" label="Venue">
          <Input />
        </Form.Item>
        <Form.Item name="host_name" label="Host / organiser">
          <Input placeholder="Shown on the invitation" />
        </Form.Item>
        <Form.Item name="notes" label="Internal notes">
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item
          name="is_active"
          label="Guest list open"
          valuePropName="checked"
          extra="When off, the public guest list closes and no one can be checked in."
        >
          <Switch />
        </Form.Item>
      </Form>
    </Modal>
  );
}
