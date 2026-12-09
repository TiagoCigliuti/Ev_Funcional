import { db, auth } from "@/lib/firebase"
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  writeBatch,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore"
import { evaluationTypes, type EvaluationType } from "@/lib/evaluation-data"

interface BKFOAnswer {
  leftCm: number | null
  rightCm: number | null
}

interface AngleAnswer {
  leftDeg: number | null
  rightDeg: number | null
}

interface SaveEvaluationParams {
  jugadorId: string
  evaluationType: EvaluationType
  fecha: string
  answers: Record<string, string>
  legAnswers?: {
    derecha: Record<string, string>
    izquierda: Record<string, string>
  }
  bkfoAnswers?: BKFOAnswer
  angleAnswers?: AngleAnswer
}

export interface FirestoreEvaluation {
  id: string
  jugadorId: string
  jugadorNombreSnapshot: string
  categoriaSnapshot: string
  evaluationType: EvaluationType
  fecha: string
  createdAt: Date | null
  updatedAt: Date | null
  resumen: {
    totalItems: number
    countNegativo: number
    countPositivo: number
  } | null
}

export interface FirestoreEvaluationItem {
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
  leftDeg?: number | null
  rightDeg?: number | null
  // Legacy fields (read-only, for old data)
  leg?: string
  side?: string | null
  pierna?: string | null
  updatedAt: Date | null
}

export async function getEvaluationsFromFirestore(): Promise<FirestoreEvaluation[]> {
  const user = auth.currentUser
  if (!user) {
    console.error("User not authenticated")
    return []
  }

  try {
    const evaluacionesRef = collection(db, "evaluaciones")
    const q = query(evaluacionesRef, orderBy("createdAt", "desc"))
    const snapshot = await getDocs(q)

    const evaluations: FirestoreEvaluation[] = snapshot.docs.map((doc) => {
      const data = doc.data()
      return {
        id: doc.id,
        jugadorId: data.jugadorId,
        jugadorNombreSnapshot: data.jugadorNombreSnapshot,
        categoriaSnapshot: data.categoriaSnapshot,
        evaluationType: data.evaluationType,
        fecha: data.fecha,
        createdAt: data.createdAt?.toDate() || null,
        updatedAt: data.updatedAt?.toDate() || null,
        resumen: data.resumen,
      }
    })

    return evaluations
  } catch (error) {
    console.error("Error fetching evaluations from Firestore:", error)
    return []
  }
}

export async function getEvaluationItemsFromFirestore(evaluationId: string): Promise<FirestoreEvaluationItem[]> {
  const user = auth.currentUser
  if (!user) {
    console.error("User not authenticated")
    return []
  }

  try {
    const itemsRef = collection(db, "evaluaciones", evaluationId, "items")
    const snapshot = await getDocs(itemsRef)

    const items: FirestoreEvaluationItem[] = snapshot.docs.map((doc) => {
      const data = doc.data()
      return {
        id: doc.id,
        questionId: data.questionId,
        questionTitle: data.questionTitle,
        vista: data.vista,
        region: data.region,
        optionId: data.optionId,
        optionLabel: data.optionLabel,
        outcome: data.outcome,
        Pierna: data.Pierna || "",
        interpretacion: data.interpretacion,
        answerRaw: data.answerRaw,
        leftCm: data.leftCm,
        rightCm: data.rightCm,
        leftDeg: data.leftDeg,
        rightDeg: data.rightDeg,
        leg: data.leg,
        side: data.side,
        pierna: data.pierna,
        updatedAt: data.updatedAt?.toDate() || null,
      }
    })

    return items
  } catch (error) {
    console.error("Error fetching evaluation items from Firestore:", error)
    return []
  }
}

function mapSideToPierna(side: "izq" | "der" | "bilateral" | null | undefined): string {
  if (side === "izq") return "Izquierda"
  if (side === "der") return "Derecha"
  if (side === "bilateral") return "Ambas"
  return ""
}

function mapLegToPierna(leg: string | undefined): string {
  if (leg === "izquierda") return "Izquierda"
  if (leg === "derecha") return "Derecha"
  return ""
}

function computeInterpretacion(outcome: "good" | "bad" | null): string | null {
  if (outcome === "good") return "Negativo"
  if (outcome === "bad") return "Positivo"
  return null
}

export async function saveEvaluationSessionToFirestore(params: SaveEvaluationParams): Promise<string | null> {
  const { jugadorId, evaluationType, fecha, answers, legAnswers, bkfoAnswers, angleAnswers } = params

  // Ensure user is authenticated
  const user = auth.currentUser
  if (!user) {
    console.error("User not authenticated")
    return null
  }

  try {
    // Get player snapshot
    const jugadorDoc = await getDoc(doc(db, "jugadores", jugadorId))
    if (!jugadorDoc.exists()) {
      console.error("Jugador not found")
      return null
    }
    const jugadorData = jugadorDoc.data()
    const jugadorNombreSnapshot = jugadorData.nombreCompleto || jugadorData.nombre || "Sin nombre"
    const categoriaSnapshot = jugadorData.categoria || ""

    const questions = evaluationTypes[evaluationType]
    const batch = writeBatch(db)

    // Create session document
    const sessionRef = doc(collection(db, "evaluaciones"))
    const sessionId = sessionRef.id

    let countNegativo = 0
    let countPositivo = 0
    let totalItems = 0

    const itemsData: Array<{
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
      leftDeg?: number | null
      rightDeg?: number | null
    }> = []

    if (evaluationType === "BKFO" && bkfoAnswers) {
      const question = questions[0]
      itemsData.push({
        questionId: question.id,
        questionTitle: question.title,
        vista: question.vista || null,
        region: question.región || null,
        optionId: null,
        optionLabel: null,
        outcome: null,
        Pierna: "",
        interpretacion: null,
        answerRaw: bkfoAnswers,
        leftCm: bkfoAnswers.leftCm,
        rightCm: bkfoAnswers.rightCm,
      })
      totalItems = 1
    } else if (evaluationType === "Extensión de rodilla activa (AKE)" && angleAnswers) {
      const question = questions[0]
      itemsData.push({
        questionId: question.id,
        questionTitle: question.title,
        vista: question.vista || null,
        region: question.región || null,
        optionId: null,
        optionLabel: null,
        outcome: null,
        Pierna: "",
        interpretacion: null,
        answerRaw: angleAnswers,
        leftDeg: angleAnswers.leftDeg,
        rightDeg: angleAnswers.rightDeg,
      })
      totalItems = 1
    } else if (
      legAnswers &&
      (evaluationType === "Sentadilla unipodal" ||
        evaluationType === "Caída del cajón" ||
        evaluationType === "Test de Thomas")
    ) {
      for (const leg of ["derecha", "izquierda"] as const) {
        const legAnswerMap = legAnswers[leg]
        const pierna = mapLegToPierna(leg)

        for (const question of questions) {
          const answerId = legAnswerMap[question.id]
          if (!answerId) continue

          const option = question.opciones?.find((opt) => opt.id === answerId)
          const outcome = option?.outcome || null
          const interpretacion = computeInterpretacion(outcome)

          if (interpretacion === "Negativo") countNegativo++
          else if (interpretacion === "Positivo") countPositivo++
          totalItems++

          itemsData.push({
            questionId: question.id,
            questionTitle: question.title,
            vista: question.vista || null,
            region: question.región || null,
            optionId: option?.id || null,
            optionLabel: option?.label || null,
            outcome,
            Pierna: pierna,
            interpretacion,
            answerRaw: answerId,
          })
        }
      }
    } else {
      for (const question of questions) {
        const answerId = answers[question.id]
        if (!answerId) continue

        const option = question.opciones?.find((opt) => opt.id === answerId)
        const outcome = option?.outcome || null
        const side = option?.side || null
        const pierna = mapSideToPierna(side)
        const interpretacion = computeInterpretacion(outcome)

        if (interpretacion === "Negativo") countNegativo++
        else if (interpretacion === "Positivo") countPositivo++
        totalItems++

        itemsData.push({
          questionId: question.id,
          questionTitle: question.title,
          vista: question.vista || null,
          region: question.región || null,
          optionId: option?.id || null,
          optionLabel: option?.label || null,
          outcome,
          Pierna: pierna,
          interpretacion,
          answerRaw: answerId,
        })
      }
    }

    batch.set(sessionRef, {
      jugadorId,
      jugadorNombreSnapshot,
      categoriaSnapshot,
      evaluationType,
      fecha,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      resumen:
        evaluationType !== "BKFO"
          ? {
              totalItems,
              countNegativo,
              countPositivo,
            }
          : null,
    })

    for (const itemData of itemsData) {
      const itemRef = doc(collection(db, "evaluaciones", sessionId, "items"))
      batch.set(itemRef, {
        ...itemData,
        createdAt: serverTimestamp(),
      })
    }

    await batch.commit()
    return sessionId
  } catch (error) {
    console.error("Error saving evaluation to Firestore:", error)
    return null
  }
}

export async function deleteEvaluationFromFirestore(evaluationId: string): Promise<boolean> {
  const user = auth.currentUser
  if (!user) {
    console.error("User not authenticated")
    return false
  }

  try {
    const itemsRef = collection(db, "evaluaciones", evaluationId, "items")
    const itemsSnapshot = await getDocs(itemsRef)
    const batch = writeBatch(db)

    itemsSnapshot.docs.forEach((itemDoc) => {
      batch.delete(itemDoc.ref)
    })

    batch.delete(doc(db, "evaluaciones", evaluationId))

    await batch.commit()
    return true
  } catch (error) {
    console.error("Error deleting evaluation from Firestore:", error)
    return false
  }
}

export async function updateEvaluationItemInFirestore(
  evaluationId: string,
  itemId: string,
  newOptionId: string,
  newOptionLabel: string,
  newOutcome: "good" | "bad" | null,
  newSide: "izq" | "der" | "bilateral" | null,
  evaluationType: EvaluationType,
): Promise<boolean> {
  const user = auth.currentUser
  if (!user) {
    console.error("User not authenticated")
    return false
  }

  try {
    const Pierna = mapSideToPierna(newSide)
    const interpretacion = computeInterpretacion(newOutcome)
    const itemRef = doc(db, "evaluaciones", evaluationId, "items", itemId)

    await updateDoc(itemRef, {
      optionId: newOptionId,
      optionLabel: newOptionLabel,
      outcome: newOutcome,
      Pierna,
      interpretacion,
      answerRaw: newOptionId,
      updatedAt: serverTimestamp(),
    })

    await recalculateEvaluationSummary(evaluationId)

    return true
  } catch (error) {
    console.error("Error updating evaluation item in Firestore:", error)
    return false
  }
}

export async function updateBKFOItemInFirestore(
  evaluationId: string,
  itemId: string,
  leftCm: number | null,
  rightCm: number | null,
): Promise<boolean> {
  const user = auth.currentUser
  if (!user) {
    console.error("User not authenticated")
    return false
  }

  try {
    const itemRef = doc(db, "evaluaciones", evaluationId, "items", itemId)

    await updateDoc(itemRef, {
      leftCm,
      rightCm,
      answerRaw: { leftCm, rightCm },
      updatedAt: serverTimestamp(),
    })

    return true
  } catch (error) {
    console.error("Error updating BKFO item in Firestore:", error)
    return false
  }
}

export async function updateAngleItemInFirestore(
  evaluationId: string,
  itemId: string,
  leftDeg: number | null,
  rightDeg: number | null,
): Promise<boolean> {
  const user = auth.currentUser
  if (!user) {
    console.error("User not authenticated")
    return false
  }

  try {
    const itemRef = doc(db, "evaluaciones", evaluationId, "items", itemId)

    await updateDoc(itemRef, {
      leftDeg,
      rightDeg,
      answerRaw: { leftDeg, rightDeg },
      updatedAt: serverTimestamp(),
    })

    return true
  } catch (error) {
    console.error("Error updating Angle item in Firestore:", error)
    return false
  }
}

async function recalculateEvaluationSummary(evaluationId: string): Promise<void> {
  try {
    const itemsRef = collection(db, "evaluaciones", evaluationId, "items")
    const snapshot = await getDocs(itemsRef)

    let countNegativo = 0
    let countPositivo = 0
    let totalItems = 0

    snapshot.docs.forEach((doc) => {
      const data = doc.data()
      if (data.interpretacion === "Negativo") countNegativo++
      else if (data.interpretacion === "Positivo") countPositivo++
      totalItems++
    })

    const evalRef = doc(db, "evaluaciones", evaluationId)
    await updateDoc(evalRef, {
      resumen: {
        totalItems,
        countNegativo,
        countPositivo,
      },
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    console.error("Error recalculating evaluation summary:", error)
  }
}
