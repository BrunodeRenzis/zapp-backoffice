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
export type ReportStatus = 'pending' | 'under_review' | 'resolved_blocked' | 'resolved_dismissed'

export interface Report {
  id: string
  reporter_id: string
  reported_id: string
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
