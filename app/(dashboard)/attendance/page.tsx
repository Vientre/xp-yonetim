"use client"

import { useEffect, useState, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { MessageSquare, Save, Users } from "lucide-react"
import { toast } from "sonner"
import { formatDate } from "@/lib/utils"
import { format } from "date-fns"
import { BUSINESSES } from "@/lib/constants"
import { AttendanceRecords } from "@/components/attendance/attendance-records"
import { AttendanceManagement } from "@/components/attendance/attendance-management"
import { AttendanceForms } from "@/components/attendance/attendance-forms"
import type { AttendanceEntry, Employee, EntryRow } from "@/components/attendance/types"
import { calculateEmployeeTotals, createEmptyRow } from "@/components/attendance/utils"

const emptyRow = createEmptyRow

// ─── Text Parser ─────────────────────────────────────────────────────────────

const TR_DAYS: Record<string, number> = {
  pazartesi: 0, salı: 1, çarşamba: 2, perşembe: 3, cuma: 4, cumartesi: 5, pazar: 6,
}

interface ParsedDay {
  day: string
  date: string
  entries: Array<{ employeeName: string; hoursWorked: number }>
}

function getMondayOfWeek(date: Date = new Date()): string {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day))
  return format(d, "yyyy-MM-dd")
}

function parseAttendanceText(text: string, weekStart: string): ParsedDay[] {
  const normalized = text.toLowerCase().trim()
  const dayPattern = new RegExp(`\\b(${Object.keys(TR_DAYS).join("|")})\\b`, "g")
  const matches: Array<{ day: string; index: number }> = []
  let m
  while ((m = dayPattern.exec(normalized)) !== null) matches.push({ day: m[1], index: m.index })
  if (matches.length === 0) return []

  const weekStartDate = new Date(weekStart + "T00:00:00")
  return matches.flatMap(({ day, index }, i) => {
    const end = i + 1 < matches.length ? matches[i + 1].index : normalized.length
    const tokens = normalized.slice(index + day.length, end).trim().split(/\s+/).filter(Boolean)
    const entries: Array<{ employeeName: string; hoursWorked: number }> = []
    let j = 0
    while (j < tokens.length) {
      if (isNaN(Number(tokens[j]))) {
        const name = tokens[j]
        const hours = j + 1 < tokens.length ? parseFloat(tokens[j + 1]) : NaN
        if (!isNaN(hours)) { entries.push({ employeeName: name.charAt(0).toUpperCase() + name.slice(1), hoursWorked: hours }); j += 2 }
        else j++
      } else j++
    }
    if (entries.length === 0) return []
    const date = new Date(weekStartDate)
    date.setDate(weekStartDate.getDate() + TR_DAYS[day])
    return [{ day, date: format(date, "yyyy-MM-dd"), entries }]
  })
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AttendancePage() {
  // ── State ──
  const [allEmployees, setAllEmployees] = useState<Employee[]>([])
  const [entries, setEntries] = useState<AttendanceEntry[]>([])
  const [fetching, setFetching] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)

  // Batch entry form
  const [businessId, setBusinessId] = useState("")
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"))
  const [rows, setRows] = useState<EntryRow[]>([emptyRow()])

  // Employee management panel
  const [showEmpPanel, setShowEmpPanel] = useState(false)
  const [newEmpName, setNewEmpName] = useState("")
  const [newEmpBizId, setNewEmpBizId] = useState<string>(BUSINESSES[0].id)
  const [newEmpHourlyRate, setNewEmpHourlyRate] = useState(0)
  const [addingEmp, setAddingEmp] = useState(false)
  const [deletingEmp, setDeletingEmp] = useState<string | null>(null)

  // Edit mode (single row)
  const [editEntry, setEditEntry] = useState<AttendanceEntry | null>(null)

  // Text entry
  const [textBizId, setTextBizId] = useState("")
  const [textWeekStart, setTextWeekStart] = useState(getMondayOfWeek)
  const [attendanceText, setAttendanceText] = useState("")
  const [parsedDays, setParsedDays] = useState<ParsedDay[] | null>(null)
  const [textSaving, setTextSaving] = useState(false)

  // Bulk delete
  const [bulkBizId, setBulkBizId] = useState("")
  const [bulkMonth, setBulkMonth] = useState(format(new Date(), "yyyy-MM"))
  const [bulkDeleting, setBulkDeleting] = useState(false)

  // ── Fetchers ──
  const fetchAll = useCallback(async () => {
    setFetching(true)
    try {
      const [empData, attData] = await Promise.all([
        fetch("/api/employees").then((r) => r.json()),
        fetch("/api/attendance").then((r) => r.json()),
      ])
      setAllEmployees(Array.isArray(empData) ? empData : [])
      setEntries(Array.isArray(attData) ? attData : [])
    } catch { toast.error("Veriler yüklenemedi") }
    finally { setFetching(false) }
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  // Employees filtered for selected business
  const bizEmployees = allEmployees.filter((e) => e.businessId === businessId)

  // ── Employee management ──
  async function addEmployee(e: React.FormEvent) {
    e.preventDefault()
    if (!newEmpName.trim()) { toast.error("İsim girin"); return }
    setAddingEmp(true)
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newEmpName.trim(), businessId: newEmpBizId, hourlyRate: newEmpHourlyRate }),
      })
      if (!res.ok) { toast.error("Eklenemedi"); return }
      const emp: Employee = await res.json()
      setAllEmployees((prev) => [...prev, emp].sort((a, b) => a.name.localeCompare(b.name, "tr")))
      setNewEmpName(""); setNewEmpHourlyRate(0)
      toast.success(`${emp.name} eklendi`)
    } finally { setAddingEmp(false) }
  }

  async function deleteEmployee(emp: Employee) {
    if (!confirm(`"${emp.name}" silinsin mi?`)) return
    setDeletingEmp(emp.id)
    try {
      const res = await fetch(`/api/employees/${emp.id}`, { method: "DELETE" })
      if (!res.ok) { toast.error("Silinemedi"); return }
      setAllEmployees((prev) => prev.filter((e) => e.id !== emp.id))
      toast.success("Personel silindi")
    } finally { setDeletingEmp(null) }
  }

  // ── Text entry ──
  function handleParseText() {
    if (!textBizId) { toast.error("İşletme seçin"); return }
    if (!attendanceText.trim()) { toast.error("Metin girin"); return }
    const result = parseAttendanceText(attendanceText, textWeekStart)
    if (result.length === 0) { toast.error("Hiç giriş bulunamadı — format: 'pazartesi kübra 7 gizem 6'"); return }
    setParsedDays(result)
  }

  async function handleTextSave() {
    if (!parsedDays?.length) return
    setTextSaving(true)
    let saved = 0, failed = 0
    for (const day of parsedDays) {
      for (const entry of day.entries) {
        try {
          const res = await fetch("/api/attendance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ businessId: textBizId, date: day.date, employeeName: entry.employeeName, hoursWorked: entry.hoursWorked, mealAmount: 0, tipAmount: 0, deductionAmount: 0, mesai: 0, repairAmount: 0, notes: "" }),
          })
          if (res.ok) saved++; else failed++
        } catch { failed++ }
      }
    }
    if (saved > 0) toast.success(`${saved} kayıt kaydedildi${failed > 0 ? `, ${failed} başarısız` : ""}`)
    else toast.error("Kaydedilemedi")
    setAttendanceText(""); setParsedDays(null); fetchAll()
    setTextSaving(false)
  }

  // ── Batch row helpers ──
  function updateRow(i: number, patch: Partial<EntryRow>) {
    setRows((prev) => prev.map((r, idx) => idx === i ? { ...r, ...patch } : r))
  }

  function addRow() { setRows((prev) => [...prev, emptyRow()]) }
  function removeRow(i: number) { setRows((prev) => prev.filter((_, idx) => idx !== i)) }

  function selectEmployee(i: number, empId: string) {
    const emp = bizEmployees.find((e) => e.id === empId)
    updateRow(i, { employeeId: empId, employeeName: emp?.name ?? "" })
  }

  // ── Batch save ──
  async function handleBatchSave(e: React.FormEvent) {
    e.preventDefault()
    if (!businessId) { toast.error("İşletme seçin"); return }
    const validRows = rows.filter((r) => r.employeeName.trim())
    if (validRows.length === 0) { toast.error("En az bir personel girin"); return }

    setSaving(true)
    let saved = 0
    let failed = 0
    for (const row of validRows) {
      try {
        const res = await fetch("/api/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            businessId, date,
            employeeName: row.employeeName.trim(),
            hoursWorked: row.hoursWorked,
            mealAmount: row.mealEnabled ? row.mealAmount : 0,
            tipAmount: row.tipEnabled ? row.tipAmount : 0,
            deductionAmount: row.deductionEnabled ? row.deductionAmount : 0,
            mesai: row.mesaiEnabled ? row.mesai : 0,
            repairAmount: row.repairEnabled ? row.repairAmount : 0,
            notes: row.notes,
          }),
        })
        if (res.ok) saved++
        else failed++
      } catch { failed++ }
    }

    if (saved > 0) toast.success(`${saved} kayıt kaydedildi${failed > 0 ? `, ${failed} başarısız` : ""}`)
    else toast.error("Kaydedilemedi")

    setRows([emptyRow()])
    fetchAll()
    setSaving(false)
  }

  // ── Edit single entry ──
  function loadEdit(entry: AttendanceEntry) {
    setEditEntry(entry)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault()
    if (!editEntry) return
    setSaving(true)
    try {
      const res = await fetch(`/api/attendance/${editEntry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: editEntry.date,
          employeeName: editEntry.employeeName,
          hoursWorked: editEntry.hoursWorked,
          mealAmount: editEntry.mealAmount,
          tipAmount: editEntry.tipAmount,
          deductionAmount: editEntry.deductionAmount,
          mesai: editEntry.mesai,
          repairAmount: editEntry.repairAmount,
          notes: editEntry.notes,
        }),
      })
      if (!res.ok) { toast.error("Güncellenemedi"); return }
      toast.success("Kayıt güncellendi")
      setEditEntry(null)
      fetchAll()
    } finally { setSaving(false) }
  }

  async function handleDelete(entry: AttendanceEntry) {
    if (!confirm(`"${entry.employeeName}" — ${formatDate(entry.date)} silinsin mi?`)) return
    setDeleting(entry.id)
    try {
      const res = await fetch(`/api/attendance/${entry.id}`, { method: "DELETE" })
      if (!res.ok) { toast.error("Silinemedi"); return }
      toast.success("Silindi")
      fetchAll()
    } finally { setDeleting(null) }
  }

  // ── Bulk delete ──
  async function handleBulkDelete() {
    if (!bulkBizId) { toast.error("İşletme seçin"); return }
    const bizName = BUSINESSES.find((b) => b.id === bulkBizId)?.name ?? bulkBizId
    const count = entries.filter((e) => e.businessId === bulkBizId && e.date.startsWith(bulkMonth)).length
    if (count === 0) { toast.error("Bu dönemde kayıt yok"); return }
    if (!confirm(`"${bizName}" — ${bulkMonth} için ${count} kayıt silinecek. Emin misiniz?`)) return
    setBulkDeleting(true)
    try {
      const res = await fetch(`/api/attendance?businessId=${bulkBizId}&month=${bulkMonth}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok) { toast.error("Silinemedi"); return }
      toast.success(`${data.deleted} kayıt silindi`)
      fetchAll()
    } catch { toast.error("Hata oluştu") }
    finally { setBulkDeleting(false) }
  }

  // ── Summary ──
  const thisMonth = format(new Date(), "yyyy-MM")
  const thisMonthEntries = entries.filter((e) => e.date.startsWith(thisMonth))
  const totalHours = thisMonthEntries.reduce((s, e) => s + e.hoursWorked, 0)
  const empTotals = calculateEmployeeTotals(thisMonthEntries, allEmployees)

  if (fetching) return <div className="space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-96 w-full" /></div>

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Puantaj</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Personel çalışma saati takibi</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowEmpPanel(!showEmpPanel)} className="gap-2">
          <Users className="h-4 w-4" />
          {showEmpPanel ? "Gizle" : "Personel Yönetimi"}
        </Button>
      </div>

      {/* Text Entry */}
      <Card className="border-green-200 bg-green-50/30">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-green-600" />
            Metin ile Gir
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">İşletme *</Label>
              <Select value={textBizId} onValueChange={setTextBizId}>
                <SelectTrigger className="bg-white"><SelectValue placeholder="Seçin..." /></SelectTrigger>
                <SelectContent>{BUSINESSES.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Hafta Başlangıcı (Pazartesi)</Label>
              <Input type="date" value={textWeekStart} onChange={(e) => { setTextWeekStart(e.target.value); setParsedDays(null) }} className="bg-white" />
            </div>
          </div>
          <Textarea
            placeholder="pazartesi kübra 7 gizem 6 sena 5 salı kübra 7 deniz 5"
            value={attendanceText}
            onChange={(e) => { setAttendanceText(e.target.value); setParsedDays(null) }}
            rows={3} className="bg-white text-sm resize-none"
          />
          <Button type="button" variant="outline" size="sm" onClick={handleParseText} className="gap-1.5">
            <MessageSquare className="h-3.5 w-3.5" /> Analiz Et
          </Button>
          {parsedDays && parsedDays.length > 0 && (
            <div className="space-y-2 pt-1">
              {parsedDays.map((pd) => (
                <div key={pd.day + pd.date} className="rounded border border-slate-200 bg-white p-3">
                  <p className="mb-1.5 text-xs font-semibold capitalize text-slate-600">{pd.day} — {formatDate(pd.date)}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {pd.entries.map((e, i) => (
                      <span key={i} className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs text-green-800">{e.employeeName} · {e.hoursWorked}s</span>
                    ))}
                  </div>
                </div>
              ))}
              <Button onClick={handleTextSave} disabled={textSaving} className="w-full">
                <Save className="mr-2 h-4 w-4" />
                {textSaving ? "Kaydediliyor..." : `Tümünü Kaydet (${parsedDays.reduce((s, d) => s + d.entries.length, 0)} giriş)`}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <AttendanceManagement
        showEmployeePanel={showEmpPanel}
        employees={allEmployees}
        newEmployeeName={newEmpName}
        newEmployeeBusinessId={newEmpBizId}
        newEmployeeHourlyRate={newEmpHourlyRate}
        addingEmployee={addingEmp}
        deletingEmployeeId={deletingEmp}
        bulkBusinessId={bulkBizId}
        bulkMonth={bulkMonth}
        bulkDeleting={bulkDeleting}
        onNewEmployeeNameChange={setNewEmpName}
        onNewEmployeeBusinessChange={setNewEmpBizId}
        onNewEmployeeHourlyRateChange={setNewEmpHourlyRate}
        onAddEmployee={addEmployee}
        onDeleteEmployee={(employee) => void deleteEmployee(employee)}
        onEmployeeRateUpdated={(id, rate) => setAllEmployees((prev) => prev.map((e) => e.id === id ? { ...e, hourlyRate: rate } : e))}
        onBulkBusinessChange={setBulkBizId}
        onBulkMonthChange={setBulkMonth}
        onBulkDelete={() => void handleBulkDelete()}
      />


      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4">
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Bu Ay Toplam Saat</p>
          <p className="text-2xl font-bold text-blue-600">{totalHours}</p>
          <p className="text-xs text-muted-foreground">saat</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Bu Ay Kayıt</p>
          <p className="text-2xl font-bold">{thisMonthEntries.length}</p>
          <p className="text-xs text-muted-foreground">giriş</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Personel Sayısı</p>
          <p className="text-2xl font-bold">{Object.keys(empTotals).length}</p>
          <p className="text-xs text-muted-foreground">kişi</p>
        </CardContent></Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* ── Entry Form ── */}
        <AttendanceForms
          editEntry={editEntry}
          setEditEntry={setEditEntry}
          saving={saving}
          onEditSave={handleEditSave}
          businessId={businessId}
          setBusinessId={setBusinessId}
          date={date}
          setDate={setDate}
          rows={rows}
          setRows={setRows}
          allEmployees={allEmployees}
          businessEmployees={bizEmployees}
          updateRow={updateRow}
          selectEmployee={selectEmployee}
          removeRow={removeRow}
          addRow={addRow}
          onBatchSave={handleBatchSave}
        />


        <AttendanceRecords
          entries={entries}
          employeeTotals={empTotals}
          editingId={editEntry?.id}
          deletingId={deleting}
          onEdit={loadEdit}
          onCancelEdit={() => setEditEntry(null)}
          onDelete={(entry) => void handleDelete(entry)}
        />
      </div>
    </div>
  )
}
