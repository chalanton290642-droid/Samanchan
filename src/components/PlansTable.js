'use client'

import { useState, useMemo } from 'react'
import { STATUS_STYLES, DEPARTMENTS, toThaiDate } from '@/lib/constants'
import EditPlanButton from './EditPlanButton'
import DeletePlanButton from './DeletePlanButton'
import ReviewPlanButton from './ReviewPlanButton'
import ExportButton from './ExportButton'
import FileLinks from './FileLinks'

const STATUSES = ['ทั้งหมด', 'รอตรวจ', 'ตรวจแล้ว', 'แก้ไข']

export default function PlansTable({ plans = [], mode = 'mine', userId }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ทั้งหมด')
  const [dept, setDept] = useState('ทั้งหมด')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return plans.filter(p => {
      if (status !== 'ทั้งหมด' && p.status !== status) return false
      if (dept !== 'ทั้งหมด' && p.department !== dept) return false
      if (q) {
        const hay = `${p.teacher_name} ${p.subject} ${p.unit}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [plans, search, status, dept])

  const exportRows = filtered.map(p => ({
    'วันที่ส่ง': toThaiDate((p.created_at || '').slice(0, 10)),
    'ผู้สอน': p.teacher_name,
    'วิชา': p.subject,
    'หน่วยการเรียนรู้': p.unit,
    'กลุ่มสาระ': p.department,
    'ระดับชั้น': p.grade,
    'สถานะ': p.status,
    'ข้อคิดเห็น': p.comments && p.comments !== '-' ? p.comments : '',
    'จำนวนไฟล์': (p.files || []).length,
  }))

  const isReview = mode === 'review'

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      {/* Filter bar */}
      <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative flex-1 min-w-45">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
            </svg>
          </span>
          <input
            type="text" value={search} onChange={e => setSearch(e.target.value)}
            placeholder={isReview ? 'ค้นหาครู / วิชา / หน่วย' : 'ค้นหาวิชา / หน่วย'}
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>
        <select value={status} onChange={e => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500">
          {STATUSES.map(s => <option key={s} value={s}>{s === 'ทั้งหมด' ? 'สถานะ: ทั้งหมด' : s}</option>)}
        </select>
        <select value={dept} onChange={e => setDept(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500 max-w-45">
          <option value="ทั้งหมด">กลุ่มสาระ: ทั้งหมด</option>
          {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        <ExportButton rows={exportRows} filename={isReview ? 'แผนการสอนทั้งหมด' : 'แผนการสอนของฉัน'} />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm min-w-180">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            <tr>
              <th className="px-5 sm:px-6 py-3">{isReview ? 'ผู้สอน / วิชา' : 'วิชา / หน่วย'}</th>
              <th className="px-5 sm:px-6 py-3">กลุ่มสาระ / ชั้น</th>
              <th className="px-5 sm:px-6 py-3">ไฟล์แนบ</th>
              <th className="px-5 sm:px-6 py-3">สถานะ</th>
              {!isReview && <th className="px-5 sm:px-6 py-3">ความเห็น / ไฟล์กลับ</th>}
              <th className="px-5 sm:px-6 py-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map(plan => (
              <tr key={plan.id} className="hover:bg-slate-50/80 align-top">
                <td className="px-5 sm:px-6 py-4">
                  <div className="font-medium text-slate-800">{isReview ? plan.teacher_name : plan.subject}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{isReview ? `${plan.subject} — ${plan.unit}` : plan.unit}</div>
                </td>
                <td className="px-5 sm:px-6 py-4">
                  <div className="text-slate-700">{plan.department}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{plan.grade}</div>
                </td>
                <td className="px-5 sm:px-6 py-4">
                  <FileLinks files={plan.files} />
                </td>
                <td className="px-5 sm:px-6 py-4">
                  <span className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-full border ${STATUS_STYLES[plan.status] || 'bg-slate-100'}`}>
                    {plan.status}
                  </span>
                  {isReview && plan.director_file && (
                    <div className="text-[10px] text-emerald-600 font-semibold mt-1">มีไฟล์ลงนามแล้ว</div>
                  )}
                </td>
                {!isReview && (
                  <td className="px-5 sm:px-6 py-4">
                    <p className="text-xs text-slate-600 italic max-w-50 mb-1">{plan.comments && plan.comments !== '-' ? `"${plan.comments}"` : '-'}</p>
                    {plan.director_file && <FileLinks files={[plan.director_file]} variant="director" />}
                  </td>
                )}
                <td className="px-5 sm:px-6 py-4">
                  <div className="flex items-center justify-end gap-1">
                    {isReview ? (
                      <ReviewPlanButton plan={plan} reviewerId={userId} />
                    ) : (
                      <>
                        <EditPlanButton plan={plan} />
                        <DeletePlanButton planId={plan.id} files={plan.files} directorFile={plan.director_file} />
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={isReview ? 5 : 6} className="px-6 py-8 text-center text-slate-400">
                  {plans.length === 0 ? 'ยังไม่มีแผนการสอน' : 'ไม่พบรายการที่ตรงกับเงื่อนไข'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
