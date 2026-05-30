import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'

export async function POST(request) {
  // ตรวจสอบว่าผู้เรียกล็อกอินอยู่ และเป็น webmaster เท่านั้น
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบ' }, { status: 401 })
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'webmaster') {
    return NextResponse.json({ error: 'ไม่มีสิทธิ์สร้างผู้ใช้งาน' }, { status: 403 })
  }

  const { email, password, full_name, role } = await request.json()

  if (!email || !password || !full_name || !role) {
    return NextResponse.json({ error: 'กรุณากรอกข้อมูลให้ครบถ้วน' }, { status: 400 })
  }

  if (!['teacher', 'director', 'webmaster'].includes(role)) {
    return NextResponse.json({ error: 'บทบาทไม่ถูกต้อง' }, { status: 400 })
  }

  // สร้าง user ผ่าน admin API — trigger handle_new_user จะสร้าง profile ให้อัตโนมัติ
  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, role },
  })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ user: data.user })
}
