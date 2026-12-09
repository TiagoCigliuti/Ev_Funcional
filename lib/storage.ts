import type { EvaluationType, Answer } from "./evaluation-data"

export interface SavedEvaluation {
  id: string
  name: string
  date: string
  evaluationType: EvaluationType
  answers: Record<string, Answer>
  timestamp: number
}

const STORAGE_KEY = "penarol-evaluations"

export function saveEvaluation(data: Omit<SavedEvaluation, "id" | "timestamp">) {
  const evaluations = getEvaluations()

  const newEvaluation: SavedEvaluation = {
    ...data,
    id: crypto.randomUUID(),
    timestamp: Date.now(),
  }

  evaluations.push(newEvaluation)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(evaluations))
}

export function getEvaluations(): SavedEvaluation[] {
  if (typeof window === "undefined") return []

  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) return []

  try {
    return JSON.parse(stored)
  } catch {
    return []
  }
}
