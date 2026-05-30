import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import PlansTable from '@/components/PlansTable'

export default async function ReviewPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'director') redirect('/dashboard')

  const { data: plans } = await supabase
    .from('lesson_plans')
    .select('*')
    .order('created_at', { ascending: false })

  const pending = (plans || []).filter(p => p.status === 'รอตรวจ').length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-800">ตรวจประเมินแผนการสอน</h2>
          <p className="text-slate-500 text-sm">ตรวจ ให้คะแนน และแนบไฟล์ความเห็นกลับถึงครูผู้สอน</p>
        </div>
        <span className="bg-amber-100 text-amber-800 text-xs px-3 py-1.5 rounded-full font-semibold border border-amber-200">
          รอตรวจ {pending} รายการ
        </span>
      </div>

      <PlansTable plans={plans || []} mode="review" userId={user.id} />
    </div>
  )
}
