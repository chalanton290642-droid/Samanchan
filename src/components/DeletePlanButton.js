'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { storagePathFromUrl } from '@/lib/constants'

export default function DeletePlanButton({ planId, files = [], directorFile = null }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleDelete() {
    if (!confirm('ต้องการลบแผนการสอนนี้หรือไม่? ไฟล์ที่แนบจะถูกลบด้วย')) return
    setLoading(true)
    const supabase = createClient()

    // ลบไฟล์ใน Storage ก่อน
    const paths = [...(files || []), directorFile]
      .filter(Boolean)
      .map(f => storagePathFromUrl(f.url))
      .filter(Boolean)
    if (paths.length > 0) {
      await supabase.storage.from('lesson-files').remove(paths)
    }

    await supabase.from('lesson_plans').delete().eq('id', planId)
    setLoading(false)
    router.refresh()
  }

  return (
    <button
      onClick={handleDelete}
      disabled={loading}
      className="text-rose-600 hover:text-rose-900 hover:bg-rose-50 p-1.5 rounded-lg transition-colors disabled:opacity-50"
      title="ลบแผนการสอน"
    >
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
        <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
      </svg>
    </button>
  )
}
