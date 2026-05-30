'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const roleLabels = {
  webmaster: 'ผู้ดูแลระบบ',
  director: 'ผู้อำนวยการ',
  teacher: 'ครูผู้สอน',
}

export default function ProfileForm({ email, fullName, role }) {
  const router = useRouter()
  const [name, setName] = useState(fullName || '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setMessage(null)

    if (password && password !== confirm) {
      setMessage({ type: 'error', text: 'รหัสผ่านใหม่และยืนยันไม่ตรงกัน' })
      return
    }

    const body = {}
    if (name && name !== fullName) body.full_name = name
    if (password) body.password = password

    if (Object.keys(body).length === 0) {
      setMessage({ type: 'error', text: 'ไม่มีการเปลี่ยนแปลง' })
      return
    }

    setLoading(true)
    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    setLoading(false)

    if (!res.ok) { setMessage({ type: 'error', text: data.error || 'เกิดข้อผิดพลาด' }); return }
    setMessage({ type: 'success', text: 'บันทึกข้อมูลโปรไฟล์สำเร็จ' })
    setPassword('')
    setConfirm('')
    router.refresh()
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 sm:p-6 max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">อีเมล</label>
          <input type="text" readOnly value={email}
            className="w-full rounded-xl border border-slate-200 bg-slate-100 text-slate-500 px-4 py-2.5 text-sm cursor-not-allowed" />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">บทบาท</label>
          <input type="text" readOnly value={roleLabels[role] || role}
            className="w-full rounded-xl border border-slate-200 bg-slate-100 text-slate-500 px-4 py-2.5 text-sm cursor-not-allowed" />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">ชื่อ - นามสกุล</label>
          <input type="text" required value={name} onChange={e => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
        </div>

        <div className="border-t border-slate-100 pt-4">
          <p className="text-sm font-bold text-slate-700 mb-2">เปลี่ยนรหัสผ่าน (เว้นว่างถ้าไม่เปลี่ยน)</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">รหัสผ่านใหม่</label>
              <input type="password" minLength={6} value={password} onChange={e => setPassword(e.target.value)}
                placeholder="อย่างน้อย 6 ตัวอักษร"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">ยืนยันรหัสผ่านใหม่</label>
              <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)}
                placeholder="กรอกซ้ำอีกครั้ง"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>
        </div>

        {message && (
          <div className={`text-sm px-4 py-3 rounded-xl ${
            message.type === 'success' ? 'bg-emerald-50 border border-emerald-100 text-emerald-700' : 'bg-rose-50 border border-rose-100 text-rose-700'
          }`}>{message.text}</div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={loading}
            className="bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-bold text-sm px-6 py-3 rounded-xl transition-colors">
            {loading ? 'กำลังบันทึก...' : 'บันทึกโปรไฟล์'}
          </button>
        </div>
      </form>
    </div>
  )
}
