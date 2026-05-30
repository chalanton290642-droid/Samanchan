import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'

export async function POST(request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบ' }, { status: 401 })

  const { data: me } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (me?.role !== 'webmaster') {
    return NextResponse.json({ error: 'ไม่มีสิทธิ์แก้ไขผู้ใช้งาน' }, { status: 403 })
  }

  const { userId, full_name, role, password } = await request.json()
  if (!userId) return NextResponse.json({ error: 'ไม่พบผู้ใช้งาน' }, { status: 400 })
  if (role && !['teacher', 'director', 'webmaster'].includes(role)) {
    return NextResponse.json({ error: 'บทบาทไม่ถูกต้อง' }, { status: 400 })
  }

  const admin = createAdminClient()

  // อัปเดตข้อมูล auth (รหัสผ่าน + metadata)
  const authUpdate = { user_metadata: {} }
  if (full_name) authUpdate.user_metadata.full_name = full_name
  if (role) authUpdate.user_metadata.role = role
  if (password) authUpdate.password = password

  if (password || full_name || role) {
    const { error: authErr } = await admin.auth.admin.updateUserById(userId, authUpdate)
    if (authErr) return NextResponse.json({ error: authErr.message }, { status: 400 })
  }

  // อัปเดตตาราง profiles
  const profileUpdate = {}
  if (full_name) profileUpdate.full_name = full_name
  if (role) profileUpdate.role = role
  if (Object.keys(profileUpdate).length > 0) {
    const { error: pErr } = await admin.from('profiles').update(profileUpdate).eq('id', userId)
    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 })
  }

  return NextResponse.json({ ok: true })
}
