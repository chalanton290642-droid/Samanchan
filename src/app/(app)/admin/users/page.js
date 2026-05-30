import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import { redirect } from 'next/navigation'
import CreateUserForm from '@/components/CreateUserForm'
import ManageUserButton from '@/components/ManageUserButton'

const roleLabels = {
  webmaster: 'ผู้ดูแลระบบ',
  director: 'ผู้อำนวยการ',
  teacher: 'ครูผู้สอน',
}

const roleStyles = {
  webmaster: 'bg-red-100 text-red-800 border-red-200',
  director: 'bg-amber-100 text-amber-800 border-amber-200',
  teacher: 'bg-emerald-100 text-emerald-800 border-emerald-200',
}

export default async function AdminUsersPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'webmaster') redirect('/dashboard')

  const admin = createAdminClient()
  const { data: profiles } = await admin
    .from('profiles')
    .select('id, full_name, role, created_at')
    .order('created_at', { ascending: false })

  const { data: authData } = await admin.auth.admin.listUsers({ perPage: 1000 })
  const emailById = Object.fromEntries(
    (authData?.users || []).map(u => [u.id, u.email])
  )

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-800">จัดการผู้ใช้งานระบบ</h2>
        <p className="text-slate-500 text-sm">สร้างและดูบัญชีครู ผู้อำนวยการ และผู้ดูแลระบบ</p>
      </div>

      <CreateUserForm />

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100">
          <h2 className="font-bold text-slate-800">
            รายชื่อผู้ใช้งานทั้งหมด ({profiles?.length || 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-150">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="px-5 sm:px-6 py-3">ชื่อ - นามสกุล</th>
                <th className="px-5 sm:px-6 py-3">อีเมล</th>
                <th className="px-5 sm:px-6 py-3">บทบาท</th>
                <th className="px-5 sm:px-6 py-3 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(profiles || []).map(p => (
                <tr key={p.id} className="hover:bg-slate-50/80">
                  <td className="px-5 sm:px-6 py-4 font-medium text-slate-800">
                    {p.full_name || '-'}
                    {p.id === user.id && <span className="ml-2 text-[10px] text-slate-400">(คุณ)</span>}
                  </td>
                  <td className="px-5 sm:px-6 py-4 text-slate-500">{emailById[p.id] || '-'}</td>
                  <td className="px-5 sm:px-6 py-4">
                    <span className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-full border ${roleStyles[p.role] || 'bg-slate-100'}`}>
                      {roleLabels[p.role] || p.role}
                    </span>
                  </td>
                  <td className="px-5 sm:px-6 py-4 text-right">
                    <ManageUserButton user={{ id: p.id, full_name: p.full_name, role: p.role }} isSelf={p.id === user.id} />
                  </td>
                </tr>
              ))}
              {(!profiles || profiles.length === 0) && (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-slate-400">
                    ยังไม่มีผู้ใช้งานในระบบ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
