export const DEPARTMENTS = [
  'วิทยาศาสตร์และเทคโนโลยี',
  'คณิตศาสตร์',
  'ภาษาไทย',
  'ภาษาต่างประเทศ',
  'สังคมศึกษา ศาสนา และวัฒนธรรม',
  'ศิลปะ',
  'การงานอาชีพ',
  'สุขศึกษาและพลศึกษา',
  'การศึกษาปฐมวัย',
]

export const GRADES = [
  'ปฐมวัย (อนุบาล 1-3)',
  'ประถมศึกษาปีที่ 1',
  'ประถมศึกษาปีที่ 2',
  'ประถมศึกษาปีที่ 3',
  'ประถมศึกษาปีที่ 4',
  'ประถมศึกษาปีที่ 5',
  'ประถมศึกษาปีที่ 6',
  'มัธยมศึกษาปีที่ 1',
  'มัธยมศึกษาปีที่ 2',
  'มัธยมศึกษาปีที่ 3',
  'มัธยมศึกษาปีที่ 4',
  'มัธยมศึกษาปีที่ 5',
  'มัธยมศึกษาปีที่ 6',
]

export const DAYS = ['วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์']

export const PERIODS = [
  'คาบ 1 (09.00-10.00)',
  'คาบ 2 (10.00-11.00)',
  'คาบ 3 (11.00-12.00)',
  'คาบ 4 (13.00-14.00)',
  'คาบ 5 (14.00-15.00)',
]

export const STATUS_STYLES = {
  'ตรวจแล้ว': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'แก้ไข': 'bg-rose-100 text-rose-800 border-rose-200',
  'รอตรวจ': 'bg-amber-100 text-amber-800 border-amber-200',
}

// ดึง path ภายใน bucket จาก public URL (เพื่อใช้ลบไฟล์)
export function storagePathFromUrl(url) {
  if (!url) return null
  const marker = '/lesson-files/'
  const i = url.indexOf(marker)
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length))
}

// แปลงวันที่ ค.ศ. (YYYY-MM-DD) เป็นรูปแบบไทย
export function toThaiDate(dateString) {
  if (!dateString) return '-'
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
  const parts = dateString.split('-')
  if (parts.length !== 3) return dateString
  const day = parseInt(parts[2], 10)
  const monthIndex = parseInt(parts[1], 10) - 1
  const year = parseInt(parts[0], 10) + 543
  return `${day} ${months[monthIndex]} ${year}`
}
