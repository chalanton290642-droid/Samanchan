import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import SubmitPlanForm from '@/components/SubmitPlanForm'
import PlansTable from '@/components/PlansTable'

export default async function PlansPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .single()

  const { data: plans } = await supabase
    .from('lesson_plans')
    .select('*')
    .eq('teacher_id', user.id)
    .order('created_at', { ascending: false })

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-800">ส่งแผนการสอน</h2>
        <p className="text-slate-500 text-sm">ส่งแผนการสอนพร้อมแนบไฟล์ และติดตามสถานะการตรวจ</p>
      </div>

      <SubmitPlanForm teacherId={user.id} teacherName={profile?.full_name || ''} />

      <div>
        <h3 className="font-bold text-slate-800 text-sm mb-3">แผนการสอนของฉัน ({plans?.length || 0})</h3>
        <PlansTable plans={plans || []} mode="mine" userId={user.id} />
      </div>
    </div>
  )
}
