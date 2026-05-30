import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import { redirect } from 'next/navigation'
import ReportTable from '@/components/ReportTable'

export default async function ReportsPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'director') redirect('/dashboard')

  // รายชื่อครูทั้งหมด (ผ่าน admin client — ผ่านการตรวจสิทธิ์ ผอ. แล้ว)
  const admin = createAdminClient()
  const { data: teachers } = await admin
    .from('profiles')
    .select('id, full_name')
    .eq('role', 'teacher')
    .order('full_name')

  // แผน + การจองทั้งหมด (RLS อนุญาตให้ ผอ. อ่านได้)
  const { data: plans } = await supabase.from('lesson_plans').select('teacher_id, status')
  const { data: bookings } = await supabase.from('bookings').select('teacher_id')

  const rows = (teachers || []).map(t => {
    const myPlans = (plans || []).filter(p => p.teacher_id === t.id)
    return {
      id: t.id,
      name: t.full_name || '-',
      total: myPlans.length,
      pending: myPlans.filter(p => p.status === 'รอตรวจ').length,
      reviewed: myPlans.filter(p => p.status === 'ตรวจแล้ว').length,
      needFix: myPlans.filter(p => p.status === 'แก้ไข').length,
      bookings: (bookings || []).filter(b => b.teacher_id === t.id).length,
    }
  })

  const submitted = rows.filter(r => r.total > 0).length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-800">รายงานการส่งแผนรายครู</h2>
          <p className="text-slate-500 text-sm">สรุปจำนวนแผนและสถานะการส่งของครูแต่ละท่าน</p>
        </div>
        <span className="bg-emerald-100 text-emerald-800 text-xs px-3 py-1.5 rounded-full font-semibold border border-emerald-200">
          ส่งแล้ว {submitted} / {rows.length} คน
        </span>
      </div>

      <ReportTable rows={rows} />
    </div>
  )
}
