"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { collection, addDoc, query, onSnapshot, doc, updateDoc, type Timestamp } from "firebase/firestore"
import { db } from "@/lib/firebase"
import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ArrowLeft, UserPlus, Users, Pencil, X, Check, Search } from "lucide-react"
import { useRouter } from "next/navigation"

const CATEGORIAS = ["1ra", "3ra", "Sub19", "Sub17", "Sub16", "Sub15", "Sub14"]

interface Jugador {
  id: string
  nombre?: string
  nombreCompleto?: string
  categoria: string
  createdAt?: Timestamp
}

export default function JugadoresPage() {
  const { user } = useAuth()
  const router = useRouter()
  const [jugadores, setJugadores] = useState<Jugador[]>([])
  const [nombreCompleto, setNombreCompleto] = useState("")
  const [categoria, setCategoria] = useState("")
  const [loading, setLoading] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editingJugador, setEditingJugador] = useState<Jugador | null>(null)
  const [editNombre, setEditNombre] = useState("")
  const [editCategoria, setEditCategoria] = useState("")
  const [editLoading, setEditLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [filterCategoria, setFilterCategoria] = useState<string>("all")

  useEffect(() => {
    if (!user) {
      router.push("/login")
    }
  }, [user, router])

  useEffect(() => {
    const q = query(collection(db, "jugadores"))

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const jugadoresData = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as Jugador[]

        jugadoresData.sort((a, b) => {
          const catA = a.categoria || ""
          const catB = b.categoria || ""
          if (catA !== catB) return catA.localeCompare(catB)
          const nameA = a.nombreCompleto || a.nombre || ""
          const nameB = b.nombreCompleto || b.nombre || ""
          return nameA.localeCompare(nameB)
        })

        setJugadores(jugadoresData)
      },
      (error) => {
        console.error("Error fetching jugadores:", error)
      },
    )

    return () => unsubscribe()
  }, [])

  const handleAddJugador = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nombreCompleto.trim() || !categoria) return

    setLoading(true)
    try {
      await addDoc(collection(db, "jugadores"), {
        nombre: nombreCompleto.trim(),
        nombreCompleto: nombreCompleto.trim(),
        categoria: categoria,
        createdAt: new Date(),
      })
      setNombreCompleto("")
      setCategoria("")
      setShowForm(false)
    } catch (error) {
      console.error("Error adding jugador:", error)
    } finally {
      setLoading(false)
    }
  }

  const getPlayerName = (jugador: Jugador) => jugador.nombreCompleto || jugador.nombre || "Sin nombre"

  const startEditing = (jugador: Jugador) => {
    setEditingJugador(jugador)
    setEditNombre(getPlayerName(jugador))
    setEditCategoria(jugador.categoria)
  }

  const cancelEditing = () => {
    setEditingJugador(null)
    setEditNombre("")
    setEditCategoria("")
  }

  const handleUpdateJugador = async () => {
    if (!editingJugador || !editNombre.trim() || !editCategoria) return

    setEditLoading(true)
    try {
      const jugadorRef = doc(db, "jugadores", editingJugador.id)
      await updateDoc(jugadorRef, {
        nombre: editNombre.trim(),
        nombreCompleto: editNombre.trim(),
        categoria: editCategoria,
      })
      cancelEditing()
    } catch (error) {
      console.error("Error updating jugador:", error)
    } finally {
      setEditLoading(false)
    }
  }

  // Filter players by search and category
  const filteredJugadores = jugadores.filter((jugador) => {
    const matchesSearch = searchQuery
      ? getPlayerName(jugador).toLowerCase().includes(searchQuery.toLowerCase())
      : true
    const matchesCategoria = filterCategoria === "all" || jugador.categoria === filterCategoria
    return matchesSearch && matchesCategoria
  })

  const jugadoresPorCategoria = filteredJugadores.reduce(
    (acc, jugador) => {
      const cat = jugador.categoria || "Sin categoría"
      if (!acc[cat]) {
        acc[cat] = []
      }
      acc[cat].push(jugador)
      return acc
    },
    {} as Record<string, Jugador[]>,
  )

  if (!user) return null

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.push("/")}>
            <ArrowLeft className="h-6 w-6" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-yellow-400">Gestión de jugadores</h1>
            <p className="text-gray-400 text-sm">Club Atlético Peñarol</p>
          </div>
        </div>

        {/* Add player button or form */}
        {!showForm ? (
          <Button onClick={() => setShowForm(true)} className="w-full h-14 text-lg font-semibold">
            <UserPlus className="mr-2 h-5 w-5" />
            Agregar jugador
          </Button>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Nuevo jugador</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddJugador} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="nombreCompleto">Nombre completo</Label>
                  <Input
                    id="nombreCompleto"
                    value={nombreCompleto}
                    onChange={(e) => setNombreCompleto(e.target.value)}
                    placeholder="Ej: Juan Pérez"
                    required
                    className="h-12"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="categoria">Categoría</Label>
                  <Select value={categoria} onValueChange={setCategoria}>
                    <SelectTrigger className="h-12">
                      <SelectValue placeholder="Seleccionar categoría" />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIAS.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex gap-3">
                  <Button type="button" variant="secondary" className="flex-1 h-12" onClick={() => setShowForm(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" className="flex-1 h-12" disabled={loading || !categoria}>
                    {loading ? "Guardando..." : "Guardar"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Search and filter */}
        {jugadores.length > 0 && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 h-12"
              />
            </div>
            <Select value={filterCategoria} onValueChange={setFilterCategoria}>
              <SelectTrigger className="h-12">
                <SelectValue placeholder="Filtrar por categoría" />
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
        )}

        {/* Players list */}
        <div className="space-y-4">
          {Object.keys(jugadoresPorCategoria).length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Users className="h-12 w-12 mx-auto text-gray-500 mb-4" />
                {jugadores.length === 0 ? (
                  <>
                    <p className="text-gray-400">No hay jugadores registrados</p>
                    <p className="text-gray-500 text-sm">Agregue jugadores para comenzar</p>
                  </>
                ) : (
                  <>
                    <p className="text-gray-400">No se encontraron jugadores</p>
                    <p className="text-gray-500 text-sm">Intenta con otros filtros</p>
                  </>
                )}
              </CardContent>
            </Card>
          ) : (
            Object.entries(jugadoresPorCategoria)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([categoria, jugadoresCategoria]) => (
                <Card key={categoria}>
                  <CardHeader className="py-3">
                    <CardTitle className="text-base font-semibold text-yellow-400">{categoria}</CardTitle>
                  </CardHeader>
                  <CardContent className="py-0 pb-3">
                    <ul className="divide-y divide-border">
                      {jugadoresCategoria.map((jugador) => (
                        <li key={jugador.id} className="py-3 first:pt-0 last:pb-0">
                          {editingJugador?.id === jugador.id ? (
                            <div className="space-y-3">
                              <Input
                                value={editNombre}
                                onChange={(e) => setEditNombre(e.target.value)}
                                placeholder="Nombre completo"
                                className="h-10"
                              />
                              <Select value={editCategoria} onValueChange={setEditCategoria}>
                                <SelectTrigger className="h-10">
                                  <SelectValue placeholder="Categoría" />
                                </SelectTrigger>
                                <SelectContent>
                                  {CATEGORIAS.map((cat) => (
                                    <SelectItem key={cat} value={cat}>
                                      {cat}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={cancelEditing}
                                  disabled={editLoading}
                                  className="flex-1"
                                >
                                  <X className="h-4 w-4 mr-1" />
                                  Cancelar
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={handleUpdateJugador}
                                  disabled={editLoading || !editNombre.trim() || !editCategoria}
                                  className="flex-1"
                                >
                                  <Check className="h-4 w-4 mr-1" />
                                  {editLoading ? "Guardando..." : "Guardar"}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between">
                              <span className="text-foreground">{getPlayerName(jugador)}</span>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditing(jugador)}
                                className="h-8 w-8 p-0"
                              >
                                <Pencil className="h-4 w-4 text-muted-foreground hover:text-primary" />
                              </Button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ))
          )}
        </div>
      </div>
    </div>
  )
}
