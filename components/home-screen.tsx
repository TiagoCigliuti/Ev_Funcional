"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { signOut } from "firebase/auth"
import { auth } from "@/lib/firebase"
import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { EvaluationWizard } from "@/components/evaluation-wizard"
import { ResultsScreen } from "@/components/results-screen"
import { ClipboardList, FileText, Users, LogOut } from "lucide-react"

export function HomeScreen() {
  const [screen, setScreen] = useState<"home" | "evaluation" | "results">("home")
  const { user } = useAuth()
  const router = useRouter()

  const handleLogout = async () => {
    try {
      await signOut(auth)
      router.push("/login")
    } catch (error) {
      console.error("Error signing out:", error)
    }
  }

  if (screen === "evaluation") {
    return <EvaluationWizard onBack={() => setScreen("home")} />
  }

  if (screen === "results") {
    return <ResultsScreen onBack={() => setScreen("home")} />
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-2xl w-full space-y-8 text-center">
        <div className="text-center space-y-1">
          <h1 className="text-4xl md:text-5xl font-bold text-yellow-400">Evaluaciones funcionales</h1>
          <p className="text-2xl md:text-3xl font-semibold text-gray-200">Club Atlético Peñarol</p>
        </div>

        <div className="grid gap-4 md:gap-6 mt-10">
          <Button size="lg" className="h-20 text-xl font-semibold" onClick={() => setScreen("evaluation")}>
            <ClipboardList className="mr-3 h-6 w-6" />
            Iniciar evaluación
          </Button>

          <Button
            size="lg"
            variant="secondary"
            className="h-20 text-xl font-semibold"
            onClick={() => setScreen("results")}
          >
            <FileText className="mr-3 h-6 w-6" />
            Ver resultados
          </Button>

          <Button
            size="lg"
            variant="secondary"
            className="h-20 text-xl font-semibold"
            onClick={() => router.push("/jugadores")}
          >
            <Users className="mr-3 h-6 w-6" />
            Gestión de jugadores
          </Button>
        </div>

        {user && (
          <Button variant="ghost" className="text-gray-400 hover:text-gray-200" onClick={handleLogout}>
            <LogOut className="mr-2 h-4 w-4" />
            Cerrar sesión
          </Button>
        )}
      </div>
    </div>
  )
}
