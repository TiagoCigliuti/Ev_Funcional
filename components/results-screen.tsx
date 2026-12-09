"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { ArrowLeft, Search, Loader2, Trash2, Pencil, X, Check, Download } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { evaluationTypes } from "@/lib/evaluation-data"
import {
  getEvaluationsFromFirestore,
  getEvaluationItemsFromFirestore,
  deleteEvaluationFromFirestore,
  updateEvaluationItemInFirestore,
  updateBKFOItemInFirestore,
  updateAngleItemInFirestore,
} from "@/lib/firestoreEvaluaciones"
import type { FirestoreEvaluation } from "@/lib/firestoreEvaluaciones"

const CATEGORIAS = ["1ra", "3ra", "Sub19", "Sub17", "Sub16"]

export function ResultsScreen({ onBack }: { onBack: () => void }) {
  const [evaluations, setEvaluations] = useState<FirestoreEvaluation[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [filterType, setFilterType] = useState<string>("all")
  const [filterCategoria, setFilterCategoria] = useState<string>("all")
  const [filterFechaDesde, setFilterFechaDesde] = useState<string>("")
  const [filterFechaHasta, setFilterFechaHasta] = useState<string>("")
  const [selectedEvaluation, setSelectedEvaluation] = useState<FirestoreEvaluation | null>(null)
  const [evaluationItems, setEvaluationItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingItems, setLoadingItems] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [savingItem, setSavingItem] = useState(false)
  const [editingBKFO, setEditingBKFO] = useState(false)
  const [bkfoLeftCm, setBkfoLeftCm] = useState<string>("")
  const [bkfoRightCm, setBkfoRightCm] = useState<string>("")
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    async function fetchEvaluations() {
      setLoading(true)
      const data = await getEvaluationsFromFirestore()
      setEvaluations(data)
      setLoading(false)
    }
    fetchEvaluations()
  }, [])

  const handleSelectEvaluation = async (evaluation: FirestoreEvaluation) => {
    setSelectedEvaluation(evaluation)
    setLoadingItems(true)
    setIsEditing(false)
    setEditingItemId(null)
    const items = await getEvaluationItemsFromFirestore(evaluation.id)
    setEvaluationItems(items)
    setLoadingItems(false)
  }

  const handleDeleteEvaluation = async (evaluationId: string) => {
    setDeleting(true)
    const success = await deleteEvaluationFromFirestore(evaluationId)
    if (success) {
      setEvaluations((prev) => prev.filter((e) => e.id !== evaluationId))
      setConfirmDelete(null)
    }
    setDeleting(false)
  }

  const handleUpdateItem = async (
    item: any,
    newOptionId: string,
    newOptionLabel: string,
    newOutcome: "good" | "bad" | null,
    newSide: "izq" | "der" | "bilateral" | null,
  ) => {
    if (!selectedEvaluation) return
    setSavingItem(true)
    const success = await updateEvaluationItemInFirestore(
      selectedEvaluation.id,
      item.id,
      newOptionId,
      newOptionLabel,
      newOutcome,
      newSide,
      selectedEvaluation.evaluationType,
    )
    if (success) {
      // Refresh items
      const items = await getEvaluationItemsFromFirestore(selectedEvaluation.id)
      setEvaluationItems(items)
      // Refresh evaluation list to update summary
      const data = await getEvaluationsFromFirestore()
      setEvaluations(data)
      const updatedEval = data.find((e) => e.id === selectedEvaluation.id)
      if (updatedEval) setSelectedEvaluation(updatedEval)
    }
    setEditingItemId(null)
    setSavingItem(false)
  }

  const handleUpdateBKFO = async (item: any) => {
    if (!selectedEvaluation) return
    setSavingItem(true)
    const left = bkfoLeftCm ? Number.parseFloat(bkfoLeftCm) : null
    const right = bkfoRightCm ? Number.parseFloat(bkfoRightCm) : null
    
    let success = false
    if (selectedEvaluation.evaluationType === "Extensión de rodilla activa (AKE)") {
      success = await updateAngleItemInFirestore(selectedEvaluation.id, item.id, left, right)
    } else {
      success = await updateBKFOItemInFirestore(selectedEvaluation.id, item.id, left, right)
    }
    
    if (success) {
      const items = await getEvaluationItemsFromFirestore(selectedEvaluation.id)
      setEvaluationItems(items)
    }
    setEditingBKFO(false)
    setSavingItem(false)
  }

  const filteredEvaluations = evaluations.filter((evaluation) => {
    const matchesSearch = evaluation.jugadorNombreSnapshot.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = filterType === "all" || evaluation.evaluationType === filterType
    const matchesCategoria = filterCategoria === "all" || evaluation.categoriaSnapshot === filterCategoria

    // Filtro por fecha
    let matchesFecha = true
    if (filterFechaDesde) {
      const fechaEval = new Date(evaluation.fecha)
      const fechaDesde = new Date(filterFechaDesde)
      fechaDesde.setHours(0, 0, 0, 0)
      matchesFecha = matchesFecha && fechaEval >= fechaDesde
    }
    if (filterFechaHasta) {
      const fechaEval = new Date(evaluation.fecha)
      const fechaHasta = new Date(filterFechaHasta)
      fechaHasta.setHours(23, 59, 59, 999)
      matchesFecha = matchesFecha && fechaEval <= fechaHasta
    }

    return matchesSearch && matchesType && matchesCategoria && matchesFecha
  })

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      const newSet = new Set(prev)
      if (newSet.has(id)) {
        newSet.delete(id)
      } else {
        newSet.add(id)
      }
      return newSet
    })
  }

  const selectAll = () => {
    const allIds = filteredEvaluations.map((e) => e.id)
    setSelectedIds(new Set(allIds))
  }

  const deselectAll = () => {
    setSelectedIds(new Set())
  }

  const exportToCSV = async () => {
    if (selectedIds.size === 0) return
    setExporting(true)

    try {
      const selectedEvaluations = evaluations.filter((e) => selectedIds.has(e.id))
      const rows: string[][] = []

      rows.push([
        "Jugador",
        "Categoría",
        "Evaluación",
        "Fecha",
        "Ítem",
        "Vista",
        "Región",
        "Pierna",
        "Respuesta",
        "Interpretación",
        "ROM Izquierda",
        "ROM Derecha",
      ])

      for (const evaluation of selectedEvaluations) {
        const items = await getEvaluationItemsFromFirestore(evaluation.id)

        if (items.length === 0) {
          rows.push([
            evaluation.jugadorNombreSnapshot,
            evaluation.categoriaSnapshot || "",
            evaluation.evaluationType,
            new Date(evaluation.fecha).toLocaleDateString("es-UY"),
            "",
            "",
            "",
            "Ninguna",
            "",
            "",
            "",
            "",
          ])
        } else {
          for (const item of items) {
            let piernaValue = "Ninguna"
            if (item.Pierna) {
              piernaValue = item.Pierna
            } else if (item.side === "izq" || item.leg === "izquierda" || item.pierna === "Izq") {
              piernaValue = "Izquierda"
            } else if (item.side === "der" || item.leg === "derecha" || item.pierna === "Der") {
              piernaValue = "Derecha"
            } else if (item.side === "bilateral" || item.pierna === "Ambas") {
              piernaValue = "Ambas"
            }

            // Unify ROM values: use cm if available, otherwise use degrees
            const romLeft =
              item.leftCm !== null && item.leftCm !== undefined
                ? item.leftCm.toString()
                : item.leftDeg !== null && item.leftDeg !== undefined
                  ? item.leftDeg.toString()
                  : ""
            const romRight =
              item.rightCm !== null && item.rightCm !== undefined
                ? item.rightCm.toString()
                : item.rightDeg !== null && item.rightDeg !== undefined
                  ? item.rightDeg.toString()
                  : ""

            const row = [
              evaluation.jugadorNombreSnapshot,
              evaluation.categoriaSnapshot || "",
              evaluation.evaluationType,
              new Date(evaluation.fecha).toLocaleDateString("es-UY"),
              item.questionTitle || "",
              item.vista || "",
              item.region || "",
              piernaValue,
              item.optionLabel || "",
              item.interpretacion || "",
              romLeft,
              romRight,
            ]
            rows.push(row)
          }
        }
      }

      const csvContent = rows
        .map((row) =>
          row
            .map((cell) => {
              const escaped = cell.replace(/"/g, '""')
              return `"${escaped}"`
            })
            .join(","),
        )
        .join("\n")

      const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `evaluaciones_${new Date().toISOString().split("T")[0]}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      setSelectedIds(new Set())
    } catch (error) {
      console.error("Error exporting CSV:", error)
    }

    setExporting(false)
  }

  const getQuestionOptions = (questionId: string, evaluationType: string) => {
    const questions = evaluationTypes[evaluationType as keyof typeof evaluationTypes]
    if (!questions) return []
    const question = questions.find((q) => q.id === questionId)
    return question?.opciones || []
  }

  if (selectedEvaluation) {
    const itemsByLeg = evaluationItems.reduce(
      (acc, item) => {
        const leg = item.leg || "general"
        if (!acc[leg]) acc[leg] = []
        acc[leg].push(item)
        return acc
      },
      {} as Record<string, any[]>,
    )

    const isBilateral = Object.keys(itemsByLeg).some((key) => key === "derecha" || key === "izquierda")
    const isBKFO = selectedEvaluation.evaluationType === "BKFO"
    const isAngle = selectedEvaluation.evaluationType === "Extensión de rodilla activa (AKE)"

    const renderEditableItem = (item: any) => {
      const options = getQuestionOptions(item.questionId, selectedEvaluation.evaluationType)
      const isEditingThis = editingItemId === item.id

      if (isEditingThis && isEditing) {
        return (
          <div key={item.id} className="p-4 bg-secondary/50 rounded-lg border-2 border-primary">
            <div className="flex gap-2 mb-3">
              {item.vista && (
                <span className="px-2 py-1 bg-primary/20 text-primary text-xs rounded-full">{item.vista}</span>
              )}
              {item.region && (
                <span className="px-2 py-1 bg-muted text-muted-foreground text-xs rounded-full">{item.region}</span>
              )}
            </div>
            <p className="text-sm font-medium mb-3">{item.questionTitle}</p>
            <div className="space-y-2">
              {options.map((opt) => (
                <button
                  key={opt.id}
                  disabled={savingItem}
                  onClick={() => handleUpdateItem(item, opt.id, opt.label, opt.outcome, opt.side || null)}
                  className={`w-full p-3 rounded-lg text-left transition-colors ${
                    item.optionId === opt.id ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/80"
                  } ${savingItem ? "opacity-50" : ""}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="mt-3"
              onClick={() => setEditingItemId(null)}
              disabled={savingItem}
            >
              <X className="h-4 w-4 mr-1" /> Cancelar
            </Button>
          </div>
        )
      }

      return (
        <div
          key={item.id}
          className={`p-4 bg-secondary/50 rounded-lg ${isEditing ? "cursor-pointer hover:bg-secondary" : ""}`}
          onClick={() => isEditing && setEditingItemId(item.id)}
        >
          <div className="flex justify-between items-start gap-4">
            <div className="flex-1">
              <div className="flex gap-2 mb-2">
                {item.vista && (
                  <span className="px-2 py-1 bg-primary/20 text-primary text-xs rounded-full">{item.vista}</span>
                )}
                {item.region && (
                  <span className="px-2 py-1 bg-muted text-muted-foreground text-xs rounded-full">{item.region}</span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">{item.optionLabel}</p>
            </div>
            <div className="flex items-center gap-2">
              <div
                className={`px-3 py-1 rounded-md text-sm font-semibold whitespace-nowrap ${
                  item.outcome === "good"
                    ? "bg-green-500/20 text-green-500 border border-green-500"
                    : "bg-red-500/20 text-red-500 border border-red-500"
                }`}
              >
                {item.interpretacion || "-"}
              </div>
              {isEditing && <Pencil className="h-4 w-4 text-muted-foreground" />}
            </div>
          </div>
        </div>
      )
    }

    return (
      <div className="min-h-screen bg-background p-4">
        <div className="max-w-3xl mx-auto pt-8 pb-12">
          <Button
            variant="ghost"
            onClick={() => {
              setSelectedEvaluation(null)
              setIsEditing(false)
            }}
            className="mb-6"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver a resultados
          </Button>

          <Card className="p-6 md:p-8">
            <div className="flex justify-between items-start mb-6">
              <h2 className="text-2xl font-bold text-primary">Detalle de evaluación</h2>
              <div className="flex gap-2">
                <Button
                  variant={isEditing ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    setIsEditing(!isEditing)
                    setEditingItemId(null)
                    setEditingBKFO(false)
                  }}
                >
                  <Pencil className="h-4 w-4 mr-1" />
                  {isEditing ? "Salir de edición" : "Editar"}
                </Button>
                <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(selectedEvaluation.id)}>
                  <Trash2 className="h-4 w-4 mr-1" />
                  Eliminar
                </Button>
              </div>
            </div>

            {confirmDelete && (
              <div className="mb-6 p-4 bg-destructive/10 border border-destructive rounded-lg">
                <p className="text-sm mb-3">
                  ¿Estás seguro de que deseas eliminar esta evaluación? Esta acción no se puede deshacer.
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDeleteEvaluation(confirmDelete)}
                    disabled={deleting}
                  >
                    {deleting ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Check className="h-4 w-4 mr-1" />}
                    Sí, eliminar
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setConfirmDelete(null)} disabled={deleting}>
                    Cancelar
                  </Button>
                </div>
              </div>
            )}

            <div className="mb-6 space-y-2 pb-6 border-b border-border">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Jugador:</span>
                <span className="font-semibold">{selectedEvaluation.jugadorNombreSnapshot}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Categoría:</span>
                <span className="font-semibold">{selectedEvaluation.categoriaSnapshot}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Fecha:</span>
                <span className="font-semibold">{new Date(selectedEvaluation.fecha).toLocaleDateString("es-UY")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Evaluación:</span>
                <span className="font-semibold">{selectedEvaluation.evaluationType}</span>
              </div>
              {selectedEvaluation.resumen && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Resumen:</span>
                  <span className="font-semibold">
                    <span className="text-green-500">{selectedEvaluation.resumen.countNegativo} negativos</span>
                    {" / "}
                    <span className="text-red-500">{selectedEvaluation.resumen.countPositivo} positivos</span>
                  </span>
                </div>
              )}
            </div>

            {loadingItems ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : isBKFO || isAngle ? (
              <div className="space-y-4">
                {evaluationItems.map((item) => (
                  <div key={item.id} className="p-4 bg-secondary/50 rounded-lg">
                    <h4 className="font-semibold mb-3">{item.questionTitle}</h4>
                    {editingBKFO && isEditing ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label className="text-sm mb-1 block">Izquierda ({isBKFO ? "cm" : "°"})</Label>
                            <Input
                              type="number"
                              step="0.1"
                              value={bkfoLeftCm}
                              onChange={(e) => setBkfoLeftCm(e.target.value)}
                              className="h-11"
                            />
                          </div>
                          <div>
                            <Label className="text-sm mb-1 block">Derecha ({isBKFO ? "cm" : "°"})</Label>
                            <Input
                              type="number"
                              step="0.1"
                              value={bkfoRightCm}
                              onChange={(e) => setBkfoRightCm(e.target.value)}
                              className="h-11"
                            />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => handleUpdateBKFO(item)} disabled={savingItem}>
                            {savingItem ? (
                              <Loader2 className="h-4 w-4 animate-spin mr-1" />
                            ) : (
                              <Check className="h-4 w-4 mr-1" />
                            )}
                            Guardar
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditingBKFO(false)} disabled={savingItem}>
                            <X className="h-4 w-4 mr-1" /> Cancelar
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`grid grid-cols-2 gap-4 ${isEditing ? "cursor-pointer" : ""}`}
                        onClick={() => {
                          if (isEditing) {
                            setEditingBKFO(true)
                            if (isBKFO) {
                              setBkfoLeftCm(item.leftCm?.toString() || "")
                              setBkfoRightCm(item.rightCm?.toString() || "")
                            } else {
                              setBkfoLeftCm(item.leftDeg?.toString() || "")
                              setBkfoRightCm(item.rightDeg?.toString() || "")
                            }
                          }
                        }}
                      >
                        <div
                          className={`p-3 rounded-lg text-center ${
                            isBKFO
                              ? item.leftCm !== null && item.leftCm !== undefined
                                ? item.leftCm <= 13
                                  ? "bg-green-500/20 border border-green-500"
                                  : "bg-red-500/20 border border-red-500"
                                : "bg-secondary"
                              : item.leftDeg !== null && item.leftDeg !== undefined
                                ? item.leftDeg <= 20
                                  ? "bg-green-500/20 border border-green-500"
                                  : "bg-red-500/20 border border-red-500"
                                : "bg-secondary"
                          }`}
                        >
                          <p className="text-sm text-muted-foreground mb-1">Izquierda</p>
                          <p className="text-xl font-bold">
                            {isBKFO
                              ? `${item.leftCm ?? "-"} cm`
                              : `${item.leftDeg ?? "-"}°`}
                          </p>
                        </div>
                        <div
                          className={`p-3 rounded-lg text-center ${
                            isBKFO
                              ? item.rightCm !== null && item.rightCm !== undefined
                                ? item.rightCm <= 13
                                  ? "bg-green-500/20 border border-green-500"
                                  : "bg-red-500/20 border border-red-500"
                                : "bg-secondary"
                              : item.rightDeg !== null && item.rightDeg !== undefined
                                ? item.rightDeg <= 20
                                  ? "bg-green-500/20 border border-green-500"
                                  : "bg-red-500/20 border border-red-500"
                                : "bg-secondary"
                          }`}
                        >
                          <p className="text-sm text-muted-foreground mb-1">Derecha</p>
                          <p className="text-xl font-bold">
                            {isBKFO
                              ? `${item.rightCm ?? "-"} cm`
                              : `${item.rightDeg ?? "-"}°`}
                          </p>
                        </div>
                        {isEditing && (
                          <p className="col-span-2 text-center text-sm text-muted-foreground">
                            <Pencil className="h-4 w-4 inline mr-1" /> Toca para editar
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-6">
                {isEditing && (
                  <p className="text-sm text-muted-foreground bg-muted p-3 rounded-lg">
                    <Pencil className="h-4 w-4 inline mr-1" /> Toca un ítem para editarlo
                  </p>
                )}
                {isBilateral ? (
                  // Show items grouped by leg for bilateral evaluations
                  ["derecha", "izquierda"].map((leg) => {
                    const legItems = itemsByLeg[leg] || []
                    if (legItems.length === 0) return null
                    return (
                      <div key={leg}>
                        <h3 className="text-lg font-semibold text-primary mb-3 capitalize">Pierna {leg}</h3>
                        <div className="space-y-3">{legItems.map((item) => renderEditableItem(item))}</div>
                      </div>
                    )
                  })
                ) : (
                  // Show all items for non-bilateral evaluations
                  <div className="space-y-3">
                    {evaluationItems.map((item) => renderEditableItem(item))}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-5xl mx-auto pt-8">
        <Button variant="ghost" onClick={onBack} className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Volver
        </Button>

        <Card className="p-6 md:p-8">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-primary">Resultados guardados</h2>
            {selectedIds.size > 0 && (
              <Button onClick={exportToCSV} disabled={exporting} className="gap-2">
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                Exportar CSV ({selectedIds.size})
              </Button>
            )}
          </div>

          <div className="space-y-4 mb-6">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="search" className="text-sm mb-2 block">
                  Buscar por nombre
                </Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Nombre del jugador..."
                    className="pl-10 h-11"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="filter" className="text-sm mb-2 block">
                  Filtrar por evaluación
                </Label>
                <Select value={filterType} onValueChange={setFilterType}>
                  <SelectTrigger id="filter" className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las evaluaciones</SelectItem>
                    {Object.keys(evaluationTypes).map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="filterCategoria" className="text-sm mb-2 block">
                  Filtrar por categoría
                </Label>
                <Select value={filterCategoria} onValueChange={setFilterCategoria}>
                  <SelectTrigger id="filterCategoria" className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las categorías</SelectItem>
                    {CATEGORIAS.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="filterFechaDesde" className="text-sm mb-2 block">
                  Fecha desde
                </Label>
                <Input
                  id="filterFechaDesde"
                  type="date"
                  value={filterFechaDesde}
                  onChange={(e) => setFilterFechaDesde(e.target.value)}
                  className="h-11"
                />
              </div>

              <div>
                <Label htmlFor="filterFechaHasta" className="text-sm mb-2 block">
                  Fecha hasta
                </Label>
                <Input
                  id="filterFechaHasta"
                  type="date"
                  value={filterFechaHasta}
                  onChange={(e) => setFilterFechaHasta(e.target.value)}
                  className="h-11"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(filterType !== "all" ||
                filterCategoria !== "all" ||
                filterFechaDesde ||
                filterFechaHasta ||
                searchTerm) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFilterType("all")
                    setFilterCategoria("all")
                    setFilterFechaDesde("")
                    setFilterFechaHasta("")
                    setSearchTerm("")
                  }}
                >
                  <X className="h-4 w-4 mr-1" />
                  Limpiar filtros
                </Button>
              )}
              {filteredEvaluations.length > 0 && (
                <>
                  {selectedIds.size === filteredEvaluations.length ? (
                    <Button variant="outline" size="sm" onClick={deselectAll}>
                      Deseleccionar todos
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={selectAll}>
                      Seleccionar todos ({filteredEvaluations.length})
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : filteredEvaluations.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">No se encontraron evaluaciones.</p>
          ) : (
            <div className="space-y-3">
              {filteredEvaluations.map((evaluation) => (
                <div
                  key={evaluation.id}
                  className={`p-4 rounded-lg transition-colors ${
                    selectedIds.has(evaluation.id)
                      ? "bg-primary/10 border border-primary"
                      : "bg-secondary/50 hover:bg-secondary"
                  }`}
                >
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex items-start gap-3 flex-1">
<Checkbox
                  checked={selectedIds.has(evaluation.id)}
                  onCheckedChange={() => toggleSelection(evaluation.id)}
                  className="mt-1 border-2 border-primary data-[state=unchecked]:border-primary/70 data-[state=unchecked]:bg-primary/10"
                      />
                      <button onClick={() => handleSelectEvaluation(evaluation)} className="flex-1 text-left">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold">{evaluation.jugadorNombreSnapshot}</h3>
                          <span className="px-2 py-0.5 bg-primary/20 text-primary text-xs rounded-full">
                            {evaluation.categoriaSnapshot}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {evaluation.evaluationType} • {new Date(evaluation.fecha).toLocaleDateString("es-UY")}
                        </p>
                        {evaluation.resumen && (
                          <p className="text-xs mt-1">
                            <span className="text-green-500">{evaluation.resumen.countNegativo} neg</span>
                            {" / "}
                            <span className="text-red-500">{evaluation.resumen.countPositivo} pos</span>
                          </p>
                        )}
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-primary hover:text-primary hover:bg-primary/10"
                        onClick={async (e) => {
                          e.stopPropagation()
                          await handleSelectEvaluation(evaluation)
                          setIsEditing(true)
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={(e) => {
                          e.stopPropagation()
                          setConfirmDelete(evaluation.id)
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  {confirmDelete === evaluation.id && (
                    <div className="mt-3 p-3 bg-destructive/10 border border-destructive rounded-lg">
                      <p className="text-sm mb-2">¿Eliminar esta evaluación?</p>
                      <div className="flex gap-2">
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleDeleteEvaluation(confirmDelete)}
                          disabled={deleting}
                        >
                          {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sí"}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setConfirmDelete(null)} disabled={deleting}>
                          No
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}

type FirestoreEvaluationItem = {
  id: string
  questionId: string
  questionTitle: string
  vista: string | null
  region: string | null
  optionId: string | null
  optionLabel: string | null
  outcome: string | null
  Pierna: string
  interpretacion: string | null
  answerRaw: unknown
  leftCm?: number | null
  rightCm?: number | null
  leg?: string
  side?: string
  pierna?: string
  updatedAt: Date | null
}
