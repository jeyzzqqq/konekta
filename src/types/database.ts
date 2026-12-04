type Table<Row> = {
  Row: Row
  Insert: Partial<Row>
  Update: Partial<Row>
  Relationships: []
}

export type Subscriber = {
  id: string
  user_id: string
  name: string
  contact: string | null
  address: string | null
  monthly_fee: number
  start_date: string
  status: 'active' | 'suspended' | 'ended'
  notes: string | null
  plan_speed_mbps: number | null
  due_day: number | null
  created_at: string
}

export type Device = {
  id: string
  user_id: string
  subscriber_id: string | null
  owner_type: 'subscriber' | 'personal' | 'unknown'
  device_name: string
  mac_address: string
  ip_address: string | null
  device_type: string | null
  notes: string | null
  first_seen: string | null
  created_at: string
}

export type PaymentMethod = 'cash' | 'gcash' | 'maya' | 'bank' | 'other'

export type Payment = {
  id: string
  user_id: string
  receipt_no: number
  subscriber_id: string
  amount: number
  paid_on: string
  period_month: string
  method: PaymentMethod | null
  reference_no: string | null
  notes: string | null
  created_at: string
}

export type AlertType = 'no_payment' | 'too_many_devices' | 'duplicate_payment' | 'unknown_device'
export type AlertSeverity = 'critical' | 'warning' | 'info'
export type AlertStatus = 'active' | 'resolved' | 'dismissed'

export type Alert = {
  id: string
  user_id: string
  type: AlertType
  severity: AlertSeverity
  title: string
  message: string
  subscriber_id: string | null
  device_id: string | null
  dedupe_key: string
  status: AlertStatus
  resolved_by: 'user' | 'system' | null
  created_at: string
  resolved_at: string | null
  dismissed_at: string | null
  cleared_at: string | null
}

export type AlertSettings = {
  user_id: string
  overdue_months: number
  device_limit: number
  no_payment_enabled: boolean
  too_many_devices_enabled: boolean
  duplicate_payment_enabled: boolean
  unknown_device_enabled: boolean
  updated_at: string
}

export type NotificationType = AlertType | 'payment_recorded'

export type AppNotification = {
  id: string
  user_id: string
  type: NotificationType
  title: string
  message: string
  link_path: string | null
  link_label: string | null
  alert_id: string | null
  created_at: string
  read_at: string | null
}

export type Database = {
  public: {
    Tables: {
      subscribers: Table<Subscriber>
      devices: Table<Device>
      payments: Table<Payment>
      alerts: Table<Alert>
      alert_settings: Table<AlertSettings>
      notifications: Table<AppNotification>
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
