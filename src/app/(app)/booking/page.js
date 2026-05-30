import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import BookingTimetable from '@/components/BookingTimetable'

export default async function BookingPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role')
    .eq('id', user.id)
    .single()

  const { data: bookings } = await supabase
    .from('bookings')
    .select('*')
    .order('created_at', { ascending: false })

  const role = profile?.role || 'teacher'
  const canBook = role === 'teacher' || role === 'webmaster'
  const canCancelAny = role === 'director' || role === 'webmaster'

  // วันที่ปัจจุบัน (เขตเวลาไทย) ส่งให้ client ใช้คำนวณสัปดาห์ — กัน hydration mismatch
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-800">จองการนิเทศการสอน</h2>
        <p className="text-slate-500 text-sm">
          {canBook
            ? 'คลิกเลือกคาบบนตารางที่ต้องการให้ผู้อำนวยการเข้านิเทศ'
            : 'ตารางคิวนิเทศการสอนของครูแต่ละท่าน'}
        </p>
      </div>

      <BookingTimetable
        initialBookings={bookings || []}
        userId={user.id}
        teacherName={profile?.full_name || ''}
        canBook={canBook}
        canCancelAny={canCancelAny}
        today={today}
      />
    </div>
  )
}
