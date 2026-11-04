export type UserRole = 'client' | 'professional' | 'admin' | 'super_admin'

export interface Profile {
  id: string
  role: 'client' | 'professional'
  full_name: string
  email: string
  phone: string | null
  avatar_url: string | null
  description: string | null
  city: string | null
  province: string | null
  rating_avg: number
  rating_count: number
  cancelled_jobs_count: number
  professional_title: string | null
  dni: string | null
  is_active: boolean
  is_blocked: boolean
  block_reason: string | null
  blocked_at: string | null
  blocked_by: string | null
  last_seen_at: string | null
  created_at: string
  updated_at: string
}

export interface Role {
  id: string
  name: UserRole
  description: string | null
  is_active: boolean
  created_at: string
}

export interface UserRoleRow {
  id: string
  user_id: string
  role_id: string
  granted_by: string | null
  granted_at: string
  expires_at: string | null
  role?: Role
}

export type ReportType = 'abuse' | 'fraud' | 'spam' | 'inappropriate' | 'no_show' | 'other'
// resolved: resuelta sin bloquear a nadie (la usan las denuncias de un trabajo, ver JobReport)
export type ReportStatus = 'pending' | 'under_review' | 'resolved' | 'resolved_blocked' | 'resolved_dismissed'

export interface Report {
  id: string
  reporter_id: string
  reported_id: string
  // Trabajo desde el que se denunció (las denuncias viejas no lo tienen)
  job_id: string | null
  type: ReportType
  reason: string
  description: string | null
  evidence_urls: string[]
  status: ReportStatus
  reviewed_by: string | null
  reviewed_at: string | null
  admin_notes: string | null
  created_at: string
  updated_at: string
  // Joined
  reporter?: Profile
  reported?: Profile
}

// Trabajo y pago, para revisar las denuncias de un trabajo
export type JobStatus = 'open' | 'quoted' | 'accepted' | 'in_progress' | 'completed' | 'cancelled'

export interface Job {
  id: string
  title: string
  description: string
  status: JobStatus
  client_id: string
  selected_professional_id: string | null
  photos: string[] | null
  completion_photos: string[] | null
  completion_message: string | null
  finished_at: string | null
  cancellation_reason: string | null
  created_at: string
  category?: { name: string } | null
}

export type JobPaymentStatus = 'pending' | 'approved' | 'released' | 'refunded' | 'rejected'

export interface JobPayment {
  id: string
  job_id: string
  amount_paid: number
  professional_net: number
  status: JobPaymentStatus
  approved_at: string | null
  released_at: string | null
  refunded_at: string | null
}

// Pago de un trabajo completo (supabase/sql/01 de la app), para Pagos y comisiones
export interface JobPaymentDetail extends JobPayment {
  client_id: string
  professional_id: string
  // Monto del presupuesto; el cliente paga amount_paid (amount − descuento por referidos)
  amount: number
  discount_amount: number
  platform_fee: number
  created_at: string
  // Joined
  job?: { id: string; title: string; status: JobStatus } | null
  client?: Pick<Profile, 'full_name' | 'email'> | null
  professional?: Pick<Profile, 'full_name' | 'email'> | null
}

// Comisión de la plataforma (una sola fila). premium_fee_percent: la que pagan los profesionales Premium
export interface PlatformSettings {
  id: string
  platform_fee_percent: number
  premium_fee_percent: number
  updated_at: string | null
  updated_by: string | null
}

// Premium: pase de 30 días (supabase/sql/05 de la app)
export type SubscriptionStatus = 'active' | 'inactive' | 'cancelled' | 'expired'

export interface Plan {
  id: string
  name: string
  price: number
  is_active: boolean
}

export interface UserSubscription {
  id: string
  user_id: string
  plan_id: string
  status: SubscriptionStatus
  starts_at: string
  ends_at: string | null
  created_at: string
}

export interface SubscriptionPayment {
  mp_payment_id: string
  user_id: string
  plan_id: string
  amount: number
  created_at: string
}

// Pedido de retiro del saldo de un profesional (supabase/sql/01 y 16 de la app)
export type WithdrawalStatus = 'requested' | 'paid' | 'rejected'

export interface WithdrawalRequest {
  id: string
  professional_id: string
  amount: number
  destination: string
  status: WithdrawalStatus
  created_at: string
  paid_at: string | null
  resolved_by: string | null
  resolved_at: string | null
  // N.º de operación al pagar, o el motivo al rechazar
  admin_note: string | null
  // Joined
  professional?: Pick<Profile, 'full_name' | 'email'>
}

export interface PushToken {
  id: string
  user_id: string
  token: string
  platform: 'web' | 'ios' | 'android'
  is_active: boolean
  created_at: string
  updated_at: string
}

export type NotificationType = 'inactivity' | 'general' | 'report_resolved' | 'new_quote'
export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'cancelled'

export interface NotificationQueueItem {
  id: string
  user_id: string
  title: string
  message: string
  type: NotificationType
  status: NotificationStatus
  scheduled_at: string
  sent_at: string | null
  error_message: string | null
  created_at: string
}

export interface AuditLogEntry {
  id: string
  admin_id: string
  action: string
  target_user_id: string | null
  details: Record<string, unknown>
  created_at: string
}
