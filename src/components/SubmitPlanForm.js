'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { DEPARTMENTS, GRADES } from '@/lib/constants'

export default function SubmitPlanForm({ teacherId, teacherName }) {
  const router = useRouter()
  const [form, setForm] = useState({
    teacher_name: teacherName || '',
    department: '',
    grade: '',
    subject: '',
    unit: '',
  })
  const [files, setFiles] = useState([])
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(false)

  function update(field, value) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setMessage(null)

    if (files.length === 0) {
      setMessage({ type: 'error', text: 'กรุณาแนบไฟล์แผนการสอนอย่างน้อย 1 ไฟล์' })
      return
    }

    setLoading(true)
    const supabase = createClient()

    try {
      // อัปโหลดไฟล์ทั้งหมดเข้า Storage
      const uploaded = []
      for (const file of files) {
        const safeName = file.name.replace(/[^\w.\-]/g, '_')
        const path = `${teacherId}/${Date.now()}-${safeName}`
        const { error: upErr } = await supabase.storage
          .from('lesson-files')
          .upload(path, file)
        if (upErr) throw upErr

        const { data: urlData } = supabase.storage
          .from('lesson-files')
          .getPublicUrl(path)

        uploaded.push({
          name: file.name,
          url: urlData.publicUrl,
          size: (file.size / (1024 * 1024)).toFixed(2) + ' MB',
        })
      }

      // บันทึกแผนการสอน
      const { error: insErr } = await supabase.from('lesson_plans').insert({
        teacher_id: teacherId,
        teacher_name: form.teacher_name,
        department: form.department,
        grade: form.grade,
        subject: form.subject,
        unit: form.unit,
        files: uploaded,
      })
      if (insErr) throw insErr

      setMessage({ type: 'success', text: 'ส่งแผนการสอนสำเร็จแล้ว' })
      setForm({ teacher_name: teacherName || '', department: '', grade: '', subject: '', unit: '' })
      setFiles([])
      e.target.reset()
      router.refresh()
    } catch (err) {
      setMessage({ type: 'error', text: 'เกิดข้อผิดพลาด: ' + (err.message || err) })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 sm:p-6">
      <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-red-600">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v6m3-3H9m12 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
        </svg>
        แบบฟอร์มส่งแผนการสอน
      </h3>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">ชื่อ - นามสกุล ผู้สอน</label>
          <div className="relative">
            <input
              type="text" readOnly value={form.teacher_name}
              className="w-full rounded-xl border border-slate-200 bg-slate-100 text-slate-600 px-4 py-2.5 pr-10 text-sm cursor-not-allowed focus:outline-none"
            />
            <span className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
              </svg>
            </span>
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">กลุ่มสาระการเรียนรู้</label>
          <select
            required value={form.department}
            onChange={e => update('department', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            <option value="" disabled>-- เลือกกลุ่มสาระ --</option>
            {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">ระดับชั้น</label>
          <select
            required value={form.grade}
            onChange={e => update('grade', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            <option value="" disabled>-- เลือกระดับชั้น --</option>
            {GRADES.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">รายวิชา</label>
          <input
            type="text" required value={form.subject}
            onChange={e => update('subject', e.target.value)}
            placeholder="เช่น วิทยาการคำนวณ"
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">หน่วยการเรียนรู้</label>
          <input
            type="text" required value={form.unit}
            onChange={e => update('unit', e.target.value)}
            placeholder="เช่น หน่วยที่ 3: ระบบเทคโนโลยีสารสนเทศ"
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">แนบไฟล์แผนการสอน (อย่างน้อย 1 ไฟล์)</label>
          <input
            type="file" multiple required
            onChange={e => setFiles(Array.from(e.target.files))}
            className="w-full text-sm text-slate-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-red-50 file:text-red-700 hover:file:bg-red-100 border border-slate-200 rounded-xl"
          />
          {files.length > 0 && (
            <p className="text-xs text-slate-500 mt-2">เลือกแล้ว {files.length} ไฟล์: {files.map(f => f.name).join(', ')}</p>
          )}
        </div>

        {message && (
          <div className={`md:col-span-2 text-sm px-4 py-3 rounded-xl ${
            message.type === 'success'
              ? 'bg-emerald-50 border border-emerald-100 text-emerald-700'
              : 'bg-rose-50 border border-rose-100 text-rose-700'
          }`}>
            {message.text}
          </div>
        )}

        <div className="md:col-span-2 flex justify-end">
          <button
            type="submit" disabled={loading}
            className="bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-bold text-sm px-6 py-3 rounded-xl transition-colors"
          >
            {loading ? 'กำลังส่ง...' : 'ส่งแผนการสอน'}
          </button>
        </div>
      </form>
    </div>
  )
}
