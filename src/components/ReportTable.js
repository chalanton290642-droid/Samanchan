'use client'

import { useState, useMemo } from 'react'
import ExportButton from './ExportButton'

export default function ReportTable({ rows = [] }) {
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(r => r.name.toLowerCase().includes(q))
  }, [rows, search])

  const exportRows = filtered.map(r => ({
    'ครูผู้สอน': r.name,
    'แผนทั้งหมด': r.total,
    'รอตรวจ': r.pending,
    'ตรวจแล้ว': r.reviewed,
    'แก้ไข': r.needFix,
    'คิวนิเทศ': r.bookings,
    'สถานะ': r.total > 0 ? 'ส่งแล้ว' : 'ยังไม่ส่ง',
  }))

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-45">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
            </svg>
          </span>
          <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="ค้นหาชื่อครู"
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
        </div>
        <ExportButton rows={exportRows} filename="รายงานการส่งแผนรายครู" />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm min-w-180">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            <tr>
              <th className="px-5 sm:px-6 py-3">ครูผู้สอน</th>
              <th className="px-4 py-3 text-center">แผนทั้งหมด</th>
              <th className="px-4 py-3 text-center">รอตรวจ</th>
              <th className="px-4 py-3 text-center">ตรวจแล้ว</th>
              <th className="px-4 py-3 text-center">แก้ไข</th>
              <th className="px-4 py-3 text-center">คิวนิเทศ</th>
              <th className="px-5 sm:px-6 py-3">สถานะ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map(r => (
              <tr key={r.id} className="hover:bg-slate-50/80">
                <td className="px-5 sm:px-6 py-4 font-medium text-slate-800">{r.name}</td>
                <td className="px-4 py-4 text-center font-semibold text-slate-700">{r.total}</td>
                <td className="px-4 py-4 text-center text-amber-600 font-semibold">{r.pending}</td>
                <td className="px-4 py-4 text-center text-emerald-600 font-semibold">{r.reviewed}</td>
                <td className="px-4 py-4 text-center text-rose-600 font-semibold">{r.needFix}</td>
                <td className="px-4 py-4 text-center text-sky-600 font-semibold">{r.bookings}</td>
                <td className="px-5 sm:px-6 py-4">
                  {r.total > 0 ? (
                    <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full border bg-emerald-100 text-emerald-800 border-emerald-200">ส่งแล้ว</span>
                  ) : (
                    <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full border bg-slate-100 text-slate-500 border-slate-200">ยังไม่ส่ง</span>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="px-6 py-8 text-center text-slate-400">ไม่พบรายการ</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
