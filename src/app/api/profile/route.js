import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'

export async function POST(request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบ' }, { status: 401 })

  const { full_name, password } = await request.json()

  if (password && password.length < 6) {
    return NextResponse.json({ error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' }, { status: 400 })
  }
  if (!full_name && !password) {
    return NextResponse.json({ error: 'ไม่มีข้อมูลที่จะบันทึก' }, { status: 400 })
  }

  const admin = createAdminClient()

  // อัปเดตชื่อใน profiles (role คงเดิม — ผู้ใช้แก้ role ตัวเองไม่ได้)
  if (full_name) {
    const { error } = await admin.from('profiles').update({ full_name }).eq('id', user.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  }

  // อัปเดต auth (รหัสผ่าน + metadata ชื่อ)
  const authUpdate = {}
  if (password) authUpdate.password = password
  if (full_name) authUpdate.user_metadata = { full_name }
  if (Object.keys(authUpdate).length > 0) {
    const { error } = await admin.auth.admin.updateUserById(user.id, authUpdate)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ ok: true })
}
