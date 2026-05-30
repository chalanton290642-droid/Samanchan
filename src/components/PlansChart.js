// กราฟแท่งแนวนอนแบบ CSS (ไม่ต้องใช้ไลบรารีภายนอก)
export default function PlansChart({ title, data }) {
  const max = Math.max(1, ...data.map(d => d.value))
  const totalAll = data.reduce((s, d) => s + d.value, 0)

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 sm:p-6">
      <h3 className="font-bold text-slate-800 text-sm mb-4">{title}</h3>
      {totalAll === 0 ? (
        <p className="text-slate-400 text-sm text-center py-6">ยังไม่มีข้อมูล</p>
      ) : (
        <div className="space-y-3">
          {data.map(d => (
            <div key={d.label}>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-600 truncate pr-2">{d.label}</span>
                <span className="text-slate-400 font-semibold shrink-0">{d.value}</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${d.color || 'bg-red-500'}`} style={{ width: `${(d.value / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
