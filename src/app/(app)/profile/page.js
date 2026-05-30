import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import ProfileForm from '@/components/ProfileForm'

export default async function ProfilePage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role')
    .eq('id', user.id)
    .single()

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-800">โปรไฟล์ของฉัน</h2>
        <p className="text-slate-500 text-sm">แก้ไขชื่อและเปลี่ยนรหัสผ่านของบัญชีคุณ</p>
      </div>
      <ProfileForm email={user.email} fullName={profile?.full_name || ''} role={profile?.role || 'teacher'} />
    </div>
  )
}
