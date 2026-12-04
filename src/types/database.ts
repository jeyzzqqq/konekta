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

export type Database = {
  public: {
    Tables: {
      subscribers: Table<Subscriber>
      devices: Table<Device>
      payments: Table<Payment>
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
