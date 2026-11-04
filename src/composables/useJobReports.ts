import { supabase } from '@/lib/supabase'
import type { Profile, Report, ReportStatus } from '@/types/database'

// Motivo con el que la app guarda la versión del profesional ante la denuncia del cliente
export const RESPUESTA_PROFESIONAL = 'Respuesta a la denuncia del cliente'

const ABIERTAS: ReportStatus[] = ['pending', 'under_review']

export interface ReportRow {
  // La denuncia que representa a la fila (la del cliente si el trabajo tiene varias)
  main: Report
  reports: Report[]
  hasResponse: boolean
  status: ReportStatus
}

// Junta las denuncias de un mismo trabajo en una fila. Las que no tienen trabajo quedan solas.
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

  // Primero las que tuvieron movimiento más reciente
  const latest = (row: ReportRow) => row.reports[row.reports.length - 1].created_at
  return rows.sort((a, b) => latest(b).localeCompare(latest(a)))
}

// En la base, reports no tiene relación con profiles (no se puede pedir reporter:profiles(...)):
// los nombres se traen aparte y se agregan como reporter / reported.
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

// Libera el pago al profesional o cancela el trabajo para devolvérselo al cliente (supabase/sql/15 de la app).
// También marca resueltas las denuncias del trabajo y les avisa a los dos.
export async function resolveJobReport(jobId: string, decision: 'release' | 'refund', notes: string) {
  const { error } = await supabase.rpc('admin_resolve_job_report', {
    p_job_id: jobId,
    p_decision: decision,
    p_notes: notes.trim() || null
  })
  if (error) throw new Error(error.message)
}

// Reembolso por MercadoPago de un trabajo cancelado con el pago en garantía (Edge Function de la app)
export async function refundJobPayment(jobId: string) {
  const { data, error } = await supabase.functions.invoke('refund-job-payment', { body: { job_id: jobId } })
  if (error) {
    // Si la función respondió con error, el motivo viene en el cuerpo de la respuesta
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const detail = await (error as any).context?.json?.().catch(() => null)
    throw new Error(detail?.error ?? error.message)
  }
  if (!data?.refunded) throw new Error(data?.reason ?? 'MercadoPago no confirmó el reembolso')
}
