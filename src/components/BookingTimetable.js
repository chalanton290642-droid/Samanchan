'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { DAYS, PERIODS, toThaiDate } from '@/lib/constants'

function parseYMD(s) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
function fmtYMD(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
function startOfWeek(date) {
  const x = new Date(date)
  const day = x.getDay()
  const diff = day === 0 ? -6 : 1 - day
  x.setDate(x.getDate() + diff)
  return x
}
function addDays(date, n) {
  const x = new Date(date)
  x.setDate(x.getDate() + n)
  return x
}

export default function BookingTimetable({ initialBookings, userId, teacherName, canBook, canCancelAny, today }) {
  const router = useRouter()
  const [bookings, setBookings] = useState(initialBookings || [])
  const [weekStart, setWeekStart] = useState(() => startOfWeek(parseYMD(today)))
  const [selected, setSelected] = useState(null)
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(false)

  const weekDays = useMemo(() =>
    DAYS.map((dayName, i) => {
      const date = addDays(weekStart, i)
      return { dayName, dateStr: fmtYMD(date), short: `${date.getDate()}/${date.getMonth() + 1}` }
    }), [weekStart])

  const findBooking = (dateStr, period) => bookings.find(b => b.booking_date === dateStr && b.period === period)

  function selectCell(dateStr, dayName, period) {
    if (!canBook || dateStr < today) return
    setSelected({ date: dateStr, day: dayName, period })
    setMessage(null)
  }

  async function handleConfirm() {
    if (!selected) return
    setLoading(true)
    setMessage(null)
    const supabase = createClient()
    const { data, error } = await supabase.from('bookings').insert({
      teacher_id: userId,
      teacher_name: teacherName,
      day: selected.day,
      period: selected.period,
      booking_date: selected.date,
    }).select().single()
    setLoading(false)

    if (error) {
      setMessage({ type: 'error', text: error.code === '23505' ? 'คาบนี้ในวันที่เลือกถูกจองแล้ว' : 'เกิดข้อผิดพลาด: ' + error.message })
      return
    }
    setBookings(prev => [...prev, data])
    setSelected(null)
    setMessage({ type: 'success', text: 'จองคิวนิเทศสำเร็จแล้ว' })
    router.refresh()
  }

  async function cancelBooking(id) {
    if (!confirm('ต้องการยกเลิกการจองนี้หรือไม่?')) return
    const supabase = createClient()
    const { error } = await supabase.from('bookings').delete().eq('id', id)
    if (!error) {
      setBookings(prev => prev.filter(b => b.id !== id))
      router.refresh()
    }
  }

  function renderCell(dateStr, dayName, period) {
    const booked = findBooking(dateStr, period)
    const isSelected = selected && selected.date === dateStr && selected.period === period
    const isPast = dateStr < today

    if (booked) {
      const canCancel = booked.teacher_id === userId || canCancelAny
      return (
        <td key={period} className="border border-slate-200 bg-slate-200 text-slate-600 p-2 align-top">
          <div className="text-[10px] font-bold line-clamp-1">{booked.teacher_name}</div>
          {canCancel && <button onClick={() => cancelBooking(booked.id)} className="text-[9px] text-rose-600 hover:underline mt-0.5">ยกเลิก</button>}
        </td>
      )
    }
    if (isSelected) {
      return <td key={period} className="border border-slate-200 bg-red-500 text-white p-2 font-bold text-[10px]">กำลังเลือก</td>
    }
    if (isPast) {
      return <td key={period} className="border border-slate-200 bg-slate-50 text-slate-300 p-2 text-[10px]">—</td>
    }
    return (
      <td key={period} onClick={() => selectCell(dateStr, dayName, period)}
        className={`border border-slate-200 bg-white p-2 text-[10px] text-slate-400 ${canBook ? 'cursor-pointer hover:bg-red-50 hover:text-red-600' : ''}`}>
        ว่าง
      </td>
    )
  }

  const weekLabel = `${toThaiDate(weekDays[0].dateStr)} - ${toThaiDate(weekDays[4].dateStr)}`

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 sm:p-6">
        {/* Week navigation */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <button onClick={() => setWeekStart(addDays(weekStart, -7))}
            className="bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold px-3 py-2 rounded-xl transition-colors">← สัปดาห์ก่อน</button>
          <div className="text-center">
            <p className="text-sm font-bold text-slate-800">{weekLabel}</p>
            <button onClick={() => setWeekStart(startOfWeek(parseYMD(today)))} className="text-[11px] text-red-600 hover:underline">กลับสัปดาห์นี้</button>
          </div>
          <button onClick={() => setWeekStart(addDays(weekStart, 7))}
            className="bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold px-3 py-2 rounded-xl transition-colors">สัปดาห์ถัดไป →</button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500 mb-4">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-white border border-slate-200" /> ว่าง</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-500" /> กำลังเลือก</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-slate-300" /> จองแล้ว</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-slate-100 border border-slate-200" /> ผ่านมาแล้ว</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-center border-collapse min-w-180">
            <thead>
              <tr className="bg-slate-100 text-slate-700 text-xs font-bold">
                <th className="border border-slate-200 p-2">วัน / คาบ</th>
                <th className="border border-slate-200 p-2">คาบ 1<br /><span className="font-normal text-[10px]">09-10</span></th>
                <th className="border border-slate-200 p-2">คาบ 2<br /><span className="font-normal text-[10px]">10-11</span></th>
                <th className="border border-slate-200 p-2">คาบ 3<br /><span className="font-normal text-[10px]">11-12</span></th>
                <th className="border border-slate-200 p-2 bg-slate-200 text-slate-500">พักเที่ยง</th>
                <th className="border border-slate-200 p-2">คาบ 4<br /><span className="font-normal text-[10px]">13-14</span></th>
                <th className="border border-slate-200 p-2">คาบ 5<br /><span className="font-normal text-[10px]">14-15</span></th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {weekDays.map(({ dayName, dateStr, short }) => (
                <tr key={dayName}>
                  <td className="border border-slate-200 p-2 font-bold text-slate-700 bg-slate-50 whitespace-nowrap">
                    {dayName}<br /><span className="font-normal text-[10px] text-slate-400">{short}</span>
                  </td>
                  {renderCell(dateStr, dayName, PERIODS[0])}
                  {renderCell(dateStr, dayName, PERIODS[1])}
                  {renderCell(dateStr, dayName, PERIODS[2])}
                  <td className="border border-slate-200 bg-slate-100 text-slate-400 text-[10px]">พักเที่ยง</td>
                  {renderCell(dateStr, dayName, PERIODS[3])}
                  {renderCell(dateStr, dayName, PERIODS[4])}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {canBook && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 sm:p-6 space-y-4">
          <h3 className="font-bold text-slate-800">ยืนยันการจองนิเทศ</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">ชื่อครูผู้ขอรับนิเทศ</label>
              <input type="text" readOnly value={teacherName}
                className="w-full rounded-xl border border-slate-200 bg-slate-100 text-slate-600 px-3 py-2.5 text-sm cursor-not-allowed" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">วัน / วันที่</label>
              <input type="text" readOnly value={selected ? `${selected.day} • ${toThaiDate(selected.date)}` : ''} placeholder="คลิกเลือกคาบบนตาราง"
                className="w-full rounded-xl border border-slate-200 bg-slate-100 text-slate-600 px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">คาบ</label>
              <input type="text" readOnly value={selected?.period || ''} placeholder="คลิกเลือกคาบบนตาราง"
                className="w-full rounded-xl border border-slate-200 bg-slate-100 text-slate-600 px-3 py-2.5 text-sm" />
            </div>
          </div>

          {message && (
            <div className={`text-sm px-4 py-3 rounded-xl ${
              message.type === 'success' ? 'bg-emerald-50 border border-emerald-100 text-emerald-700' : 'bg-rose-50 border border-rose-100 text-rose-700'
            }`}>{message.text}</div>
          )}

          <div className="flex justify-end">
            <button onClick={handleConfirm} disabled={loading || !selected}
              className="bg-red-600 hover:bg-red-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm px-6 py-3 rounded-xl transition-colors">
              {loading ? 'กำลังจอง...' : 'ยืนยันการจอง'}
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 sm:p-6">
        <h3 className="font-bold text-slate-800 mb-4">คิวนิเทศที่จองแล้ว ({bookings.length})</h3>
        {bookings.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-4">ยังไม่มีคิวจองนิเทศ</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[...bookings].sort((a, b) => a.booking_date.localeCompare(b.booking_date)).map(b => (
              <div key={b.id} className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-emerald-900 truncate">{b.teacher_name}</p>
                  <p className="text-xs text-slate-600">{b.day} • {b.period}</p>
                  <p className="text-xs text-emerald-700">นัด: {toThaiDate(b.booking_date)}</p>
                </div>
                {(b.teacher_id === userId || canCancelAny) && (
                  <button onClick={() => cancelBooking(b.id)} className="text-slate-400 hover:text-rose-600 shrink-0" title="ยกเลิก">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
