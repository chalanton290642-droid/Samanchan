'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'

export default function ReviewPlanButton({ plan, reviewerId }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState(plan.status || 'ตรวจแล้ว')
  const [comments, setComments] = useState(plan.comments && plan.comments !== '-' ? plan.comments : '')
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSave(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const supabase = createClient()

    try {
      let directorFile = plan.director_file || null

      if (file) {
        const safeName = file.name.replace(/[^\w.\-]/g, '_')
        const path = `director/${reviewerId}/${Date.now()}-${safeName}`
        const { error: upErr } = await supabase.storage.from('lesson-files').upload(path, file)
        if (upErr) throw upErr
        const { data: urlData } = supabase.storage.from('lesson-files').getPublicUrl(path)
        directorFile = { name: file.name, url: urlData.publicUrl }
      }

      const { error: updErr } = await supabase
        .from('lesson_plans')
        .update({ status, comments: comments || '-', director_file: directorFile })
        .eq('id', plan.id)
      if (updErr) throw updErr

      setOpen(false)
      router.refresh()
    } catch (err) {
      setError('เกิดข้อผิดพลาด: ' + (err.message || err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3.5 h-3.5">
          <path strokeLinecap="round" strokeLinejoin="round" d="m9 12.75 3 3 4.5-4.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
        </svg>
        ตรวจประเมิน
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-red-900 text-white p-4 flex justify-between items-center sticky top-0">
              <h3 className="font-bold text-sm">ตรวจประเมิน: {plan.subject}</h3>
              <button onClick={() => setOpen(false)} className="text-red-200 hover:text-white">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 text-left">
              <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-600">
                <p><strong>ผู้สอน:</strong> {plan.teacher_name}</p>
                <p><strong>หน่วย:</strong> {plan.unit}</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {(plan.files || []).map((f, i) => (
                    <a key={i} href={f.url} target="_blank" rel="noreferrer" className="text-red-600 hover:underline font-semibold">{f.name}</a>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">ผลการตรวจ</label>
                <div className="grid grid-cols-3 gap-2">
                  {['ตรวจแล้ว', 'แก้ไข', 'รอตรวจ'].map(s => (
                    <label key={s} className={`border-2 rounded-xl p-2.5 flex items-center justify-center gap-1.5 cursor-pointer text-xs font-bold ${
                      status === s ? 'border-red-500 bg-red-50 text-red-800' : 'border-slate-100 text-slate-600'
                    }`}>
                      <input type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)} className="sr-only" />
                      {s}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">ข้อคิดเห็น / คำแนะนำ</label>
                <textarea
                  value={comments} onChange={e => setComments(e.target.value)} rows={3} required
                  placeholder="ระบุคำติชมหรือคำแนะนำ..."
                  className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">แนบไฟล์ลงนามกลับ (ถ้ามี)</label>
                <input
                  type="file" onChange={e => setFile(e.target.files[0] || null)}
                  className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-red-50 file:text-red-700 hover:file:bg-red-100"
                />
                {plan.director_file && !file && (
                  <p className="text-xs text-emerald-600 mt-1">ไฟล์เดิม: {plan.director_file.name}</p>
                )}
              </div>

              {error && <div className="bg-rose-50 border border-rose-100 text-rose-700 text-sm px-4 py-3 rounded-xl">{error}</div>}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setOpen(false)} className="bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-xl text-sm font-bold">ยกเลิก</button>
                <button type="submit" disabled={loading} className="bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white px-4 py-2 rounded-xl text-sm font-bold">
                  {loading ? 'กำลังบันทึก...' : 'บันทึกผล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
