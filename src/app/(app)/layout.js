import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import AppShell from '@/components/AppShell'

export default async function AppLayout({ children }) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role')
    .eq('id', user.id)
    .single()

  const role = profile?.role || 'teacher'

  // นับจำนวนสำหรับ badge แจ้งเตือนใน sidebar
  const badges = {}
  if (role === 'teacher') {
    const { count } = await supabase
      .from('lesson_plans')
      .select('*', { count: 'exact', head: true })
      .eq('teacher_id', user.id)
      .eq('status', 'แก้ไข')
    if (count) badges['/plans'] = count
  } else if (role === 'director') {
    const { count } = await supabase
      .from('lesson_plans')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'รอตรวจ')
    if (count) badges['/review'] = count
  }

  return (
    <AppShell fullName={profile?.full_name || user.email} role={role} badges={badges}>
      {children}
    </AppShell>
  )
}
