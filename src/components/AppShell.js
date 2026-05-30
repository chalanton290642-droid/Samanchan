'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import LogoutButton from './LogoutButton'

const roleLabels = {
  webmaster: 'ผู้ดูแลระบบ',
  director: 'ผู้อำนวยการ',
  teacher: 'ครูผู้สอน',
}

// ไอคอน SVG (stroke style)
const icons = {
  dashboard: 'M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z',
  file: 'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z',
  calendar: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5',
  clipboard: 'M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25Z',
  users: 'M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z',
  chart: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z',
  user: 'M17.982 18.725A7.488 7.488 0 0 0 12 15.75a7.488 7.488 0 0 0-5.982 2.975m11.963 0a9 9 0 1 0-11.963 0m11.963 0A8.966 8.966 0 0 1 12 21a8.966 8.966 0 0 1-5.982-2.275M15 9.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
}

const menusByRole = {
  teacher: [
    { label: 'แผงควบคุม', href: '/dashboard', icon: 'dashboard' },
    { label: 'ส่งแผนการสอน', href: '/plans', icon: 'file' },
    { label: 'จองนิเทศ', href: '/booking', icon: 'calendar' },
    { label: 'โปรไฟล์', href: '/profile', icon: 'user' },
  ],
  director: [
    { label: 'แผงควบคุม', href: '/dashboard', icon: 'dashboard' },
    { label: 'ตรวจประเมินแผน', href: '/review', icon: 'clipboard' },
    { label: 'รายงานรายครู', href: '/reports', icon: 'chart' },
    { label: 'ตารางนิเทศ', href: '/booking', icon: 'calendar' },
    { label: 'โปรไฟล์', href: '/profile', icon: 'user' },
  ],
  webmaster: [
    { label: 'แผงควบคุม', href: '/dashboard', icon: 'dashboard' },
    { label: 'จัดการผู้ใช้งาน', href: '/admin/users', icon: 'users' },
    { label: 'โปรไฟล์', href: '/profile', icon: 'user' },
  ],
}

function NavIcon({ name }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 shrink-0">
      <path strokeLinecap="round" strokeLinejoin="round" d={icons[name]} />
    </svg>
  )
}

export default function AppShell({ fullName, role, badges = {}, children }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const menu = menusByRole[role] || menusByRole.teacher

  function isActive(href) {
    return pathname === href || pathname.startsWith(href + '/')
  }

  const navLinks = (
    <nav className="space-y-1">
      {menu.map(item => {
        const active = isActive(item.href)
        const badge = badges[item.href]
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
              active
                ? 'bg-red-50 text-red-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-red-600'
            }`}
          >
            <NavIcon name={item.icon} />
            <span className="flex-1">{item.label}</span>
            {badge > 0 && (
              <span className="bg-red-600 text-white text-[10px] font-bold min-w-5 h-5 px-1.5 rounded-full flex items-center justify-center">
                {badge}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Navbar */}
      <header className="bg-red-900 text-white shadow-md sticky top-0 z-40">
        <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 rounded-lg hover:bg-white/10 transition-colors"
              aria-label="เปิดเมนู"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>
            <div className="w-10 h-10 rounded-full overflow-hidden bg-white shadow-sm ring-2 ring-white/40 shrink-0">
              <Image src="/logo.png" alt="โลโก้โรงเรียน" width={40} height={40} className="w-full h-full object-cover" priority />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-sm sm:text-lg leading-tight truncate">ระบบส่งแผนการสอนและจองนิเทศ</h1>
              <p className="text-red-200 text-[10px] sm:text-xs truncate">โรงเรียนวัดราษฎร์สมานฉันท์</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold truncate max-w-40">{fullName}</p>
              <p className="text-xs text-red-200">{roleLabels[role] || 'ครูผู้สอน'}</p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar — desktop */}
        <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white min-h-[calc(100vh-64px)] p-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 px-2">เมนูการทำงาน</p>
          {navLinks}
        </aside>

        {/* Sidebar — mobile drawer */}
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
            <aside className="absolute left-0 top-0 h-full w-72 max-w-[80%] bg-white shadow-xl p-4 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-2">เมนูการทำงาน</p>
                <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100" aria-label="ปิดเมนู">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 text-slate-600">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              {navLinks}
              <div className="mt-auto pt-4 border-t border-slate-100">
                <p className="text-sm font-semibold text-slate-800 px-2">{fullName}</p>
                <p className="text-xs text-slate-400 px-2">{roleLabels[role] || 'ครูผู้สอน'}</p>
              </div>
            </aside>
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 py-6 sm:py-8">
          <div className="max-w-5xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  )
}
