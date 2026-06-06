import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth.store'

export function useAudit() {
  async function log(action: string, targetUserId: string | null, details: Record<string, unknown> = {}) {
    const auth = useAuthStore()
    if (!auth.user?.id) return
    await supabase.from('admin_audit_log').insert({
      admin_id: auth.user.id,
      action,
      target_user_id: targetUserId,
      details
    })
  }

  return { log }
}
