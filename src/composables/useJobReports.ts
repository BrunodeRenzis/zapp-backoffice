import { supabase } from '@/lib/supabase'
import type { Profile, Report, ReportStatus } from '@/types/database'

export const RESPUESTA_PROFESIONAL = 'Respuesta a la denuncia del cliente'

const ABIERTAS: ReportStatus[] = ['pending', 'under_review']

export interface ReportRow {
  main: Report
  reports: Report[]
  hasResponse: boolean
  status: ReportStatus
}

export function groupReportsByJob(reports: Report[]): ReportRow[] {
  const rows: ReportRow[] = []
  const byJob = new Map<string, Report[]>()

  for (const report of reports) {
    if (!report.job_id) {
      rows.push({ main: report, reports: [report], hasResponse: false, status: report.status })
      continue
    }
    byJob.set(report.job_id, [...(byJob.get(report.job_id) ?? []), report])
  }

  for (const list of byJob.values()) {
    const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at))
    const main = sorted.find(r => r.reason !== RESPUESTA_PROFESIONAL) ?? sorted[0]
    const open = sorted.find(r => ABIERTAS.includes(r.status))
    rows.push({
      main,
      reports: sorted,
      hasResponse: sorted.some(r => r.reason === RESPUESTA_PROFESIONAL),
      status: open?.status ?? main.status
    })
  }

  const latest = (row: ReportRow) => row.reports[row.reports.length - 1].created_at
  return rows.sort((a, b) => latest(b).localeCompare(latest(a)))
}

export async function withPeople(reports: Report[]): Promise<Report[]> {
  const ids = [...new Set(reports.flatMap(r => [r.reporter_id, r.reported_id]).filter(Boolean))]
  if (!ids.length) return reports
  const { data } = await supabase.from('profiles').select('id, full_name, role, email').in('id', ids)
  const byId = new Map(((data ?? []) as Profile[]).map(p => [p.id, p]))
  return reports.map(r => ({ ...r, reporter: byId.get(r.reporter_id), reported: byId.get(r.reported_id) }))
}

export function isOpen(report: Report): boolean {
  return ABIERTAS.includes(report.status)
}

export async function resolveJobReport(jobId: string, decision: 'release' | 'refund', notes: string) {
  const { error } = await supabase.rpc('admin_resolve_job_report', {
    p_job_id: jobId,
    p_decision: decision,
    p_notes: notes.trim() || null
  })
  if (error) throw new Error(error.message)
}

export async function refundJobPayment(jobId: string) {
  const { data, error } = await supabase.functions.invoke('refund-job-payment', { body: { job_id: jobId } })
  if (error) {
    const detail = await (error as any).context?.json?.().catch(() => null)
    throw new Error(detail?.error ?? error.message)
  }
  if (!data?.refunded) throw new Error(data?.reason ?? 'MercadoPago no confirmó el reembolso')
}
