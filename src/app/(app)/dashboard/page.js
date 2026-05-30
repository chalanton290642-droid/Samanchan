import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { STATUS_STYLES, DEPARTMENTS, toThaiDate } from '@/lib/constants'
import PlansChart from '@/components/PlansChart'

const roleLabels = {
  webmaster: 'ผู้ดูแลระบบ',
  director: 'ผู้อำนวยการโรงเรียน',
  teacher: 'ครูผู้สอน',
}

// คำอธิบายระบบ + ขั้นตอนการทำงาน แยกตามบทบาท
const roleContent = {
  teacher: {
    intro: 'ระบบติดตามผลและประเมินผลแผนการสอนสำหรับคุณครู ท่านสามารถส่งแผนการสอนรายสัปดาห์พร้อมแนบไฟล์ ตรวจสอบสถานะการอนุมัติจากผู้อำนวยการ พร้อมจองคิวนัดหมายให้เข้านิเทศการสอนได้จากที่นี่',
    steps: [
      'ส่งแผนการสอนพร้อมแนบไฟล์ที่เมนู "ส่งแผนการสอนออนไลน์"',
      'รอผู้อำนวยการตรวจประเมินและให้ข้อคิดเห็น (สถานะ: รอตรวจ → ตรวจแล้ว / แก้ไข)',
      'จองคาบเรียนเพื่อรับการนิเทศที่เมนู "จองการนิเทศ"',
      'ติดตามผลการตรวจและดาวน์โหลดไฟล์ลงนามกลับได้ที่หน้านี้',
    ],
  },
  director: {
    intro: 'แผงควบคุมสำหรับผู้อำนวยการในการกำกับติดตามคุณภาพการจัดการเรียนการสอน ตรวจประเมินแผนการสอนของครูทุกท่าน ให้ข้อคิดเห็น แนบไฟล์ลงนามกลับ และดูภาพรวมตารางนัดหมายการนิเทศประจำสัปดาห์',
    steps: [
      'ตรวจแผนการสอนที่ครูส่งเข้ามาที่เมนู "ตรวจประเมินแผน"',
      'เลือกผลการตรวจ (ตรวจแล้ว / แก้ไข) พร้อมระบุข้อคิดเห็น',
      'แนบไฟล์ที่ลงนามกำกับแล้วส่งกลับถึงครูผู้สอน',
      'ดูตารางคิวนิเทศที่ครูจองไว้ที่เมนู "ตารางนิเทศ"',
    ],
  },
  webmaster: {
    intro: 'แผงควบคุมสำหรับผู้ดูแลระบบ ดูภาพรวมการใช้งานทั้งหมด จัดการบัญชีผู้ใช้งาน (ครู / ผู้อำนวยการ) และติดตามสถิติการส่งแผนและการจองนิเทศของทั้งโรงเรียน',
    steps: [
      'สร้างและจัดการบัญชีผู้ใช้งานที่เมนู "จัดการผู้ใช้งาน"',
      'กำหนดบทบาทให้แต่ละบัญชี (ครูผู้สอน / ผู้อำนวยการ)',
      'ติดตามภาพรวมจำนวนแผนการสอนและคิวนิเทศของระบบ',
      'ดูแลความเรียบร้อยของข้อมูลทั้งหมดในระบบ',
    ],
  },
}

function StatCard({ label, value, accent, icon }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-800">{value}</p>
          <p className="text-xs text-slate-500 mt-1">{label}</p>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${accent}`}>
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-5 h-5">
            <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
          </svg>
        </div>
      </div>
    </div>
  )
}

const icons = {
  file: 'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z',
  clock: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  check: 'M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  edit: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125',
  calendar: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5',
  users: 'M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z',
}

export default async function DashboardPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role')
    .eq('id', user.id)
    .single()

  const role = profile?.role || 'teacher'
  const content = roleContent[role] || roleContent.teacher

  const { data: plans } = await supabase
    .from('lesson_plans')
    .select('*')
    .order('created_at', { ascending: false })

  const { data: bookings } = await supabase
    .from('bookings')
    .select('*')
    .order('created_at', { ascending: false })

  const total = plans?.length || 0
  const pending = (plans || []).filter(p => p.status === 'รอตรวจ').length
  const reviewed = (plans || []).filter(p => p.status === 'ตรวจแล้ว').length
  const needFix = (plans || []).filter(p => p.status === 'แก้ไข').length
  const bookingCount = bookings?.length || 0

  let userCount = null
  if (role === 'webmaster') {
    const admin = createAdminClient()
    const { count } = await admin.from('profiles').select('*', { count: 'exact', head: true })
    userCount = count || 0
  }

  const planLabel = role === 'teacher' ? 'แผนของฉัน' : 'แผนทั้งหมด'
  const bookingLabel = role === 'teacher' ? 'คิวนิเทศของฉัน' : 'คิวนิเทศทั้งหมด'

  const quickActions = {
    teacher: [
      { label: 'ส่งแผนการสอน', href: '/plans' },
      { label: 'จองนิเทศ', href: '/booking' },
    ],
    director: [
      { label: 'ตรวจประเมินแผน', href: '/review' },
      { label: 'ตารางนิเทศ', href: '/booking' },
    ],
    webmaster: [{ label: 'จัดการผู้ใช้งาน', href: '/admin/users' }],
  }[role] || []

  // ข้อมูลกราฟ
  const statusChart = [
    { label: 'รอตรวจ', value: pending, color: 'bg-amber-500' },
    { label: 'ตรวจแล้ว', value: reviewed, color: 'bg-emerald-500' },
    { label: 'แก้ไข', value: needFix, color: 'bg-rose-500' },
  ]
  const deptChart = DEPARTMENTS
    .map(d => ({ label: d, value: (plans || []).filter(p => p.department === d).length, color: 'bg-red-500' }))
    .filter(d => d.value > 0)

  // ข้อความสรุปสถานะแบบอ่านง่าย
  const summaryText = total === 0
    ? (role === 'teacher'
        ? 'คุณยังไม่ได้ส่งแผนการสอน เริ่มต้นส่งแผนแรกของคุณได้เลย'
        : 'ยังไม่มีแผนการสอนในระบบ')
    : `มีแผนการสอนทั้งหมด ${total} รายการ — รอตรวจ ${pending} · ตรวจแล้ว ${reviewed} · ต้องแก้ไข ${needFix} รายการ`

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div className="bg-linear-to-br from-red-800 to-red-950 text-white rounded-2xl p-5 sm:p-6 shadow-md">
        <p className="text-red-200 text-xs uppercase tracking-wider font-semibold">แผงควบคุม</p>
        <h2 className="text-lg sm:text-2xl font-bold wrap-break-word mt-1">ยินดีต้อนรับ, {profile?.full_name || user.email}</h2>
        <p className="text-red-100 text-sm mt-2 leading-relaxed max-w-3xl">{content.intro}</p>
        <div className="flex flex-wrap items-center gap-2 mt-4">
          <span className="bg-white/15 text-white text-xs font-semibold px-3 py-1.5 rounded-full">บทบาท: {roleLabels[role]}</span>
          {quickActions.map(a => (
            <Link key={a.href} href={a.href}
              className="bg-white text-red-800 hover:bg-red-50 text-xs font-bold px-4 py-1.5 rounded-full transition-colors">
              {a.label} →
            </Link>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div>
        <h3 className="font-bold text-slate-800 text-sm mb-3">ภาพรวมสถิติ</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <StatCard label={planLabel} value={total} accent="bg-red-50 text-red-600" icon={icons.file} />
          <StatCard label="รอตรวจ" value={pending} accent="bg-amber-50 text-amber-600" icon={icons.clock} />
          <StatCard label="ตรวจแล้ว" value={reviewed} accent="bg-emerald-50 text-emerald-600" icon={icons.check} />
          {role === 'webmaster' ? (
            <StatCard label="ผู้ใช้งานทั้งหมด" value={userCount} accent="bg-sky-50 text-sky-600" icon={icons.users} />
          ) : (
            <StatCard label={bookingLabel} value={bookingCount} accent="bg-sky-50 text-sky-600" icon={icons.calendar} />
          )}
        </div>
        <p className="text-sm text-slate-500 mt-3 bg-slate-100 rounded-xl px-4 py-3">{summaryText}</p>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <PlansChart title="แผนการสอนแยกตามสถานะ" data={statusChart} />
        <PlansChart title="แผนการสอนแยกตามกลุ่มสาระ" data={deptChart} />
      </div>

      {/* Recent lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">
                {role === 'director' ? 'แผนล่าสุดที่ต้องตรวจ' : 'ประวัติการส่งแผนการสอน'}
              </h3>
              <p className="text-[11px] text-slate-400">แสดง 5 รายการล่าสุด</p>
            </div>
            <Link href={role === 'director' ? '/review' : '/plans'} className="text-red-600 text-xs font-semibold hover:underline shrink-0">ดูทั้งหมด</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(plans || []).slice(0, 5).map(p => (
              <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{p.subject}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {role === 'teacher' ? p.unit : p.teacher_name} · {toThaiDate((p.created_at || '').slice(0, 10))}
                  </p>
                </div>
                <span className={`shrink-0 px-2.5 py-1 text-xs font-semibold rounded-full border ${STATUS_STYLES[p.status] || 'bg-slate-100'}`}>
                  {p.status}
                </span>
              </div>
            ))}
            {(!plans || plans.length === 0) && (
              <p className="px-5 py-8 text-center text-slate-400 text-sm">
                ยังไม่มีแผนการสอน{role === 'teacher' ? ' — ไปที่เมนู "ส่งแผนการสอน" เพื่อเริ่มต้น' : ''}
              </p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">ตารางนิเทศที่จองแล้ว</h3>
              <p className="text-[11px] text-slate-400">แสดง 5 รายการล่าสุด</p>
            </div>
            <Link href="/booking" className="text-red-600 text-xs font-semibold hover:underline shrink-0">ดูทั้งหมด</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(bookings || []).slice(0, 5).map(b => (
              <div key={b.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{b.teacher_name}</p>
                  <p className="text-xs text-slate-500 truncate">{b.day} · {b.period}</p>
                </div>
                <span className="shrink-0 text-xs text-emerald-700 font-semibold">{toThaiDate(b.booking_date)}</span>
              </div>
            ))}
            {(!bookings || bookings.length === 0) && (
              <p className="px-5 py-8 text-center text-slate-400 text-sm">ยังไม่มีคิวนิเทศ</p>
            )}
          </div>
        </div>
      </div>

      {/* Workflow guide */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 sm:p-6">
        <h3 className="font-bold text-slate-800 text-sm mb-4 flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-red-600">
            <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
          </svg>
          ขั้นตอนการทำงาน
        </h3>
        <ol className="space-y-3">
          {content.steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-red-100 text-red-700 text-xs font-bold flex items-center justify-center">{i + 1}</span>
              <p className="text-sm text-slate-600 leading-relaxed">{step}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
