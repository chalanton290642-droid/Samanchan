'use client'

import { useState } from 'react'

function fileType(name = '') {
  const ext = name.split('.').pop().toLowerCase()
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return 'image'
  if (ext === 'pdf') return 'pdf'
  return 'other'
}

export default function FileLinks({ files = [], variant = 'default' }) {
  const [active, setActive] = useState(null)

  if (!files || files.length === 0) return <span className="text-slate-400 text-xs">-</span>

  const linkClass = variant === 'director'
    ? 'text-emerald-600 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-100'
    : 'text-red-600 hover:text-red-800 bg-red-50/60 hover:bg-red-100 border border-red-100'

  return (
    <>
      <div className="flex flex-col gap-1 items-start">
        {files.map((f, i) => (
          <button key={i} onClick={() => setActive(f)}
            className={`text-xs font-semibold inline-flex items-center gap-1 px-2 py-1 rounded-md truncate max-w-45 transition-colors ${linkClass}`}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3.5 h-3.5 shrink-0">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            </svg>
            <span className="truncate">{f.name}</span>
          </button>
        ))}
      </div>

      {active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70" onClick={() => setActive(null)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="bg-slate-900 text-white p-4 flex justify-between items-center gap-3">
              <span className="font-bold text-sm truncate">{active.name}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a href={active.url} target="_blank" rel="noreferrer" className="text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg">เปิดแท็บใหม่</a>
                <button onClick={() => setActive(null)} className="text-slate-300 hover:text-white">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 flex items-center justify-center p-2">
              {fileType(active.name) === 'image' ? (
                <img src={active.url} alt={active.name} className="max-w-full max-h-[75vh] object-contain rounded" />
              ) : fileType(active.name) === 'pdf' ? (
                <iframe src={active.url} title={active.name} className="w-full h-[75vh] rounded bg-white" />
              ) : (
                <div className="text-center p-10">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-14 h-14 mx-auto text-slate-300 mb-3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                  </svg>
                  <p className="text-slate-500 text-sm mb-3">ไฟล์ประเภทนี้ดูตัวอย่างในระบบไม่ได้</p>
                  <a href={active.url} target="_blank" rel="noreferrer" className="inline-block bg-red-600 hover:bg-red-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl">ดาวน์โหลด / เปิดไฟล์</a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
