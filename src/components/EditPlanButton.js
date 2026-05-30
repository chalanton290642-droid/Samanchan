'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { DEPARTMENTS, GRADES, storagePathFromUrl } from '@/lib/constants'

export default function EditPlanButton({ plan }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    department: plan.department,
    grade: plan.grade,
    subject: plan.subject,
    unit: plan.unit,
  })
  const [existingFiles, setExistingFiles] = useState(plan.files || [])
  const [newFiles, setNewFiles] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function update(field, value) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function removeExisting(idx) {
    setExistingFiles(prev => prev.filter((_, i) => i !== idx))
  }

  async function handleSave(e) {
    e.preventDefault()
    setError('')

    if (existingFiles.length === 0 && newFiles.length === 0) {
      setError('ต้องมีไฟล์แนบอย่างน้อย 1 ไฟล์')
      return
    }

    setLoading(true)
    const supabase = createClient()

    try {
      // อัปโหลดไฟล์ใหม่ (ถ้ามี)
      const uploaded = [...existingFiles]
      for (const file of newFiles) {
        const safeName = file.name.replace(/[^\w.\-]/g, '_')
        const path = `${plan.teacher_id}/${Date.now()}-${safeName}`
        const { error: upErr } = await supabase.storage.from('lesson-files').upload(path, file)
        if (upErr) throw upErr
        const { data: urlData } = supabase.storage.from('lesson-files').getPublicUrl(path)
        uploaded.push({ name: file.name, url: urlData.publicUrl, size: (file.size / (1024 * 1024)).toFixed(2) + ' MB' })
      }

      // ลบไฟล์เดิมที่ถูกเอาออกจาก Storage
      const removed = (plan.files || []).filter(f => !existingFiles.some(e => e.url === f.url))
      const removePaths = removed.map(f => storagePathFromUrl(f.url)).filter(Boolean)
      if (removePaths.length > 0) await supabase.storage.from('lesson-files').remove(removePaths)

      // อัปเดต + รีเซ็ตสถานะกลับเป็นรอตรวจ (ส่งใหม่)
      const { error: updErr } = await supabase.from('lesson_plans').update({
        department: form.department,
        grade: form.grade,
        subject: form.subject,
        unit: form.unit,
        files: uploaded,
        status: 'รอตรวจ',
        comments: '-',
      }).eq('id', plan.id)
      if (updErr) throw updErr

      setOpen(false)
      setNewFiles([])
      router.refresh()
    } catch (err) {
      setError('เกิดข้อผิดพลาด: ' + (err.message || err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="text-slate-500 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-colors" title="แก้ไข / ส่งใหม่">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
          <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-red-900 text-white p-4 flex justify-between items-center sticky top-0">
              <h3 className="font-bold text-sm">แก้ไขแผนการสอน</h3>
              <button onClick={() => setOpen(false)} className="text-red-200 hover:text-white">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="bg-amber-50 border border-amber-100 text-amber-800 text-xs px-4 py-2.5 rounded-xl">
                เมื่อบันทึก ระบบจะตั้งสถานะกลับเป็น "รอตรวจ" เพื่อส่งให้ผู้อำนวยการตรวจใหม่
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">กลุ่มสาระ</label>
                  <select required value={form.department} onChange={e => update('department', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500">
                    {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">ระดับชั้น</label>
                  <select required value={form.grade} onChange={e => update('grade', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500">
                    {GRADES.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">รายวิชา</label>
                  <input type="text" required value={form.subject} onChange={e => update('subject', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">หน่วยการเรียนรู้</label>
                  <input type="text" required value={form.unit} onChange={e => update('unit', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">ไฟล์แนบปัจจุบัน</label>
                {existingFiles.length === 0 ? (
                  <p className="text-xs text-slate-400">ไม่มีไฟล์ — กรุณาเพิ่มไฟล์ใหม่</p>
                ) : (
                  <div className="space-y-1">
                    {existingFiles.map((f, i) => (
                      <div key={i} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-1.5 text-xs">
                        <span className="truncate text-slate-600">{f.name}</span>
                        <button type="button" onClick={() => removeExisting(i)} className="text-rose-600 hover:underline shrink-0 ml-2">เอาออก</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">เพิ่มไฟล์ใหม่ (ถ้ามี)</label>
                <input type="file" multiple onChange={e => setNewFiles(Array.from(e.target.files))}
                  className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-red-50 file:text-red-700 hover:file:bg-red-100" />
              </div>

              {error && <div className="bg-rose-50 border border-rose-100 text-rose-700 text-sm px-4 py-3 rounded-xl">{error}</div>}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setOpen(false)} className="bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-xl text-sm font-bold">ยกเลิก</button>
                <button type="submit" disabled={loading} className="bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white px-4 py-2 rounded-xl text-sm font-bold">
                  {loading ? 'กำลังบันทึก...' : 'บันทึก & ส่งใหม่'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
