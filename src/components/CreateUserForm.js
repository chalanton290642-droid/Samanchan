'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function CreateUserForm() {
  const router = useRouter()
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'teacher',
  })
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(false)

  function update(field, value) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setMessage(null)
    setLoading(true)

    const res = await fetch('/api/admin/create-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await res.json()

    if (!res.ok) {
      setMessage({ type: 'error', text: data.error || 'เกิดข้อผิดพลาด' })
      setLoading(false)
      return
    }

    setMessage({ type: 'success', text: `สร้างผู้ใช้งาน "${form.full_name}" สำเร็จ` })
    setForm({ full_name: '', email: '', password: '', role: 'teacher' })
    setLoading(false)
    router.refresh()
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
      <h2 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-red-600">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0ZM4 19.235v-.11a6.375 6.375 0 0 1 12.75 0v.109A12.318 12.318 0 0 1 10.374 21c-2.331 0-4.512-.645-6.374-1.766Z" />
        </svg>
        เพิ่มผู้ใช้งานใหม่
      </h2>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">ชื่อ - นามสกุล</label>
          <input
            type="text"
            required
            value={form.full_name}
            onChange={e => update('full_name', e.target.value)}
            placeholder="เช่น ครูสมชาย ตั้งใจสอน"
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">บทบาท</label>
          <select
            value={form.role}
            onChange={e => update('role', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            <option value="teacher">ครูผู้สอน</option>
            <option value="director">ผู้อำนวยการ</option>
            <option value="webmaster">ผู้ดูแลระบบ</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">อีเมล</label>
          <input
            type="email"
            required
            value={form.email}
            onChange={e => update('email', e.target.value)}
            placeholder="email@example.com"
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">รหัสผ่าน</label>
          <input
            type="text"
            required
            minLength={6}
            value={form.password}
            onChange={e => update('password', e.target.value)}
            placeholder="อย่างน้อย 6 ตัวอักษร"
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          />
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
            type="submit"
            disabled={loading}
            className="bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-bold text-sm px-6 py-3 rounded-xl transition-colors"
          >
            {loading ? 'กำลังสร้าง...' : 'สร้างผู้ใช้งาน'}
          </button>
        </div>
      </form>
    </div>
  )
}
