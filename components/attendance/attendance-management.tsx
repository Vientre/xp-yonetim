"use client"

import type { FormEventHandler } from "react"
import { useState } from "react"
import { Eraser, Plus, Save, Trash2, UserPlus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { BUSINESSES } from "@/lib/constants"
import type { Employee } from "./types"

interface AttendanceManagementProps {
  showEmployeePanel: boolean
  employees: Employee[]
  newEmployeeName: string
  newEmployeeBusinessId: string
  newEmployeeHourlyRate: number
  addingEmployee: boolean
  deletingEmployeeId: string | null
  bulkBusinessId: string
  bulkMonth: string
  bulkDeleting: boolean
  onNewEmployeeNameChange: (value: string) => void
  onNewEmployeeBusinessChange: (value: string) => void
  onNewEmployeeHourlyRateChange: (value: number) => void
  onAddEmployee: FormEventHandler<HTMLFormElement>
  onDeleteEmployee: (employee: Employee) => void
  onEmployeeRateUpdated: (id: string, rate: number) => void
  onBulkBusinessChange: (value: string) => void
  onBulkMonthChange: (value: string) => void
  onBulkDelete: () => void
}

export function AttendanceManagement({
  showEmployeePanel,
  employees,
  newEmployeeName,
  newEmployeeBusinessId,
  newEmployeeHourlyRate,
  addingEmployee,
  deletingEmployeeId,
  bulkBusinessId,
  bulkMonth,
  bulkDeleting,
  onNewEmployeeNameChange,
  onNewEmployeeBusinessChange,
  onNewEmployeeHourlyRateChange,
  onAddEmployee,
  onDeleteEmployee,
  onEmployeeRateUpdated,
  onBulkBusinessChange,
  onBulkMonthChange,
  onBulkDelete,
}: AttendanceManagementProps) {
  const [editingRateId, setEditingRateId] = useState<string | null>(null)
  const [editingRateVal, setEditingRateVal] = useState(0)
  const [savingRate, setSavingRate] = useState(false)

  async function saveRate(emp: Employee) {
    setSavingRate(true)
    try {
      const res = await fetch(`/api/employees/${emp.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: emp.name, businessId: emp.businessId, hourlyRate: editingRateVal, overtimeMultiplier: emp.overtimeMultiplier }),
      })
      if (!res.ok) { toast.error("Güncellenemedi"); return }
      onEmployeeRateUpdated(emp.id, editingRateVal)
      setEditingRateId(null)
      toast.success("Ücret güncellendi")
    } finally { setSavingRate(false) }
  }

  return (
    <>
      {showEmployeePanel && (
        <Card className="border-violet-200 bg-violet-50/30">
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><UserPlus className="h-4 w-4 text-violet-600" />Personel Yönetimi</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={onAddEmployee} className="flex flex-wrap gap-2">
              <Input placeholder="Personel adı" value={newEmployeeName} onChange={(event) => onNewEmployeeNameChange(event.target.value)} className="min-w-[150px] flex-1 bg-white" />
              <Select value={newEmployeeBusinessId} onValueChange={onNewEmployeeBusinessChange}>
                <SelectTrigger className="w-40 bg-white"><SelectValue /></SelectTrigger>
                <SelectContent>{BUSINESSES.map((business) => <SelectItem key={business.id} value={business.id}>{business.name}</SelectItem>)}</SelectContent>
              </Select>
              <Input type="number" min="0" step="0.01" placeholder="₺/saat" value={newEmployeeHourlyRate || ""} onChange={(e) => onNewEmployeeHourlyRateChange(parseFloat(e.target.value) || 0)} className="w-24 bg-white" />
              <Button type="submit" disabled={addingEmployee} size="sm" className="gap-1"><Plus className="h-4 w-4" />{addingEmployee ? "Ekleniyor..." : "Ekle"}</Button>
            </form>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {BUSINESSES.map((business) => {
                const businessEmployees = employees.filter((employee) => employee.businessId === business.id)
                return <div key={business.id} className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="mb-2 text-xs font-semibold text-slate-600">{business.name}</p>
                  {businessEmployees.length === 0 ? <p className="text-xs italic text-slate-400">Personel yok</p> : (
                    <ul className="space-y-1.5">{businessEmployees.map((employee) => (
                      <li key={employee.id} className="flex items-center gap-1">
                        <span className="text-xs text-slate-700 flex-1 truncate">{employee.name}</span>
                        {editingRateId === employee.id ? (
                          <div className="flex items-center gap-1">
                            <Input type="number" min="0" step="0.01" autoFocus value={editingRateVal || ""} onChange={(e) => setEditingRateVal(parseFloat(e.target.value) || 0)}
                              className="w-20 h-6 text-xs text-right bg-white px-1"
                              onKeyDown={(e) => { if (e.key === "Enter") void saveRate(employee); if (e.key === "Escape") setEditingRateId(null) }} />
                            <button type="button" onClick={() => void saveRate(employee)} disabled={savingRate} className="p-0.5 text-green-600 hover:text-green-700"><Save className="h-3 w-3" /></button>
                            <button type="button" onClick={() => setEditingRateId(null)} className="p-0.5 text-slate-400 hover:text-slate-600"><X className="h-3 w-3" /></button>
                          </div>
                        ) : (
                          <button type="button" onClick={() => { setEditingRateId(employee.id); setEditingRateVal(employee.hourlyRate) }}
                            className="text-xs text-slate-400 hover:text-violet-600 min-w-[44px] text-right transition-colors" title="Ücret düzenle">
                            {employee.hourlyRate > 0 ? `₺${employee.hourlyRate}` : "₺—"}
                          </button>
                        )}
                        <button type="button" onClick={() => onDeleteEmployee(employee)} disabled={deletingEmployeeId === employee.id} className="rounded p-0.5 text-slate-300 transition-colors hover:text-red-500"><X className="h-3.5 w-3.5" /></button>
                      </li>
                    ))}</ul>
                  )}
                </div>
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-red-200 bg-red-50/30">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-center gap-2 text-red-700"><Eraser className="h-4 w-4" /><span className="text-sm font-medium">Toplu Sil</span></div>
            <div className="flex flex-1 flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">İşletme</Label>
                <Select value={bulkBusinessId} onValueChange={onBulkBusinessChange}>
                  <SelectTrigger className="h-8 w-44 bg-white text-sm"><SelectValue placeholder="Seçin..." /></SelectTrigger>
                  <SelectContent>{BUSINESSES.map((business) => <SelectItem key={business.id} value={business.id}>{business.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Ay</Label>
                <Input type="month" value={bulkMonth} onChange={(event) => onBulkMonthChange(event.target.value)} className="h-8 w-36 bg-white text-sm" />
              </div>
              <Button variant="destructive" size="sm" onClick={onBulkDelete} disabled={bulkDeleting || !bulkBusinessId} className="h-8">
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />{bulkDeleting ? "Siliniyor..." : "Tümünü Sil"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  )
}
