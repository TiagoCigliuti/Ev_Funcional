"use client"

import React from "react"

import { useState, useEffect, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ArrowLeft, ArrowRight, Check, Upload, RotateCcw, Undo2, Play, Pause, Camera, Video, SkipBack, SkipForward } from "lucide-react"
import { evaluationTypes, type Answer, type EvaluationType, type Question } from "@/lib/evaluation-data"
import { saveEvaluation } from "@/lib/storage"
import { saveEvaluationSessionToFirestore } from "@/lib/firestoreEvaluaciones"
import { db } from "@/lib/firebase"
import { collection, getDocs, query } from "firebase/firestore"

type Step = "player-data" | "select-evaluation" | "leg-selection" | "questionnaire" | "leg-transition" | "summary"
type Leg = "derecha" | "izquierda"

interface PlayerData {
  name: string
  date: string
}

interface Jugador {
  id: string
  nombre?: string
  nombreCompleto?: string
  categoria: string
}

interface BKFOAnswers {
  leftCm: string
  rightCm: string
}

interface AngleAnswers {
  leftDeg: number | null
  rightDeg: number | null
}

interface Point {
  x: number
  y: number
}

interface EvaluationWizardProps {
  onBack: () => void
}

// Utility function to determine if an answer is acceptable
function isAnswerAcceptable(evaluationType: EvaluationType, question: Question, answer: string): boolean {
  // For BKFO numeric evaluation
  if (evaluationType === "BKFO" && question.isNumeric) {
    const numericValue = Number.parseFloat(answer)
    return !isNaN(numericValue) && numericValue <= 15
  }

  // For qualitative evaluations: check outcome from config
  if (question.opciones && question.opciones.length > 0) {
    const selectedOption = question.opciones.find((opt) => opt.id === answer)
    return selectedOption?.outcome === "good"
  }

  return false
}

export function EvaluationWizard({ onBack }: EvaluationWizardProps) {
  const [step, setStep] = useState<Step>("player-data")
  const [playerData, setPlayerData] = useState<PlayerData>({
    name: "",
    date: new Date().toISOString().split("T")[0],
  })
  const [selectedEvaluation, setSelectedEvaluation] = useState<EvaluationType | null>(null)
  const [answers, setAnswers] = useState<Record<string, Answer | string>>({})
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)

  const [firstLeg, setFirstLeg] = useState<Leg | null>(null)
  const [currentLeg, setCurrentLeg] = useState<Leg | null>(null)
  const [legAnswers, setLegAnswers] = useState<{
    derecha: Record<string, Answer | string>
    izquierda: Record<string, Answer | string>
  }>({
    derecha: {},
    izquierda: {},
  })

  const [bkfoAnswers, setBkfoAnswers] = useState<BKFOAnswers>({
    leftCm: "",
    rightCm: "",
  })

  // Angle measurement states
  const [angleAnswers, setAngleAnswers] = useState<AngleAnswers>({
    leftDeg: null,
    rightDeg: null,
  })
  const [uploadedImage, setUploadedImage] = useState<string | null>(null)
  const [uploadedVideo, setUploadedVideo] = useState<string | null>(null)
  const [isVideoPaused, setIsVideoPaused] = useState(false)
  const [videoFrameCaptured, setVideoFrameCaptured] = useState(false)
  const [videoCurrentTime, setVideoCurrentTime] = useState(0)
  const [videoDuration, setVideoDuration] = useState(0)
  const [point1, setPoint1] = useState<Point | null>(null)
  const [point2, setPoint2] = useState<Point | null>(null)
  const [currentAngle, setCurrentAngle] = useState<number | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const [jugadores, setJugadores] = useState<Jugador[]>([])
  const [loadingJugadores, setLoadingJugadores] = useState(true)
  const [selectedJugadorId, setSelectedJugadorId] = useState<string>("")
  const [categoriaFilter, setCategoriaFilter] = useState<string>("all")
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const getPlayerName = (jugador: Jugador) => jugador.nombreCompleto || jugador.nombre || "Sin nombre"

  // Get unique categories from jugadores
  const categorias = [...new Set(jugadores.map((j) => j.categoria))].sort()

  // Filter jugadores by selected category
  const filteredJugadores =
    categoriaFilter === "all" ? jugadores : jugadores.filter((j) => j.categoria === categoriaFilter)

  // Calculate AKE angle - internal angle between vertical (up) and the line P1->P2
  const calculateAngle = useCallback((p1: Point, p2: Point): number => {
    const vx = p2.x - p1.x
    const vy = p2.y - p1.y
    // In canvas, y increases downward, so "up" is negative y
    // atan2(vx, -vy) gives angle from the vertical UP direction
    const angleRad = Math.atan2(vx, -vy)
    const angleDeg = Math.abs(angleRad) * (180 / Math.PI)
    return Math.round(angleDeg * 10) / 10
  }, [])

  // Draw canvas with image, points and lines
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    const img = imageRef.current
    if (!canvas || !ctx || !img) return

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // Draw image
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

    // Draw P1 and vertical line
    if (point1) {
      // Vertical reference line through P1
      ctx.strokeStyle = "#FFD600"
      ctx.lineWidth = 2
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      ctx.moveTo(point1.x, 0)
      ctx.lineTo(point1.x, canvas.height)
      ctx.stroke()
      ctx.setLineDash([])

      // P1 marker
      ctx.fillStyle = "#FFD600"
      ctx.beginPath()
      ctx.arc(point1.x, point1.y, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = "#000"
      ctx.lineWidth = 2
      ctx.stroke()

      // Label P1
      ctx.fillStyle = "#FFD600"
      ctx.font = "bold 14px sans-serif"
      ctx.fillText("P1 (Rodilla)", point1.x + 12, point1.y - 12)
    }

    // Draw P2 and line from P1 to P2
    if (point1 && point2) {
      // Line from P1 to P2
      ctx.strokeStyle = "#00FF00"
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(point1.x, point1.y)
      ctx.lineTo(point2.x, point2.y)
      ctx.stroke()

      // P2 marker
      ctx.fillStyle = "#00FF00"
      ctx.beginPath()
      ctx.arc(point2.x, point2.y, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = "#000"
      ctx.lineWidth = 2
      ctx.stroke()

      // Label P2
      ctx.fillStyle = "#00FF00"
      ctx.font = "bold 14px sans-serif"
      ctx.fillText("P2 (Tobillo)", point2.x + 12, point2.y + 20)

      // Calculate and display angle
      const angle = calculateAngle(point1, point2)
      setCurrentAngle(angle)

      // Draw angle arc - internal angle between vertical UP and the leg line
      const radius = 40
      const verticalUpAngle = -Math.PI / 2 // vertical up in canvas coordinates
      const legAngle = Math.atan2(point2.y - point1.y, point2.x - point1.x)
      
      // Determine the correct direction for the arc (shortest path = internal angle)
      // If P2 is to the left of P1, draw counterclockwise; if right, draw clockwise
      const isP2Left = point2.x < point1.x
      
      ctx.strokeStyle = "#FF6600"
      ctx.lineWidth = 3
      ctx.beginPath()
      if (isP2Left) {
        // P2 is to the left, draw arc from leg to vertical (counterclockwise)
        ctx.arc(point1.x, point1.y, radius, legAngle, verticalUpAngle, false)
      } else {
        // P2 is to the right, draw arc from vertical to leg (clockwise)
        ctx.arc(point1.x, point1.y, radius, verticalUpAngle, legAngle, false)
      }
      ctx.stroke()

      // Display angle value
      ctx.fillStyle = "#FF6600"
      ctx.font = "bold 18px sans-serif"
      ctx.fillText(`${angle}°`, point1.x + radius + 5, point1.y - 5)
    }
  }, [point1, point2, calculateAngle])

  // Effect to redraw canvas when points change
  useEffect(() => {
    if (uploadedImage && imageRef.current) {
      drawCanvas()
    }
  }, [point1, point2, uploadedImage, drawCanvas])

  // Handle image upload
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string
      setUploadedImage(dataUrl)
      setPoint1(null)
      setPoint2(null)
      setCurrentAngle(null)

      // Load image and set canvas size
      const img = new Image()
      img.crossOrigin = "anonymous"
      img.onload = () => {
        imageRef.current = img
        const canvas = canvasRef.current
        const container = containerRef.current
        if (canvas && container) {
          // Scale image to fit container while maintaining aspect ratio
          const maxWidth = container.clientWidth
          const maxHeight = 500
          let width = img.width
          let height = img.height

          if (width > maxWidth) {
            height = (maxWidth / width) * height
            width = maxWidth
          }
          if (height > maxHeight) {
            width = (maxHeight / height) * width
            height = maxHeight
          }

          canvas.width = width
          canvas.height = height
          drawCanvas()
        }
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  }

  // Handle canvas click/touch for point selection
  const handleCanvasInteraction = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    let clientX: number
    let clientY: number

    if ("touches" in e) {
      clientX = e.touches[0].clientX
      clientY = e.touches[0].clientY
    } else {
      clientX = e.clientX
      clientY = e.clientY
    }

    // Map client coordinates to canvas coordinates
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const x = (clientX - rect.left) * scaleX
    const y = (clientY - rect.top) * scaleY

    if (!point1) {
      setPoint1({ x, y })
    } else if (!point2) {
      setPoint2({ x, y })
    }
  }

  // Reset points
  const resetPoints = () => {
    setPoint1(null)
    setPoint2(null)
    setCurrentAngle(null)
    drawCanvas()
  }

  // Undo last point
  const undoLastPoint = () => {
    if (point2) {
      setPoint2(null)
      setCurrentAngle(null)
    } else if (point1) {
      setPoint1(null)
    }
  }

  // Save angle for a leg
  const saveAngleForLeg = (leg: "left" | "right") => {
    if (currentAngle !== null) {
      setAngleAnswers((prev) => ({
        ...prev,
        [leg === "left" ? "leftDeg" : "rightDeg"]: currentAngle,
      }))
      // Reset for next measurement
      resetPoints()
    }
  }

  // Handle video upload
  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const videoUrl = URL.createObjectURL(file)
    setUploadedVideo(videoUrl)
    setUploadedImage(null)
    setVideoFrameCaptured(false)
    setIsVideoPaused(false)
    setPoint1(null)
    setPoint2(null)
    setCurrentAngle(null)
  }

  // Toggle video play/pause
  const toggleVideoPlayPause = () => {
    const video = videoRef.current
    if (!video) return

    if (video.paused) {
      video.play()
      setIsVideoPaused(false)
      setVideoFrameCaptured(false)
    } else {
      video.pause()
      setIsVideoPaused(true)
    }
  }

  // Capture current video frame to canvas
  const captureVideoFrame = () => {
    const video = videoRef.current
    const container = containerRef.current
    if (!video || !container) return

    // Pause video if playing
    if (!video.paused) {
      video.pause()
      setIsVideoPaused(true)
    }

    // Create a temporary canvas for capturing
    const tempCanvas = document.createElement("canvas")
    
    // Use actual video dimensions for capture
    const videoWidth = video.videoWidth
    const videoHeight = video.videoHeight
    
    if (videoWidth === 0 || videoHeight === 0) {
      console.log("[v0] Video dimensions not ready:", videoWidth, videoHeight)
      return
    }

    // Set temp canvas to video's natural size for best quality capture
    tempCanvas.width = videoWidth
    tempCanvas.height = videoHeight

    const tempCtx = tempCanvas.getContext("2d")
    if (!tempCtx) return

    // Draw video frame to temp canvas at full resolution
    tempCtx.drawImage(video, 0, 0, videoWidth, videoHeight)

    // Create an image from the captured frame
    const frameImage = new Image()
    frameImage.onload = () => {
      imageRef.current = frameImage
      
      // Now set up the visible canvas with proper scaling
      const canvas = canvasRef.current
      if (canvas) {
        const maxWidth = container.clientWidth
        const maxHeight = 500
        let width = videoWidth
        let height = videoHeight

        if (width > maxWidth) {
          height = (maxWidth / width) * height
          width = maxWidth
        }
        if (height > maxHeight) {
          width = (maxHeight / height) * width
          height = maxHeight
        }

        canvas.width = width
        canvas.height = height
        
        const ctx = canvas.getContext("2d")
        if (ctx) {
          ctx.drawImage(frameImage, 0, 0, width, height)
        }
      }
      
      setVideoFrameCaptured(true)
      setPoint1(null)
      setPoint2(null)
      setCurrentAngle(null)
    }
    
    // Use PNG format for better quality
    frameImage.src = tempCanvas.toDataURL("image/png")
  }

  // Reset video capture
  const resetVideoCapture = () => {
    setVideoFrameCaptured(false)
    setPoint1(null)
    setPoint2(null)
    setCurrentAngle(null)
  }

  // Clear all media
  const clearMedia = () => {
    setUploadedImage(null)
    setUploadedVideo(null)
    setVideoFrameCaptured(false)
    setIsVideoPaused(false)
    setVideoCurrentTime(0)
    setVideoDuration(0)
    setPoint1(null)
    setPoint2(null)
    setCurrentAngle(null)
    imageRef.current = null
  }

  // Step frame forward (approximately 1/30 second = ~33ms)
  const stepFrameForward = () => {
    const video = videoRef.current
    if (!video) return
    video.pause()
    setIsVideoPaused(true)
    const newTime = Math.min(video.duration, video.currentTime + 1 / 30)
    video.currentTime = newTime
    setVideoCurrentTime(newTime)
  }

  // Step frame backward
  const stepFrameBackward = () => {
    const video = videoRef.current
    if (!video) return
    video.pause()
    setIsVideoPaused(true)
    const newTime = Math.max(0, video.currentTime - 1 / 30)
    video.currentTime = newTime
    setVideoCurrentTime(newTime)
  }

  // Handle timeline seek
  const handleTimelineSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current
    if (!video) return
    const newTime = parseFloat(e.target.value)
    video.currentTime = newTime
    setVideoCurrentTime(newTime)
  }

  // Format time as mm:ss.ms
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    const ms = Math.floor((seconds % 1) * 100)
    return `${mins}:${secs.toString().padStart(2, "0")}.${ms.toString().padStart(2, "0")}`
  }

  // Handle click on video overlay canvas
  const handleVideoCanvasClick = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video || !isVideoPaused) return

    const rect = canvas.getBoundingClientRect()
    let clientX: number
    let clientY: number

    if ("touches" in e) {
      clientX = e.touches[0].clientX
      clientY = e.touches[0].clientY
    } else {
      clientX = e.clientX
      clientY = e.clientY
    }

    // Calculate position relative to canvas
    const x = clientX - rect.left
    const y = clientY - rect.top

    if (!point1) {
      setPoint1({ x, y })
    } else if (!point2) {
      setPoint2({ x, y })
    }
  }

  // Draw points and lines on video overlay canvas
  const drawVideoOverlay = useCallback(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return

    // Match canvas size to video display size
    const rect = video.getBoundingClientRect()
    canvas.width = rect.width
    canvas.height = rect.height

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // Clear canvas (transparent)
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // Draw P1 and vertical line
    if (point1) {
      // Vertical reference line through P1
      ctx.strokeStyle = "#FFD600"
      ctx.lineWidth = 2
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      ctx.moveTo(point1.x, 0)
      ctx.lineTo(point1.x, canvas.height)
      ctx.stroke()
      ctx.setLineDash([])

      // P1 marker
      ctx.fillStyle = "#FFD600"
      ctx.beginPath()
      ctx.arc(point1.x, point1.y, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = "#000"
      ctx.lineWidth = 2
      ctx.stroke()

      // Label P1
      ctx.fillStyle = "#FFD600"
      ctx.font = "bold 14px sans-serif"
      ctx.fillText("P1 (Rodilla)", point1.x + 12, point1.y - 12)
    }

    // Draw P2 and line from P1 to P2
    if (point1 && point2) {
      // Line from P1 to P2
      ctx.strokeStyle = "#00FF00"
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(point1.x, point1.y)
      ctx.lineTo(point2.x, point2.y)
      ctx.stroke()

      // P2 marker
      ctx.fillStyle = "#00FF00"
      ctx.beginPath()
      ctx.arc(point2.x, point2.y, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = "#000"
      ctx.lineWidth = 2
      ctx.stroke()

      // Label P2
      ctx.fillStyle = "#00FF00"
      ctx.font = "bold 14px sans-serif"
      ctx.fillText("P2 (Tobillo)", point2.x + 12, point2.y + 20)

      // Calculate and display angle
      const angle = calculateAngle(point1, point2)
      setCurrentAngle(angle)

      // Draw angle arc
      const radius = 40
      const verticalUpAngle = -Math.PI / 2
      const legAngle = Math.atan2(point2.y - point1.y, point2.x - point1.x)
      const isP2Left = point2.x < point1.x

      ctx.strokeStyle = "#FF6600"
      ctx.lineWidth = 3
      ctx.beginPath()
      if (isP2Left) {
        ctx.arc(point1.x, point1.y, radius, legAngle, verticalUpAngle, false)
      } else {
        ctx.arc(point1.x, point1.y, radius, verticalUpAngle, legAngle, false)
      }
      ctx.stroke()

      // Display angle value
      ctx.fillStyle = "#FF6600"
      ctx.font = "bold 18px sans-serif"
      ctx.fillText(`${angle}°`, point1.x + radius + 5, point1.y - 5)
    }
  }, [point1, point2, calculateAngle])

  // Effect to redraw video overlay when points change
  useEffect(() => {
    if (uploadedVideo && isVideoPaused) {
      drawVideoOverlay()
    }
  }, [point1, point2, uploadedVideo, isVideoPaused, drawVideoOverlay])

  useEffect(() => {
    const fetchJugadores = async () => {
      try {
        const q = query(collection(db, "jugadores"))
        const snapshot = await getDocs(q)
        const jugadoresData = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as Jugador[]

        jugadoresData.sort((a, b) => {
          const catA = a.categoria || ""
          const catB = b.categoria || ""
          if (catA !== catB) return catA.localeCompare(catB)
          const nameA = getPlayerName(a)
          const nameB = getPlayerName(b)
          return nameA.localeCompare(nameB)
        })

        setJugadores(jugadoresData)
      } catch (error) {
        console.error("Error fetching jugadores:", error)
      } finally {
        setLoadingJugadores(false)
      }
    }
    fetchJugadores()
  }, [])

  const handleJugadorSelect = (jugadorId: string) => {
    setSelectedJugadorId(jugadorId)
    const jugador = jugadores.find((j) => j.id === jugadorId)
    if (jugador) {
      setPlayerData((prev) => ({ ...prev, name: getPlayerName(jugador) }))
    }
  }

  const handlePlayerDataSubmit = () => {
    if (playerData.name.trim()) {
      setStep("select-evaluation")
    }
  }

  const handleEvaluationSelect = (type: EvaluationType) => {
    setSelectedEvaluation(type)
    setAnswers({})
    setCurrentQuestionIndex(0)
    setBkfoAnswers({ leftCm: "", rightCm: "" })
    setAngleAnswers({ leftDeg: null, rightDeg: null })
    setUploadedImage(null)
    setUploadedVideo(null)
    setVideoFrameCaptured(false)
    setIsVideoPaused(false)
    setPoint1(null)
    setPoint2(null)
    setCurrentAngle(null)

    if (type === "Sentadilla unipodal" || type === "Caída del cajón" || type === "Test de Thomas") {
      setFirstLeg(null)
      setCurrentLeg(null)
      setLegAnswers({ derecha: {}, izquierda: {} })
      setStep("leg-selection")
    } else if (type === "BKFO" || type === "Extensión de rodilla activa (AKE)") {
      // BKFO and Angle measurement go directly to questionnaire
      setStep("questionnaire")
    } else {
      setStep("questionnaire")
    }
  }

  const handleLegSelect = (leg: Leg) => {
    setFirstLeg(leg)
    setCurrentLeg(leg)
    setStep("questionnaire")
  }

  const handleAnswer = (answer: Answer | string) => {
    if (!selectedEvaluation) return

    const questions = evaluationTypes[selectedEvaluation]
    const currentQuestion = questions[currentQuestionIndex]

    if (
      (selectedEvaluation === "Sentadilla unipodal" ||
        selectedEvaluation === "Caída del cajón" ||
        selectedEvaluation === "Test de Thomas") &&
      currentLeg
    ) {
      setLegAnswers((prev) => ({
        ...prev,
        [currentLeg]: {
          ...prev[currentLeg],
          [currentQuestion.id]: answer,
        },
      }))
    } else if (selectedEvaluation !== "BKFO") {
      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: answer,
      }))
    }
  }

  const handleNext = () => {
    if (!selectedEvaluation) return

    const questions = evaluationTypes[selectedEvaluation]

    if (selectedEvaluation === "BKFO" || selectedEvaluation === "Extensión de rodilla activa (AKE)") {
      setStep("summary")
      return
    }

    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1)
    } else {
      if (
        (selectedEvaluation === "Sentadilla unipodal" ||
          selectedEvaluation === "Caída del cajón" ||
          selectedEvaluation === "Test de Thomas") &&
        currentLeg === firstLeg
      ) {
        setStep("leg-transition")
      } else {
        setStep("summary")
      }
    }
  }

  const handleLegTransitionNext = () => {
    if (!firstLeg) return
    const otherLeg: Leg = firstLeg === "derecha" ? "izquierda" : "derecha"
    setCurrentLeg(otherLeg)
    setCurrentQuestionIndex(0)
    setStep("questionnaire")
  }

  const saveToFirestoreAndLocal = async () => {
    if (!selectedEvaluation || !selectedJugadorId) return false

    setIsSaving(true)
    setSaveError(null)

    try {
      // Prepare data for Firestore
      const isBilateral =
        selectedEvaluation === "Sentadilla unipodal" ||
        selectedEvaluation === "Caída del cajón" ||
        selectedEvaluation === "Test de Thomas"

      const sessionId = await saveEvaluationSessionToFirestore({
        jugadorId: selectedJugadorId,
        evaluationType: selectedEvaluation,
        fecha: playerData.date,
        answers: answers as Record<string, string>,
        legAnswers: isBilateral
          ? {
              derecha: legAnswers.derecha as Record<string, string>,
              izquierda: legAnswers.izquierda as Record<string, string>,
            }
          : undefined,
        bkfoAnswers:
          selectedEvaluation === "BKFO"
            ? {
                leftCm: bkfoAnswers.leftCm ? Number.parseFloat(bkfoAnswers.leftCm) : null,
                rightCm: bkfoAnswers.rightCm ? Number.parseFloat(bkfoAnswers.rightCm) : null,
              }
            : undefined,
        angleAnswers:
          selectedEvaluation === "Extensión de rodilla activa (AKE)"
            ? {
                leftDeg: angleAnswers.leftDeg,
                rightDeg: angleAnswers.rightDeg,
              }
            : undefined,
      })

      if (!sessionId) {
        throw new Error("Failed to save to Firestore")
      }

      // Also save to localStorage for backwards compatibility
      const finalAnswers = isBilateral
        ? {
            pierna_derecha: legAnswers.derecha,
            pierna_izquierda: legAnswers.izquierda,
          }
        : selectedEvaluation === "BKFO"
          ? { bkfo_left: bkfoAnswers.leftCm, bkfo_right: bkfoAnswers.rightCm }
          : selectedEvaluation === "Extensión de rodilla activa (AKE)"
            ? { angle_left: angleAnswers.leftDeg, angle_right: angleAnswers.rightDeg }
            : answers

      saveEvaluation({
        ...playerData,
        evaluationType: selectedEvaluation,
        answers: finalAnswers as Record<string, Answer | string>,
      })

      return true
    } catch (error) {
      console.error("Error saving evaluation:", error)
      setSaveError("Error al guardar. Intente nuevamente.")
      return false
    } finally {
      setIsSaving(false)
    }
  }

  const resetState = () => {
    setPlayerData({ name: "", date: new Date().toISOString().split("T")[0] })
    setSelectedEvaluation(null)
    setAnswers({})
    setCurrentQuestionIndex(0)
    setFirstLeg(null)
    setCurrentLeg(null)
    setLegAnswers({ derecha: {}, izquierda: {} })
    setBkfoAnswers({ leftCm: "", rightCm: "" })
    setAngleAnswers({ leftDeg: null, rightDeg: null })
    setUploadedImage(null)
    setUploadedVideo(null)
    setVideoFrameCaptured(false)
    setIsVideoPaused(false)
    setPoint1(null)
    setPoint2(null)
    setCurrentAngle(null)
    setSelectedJugadorId("")
    setSaveError(null)
  }

  const handleSaveAndChangePlayer = async () => {
    const success = await saveToFirestoreAndLocal()
    if (success) {
      resetState()
      setStep("player-data")
    }
  }

  const handleSaveAndChangeEvaluation = async () => {
    const success = await saveToFirestoreAndLocal()
    if (success) {
      setSelectedEvaluation(null)
      setAnswers({})
      setCurrentQuestionIndex(0)
      setFirstLeg(null)
      setCurrentLeg(null)
      setLegAnswers({ derecha: {}, izquierda: {} })
      setBkfoAnswers({ leftCm: "", rightCm: "" })
      setSaveError(null)
      setStep("select-evaluation")
    }
  }

  const handleSaveAndGoHome = async () => {
    const success = await saveToFirestoreAndLocal()
    if (success) {
      resetState()
      setStep("player-data")
      onBack()
    }
  }

  if (step === "player-data") {
    return (
      <div className="min-h-screen bg-background p-4">
        <div className="max-w-2xl mx-auto pt-8">
          <Button variant="ghost" onClick={onBack} className="mb-6">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver
          </Button>

          <Card className="p-6 md:p-8">
            <h2 className="text-2xl font-bold text-primary mb-6">Datos del jugador</h2>

            <div className="space-y-6">
              {/* Category filter */}
              <div>
                <Label htmlFor="category-filter" className="text-base">
                  Filtrar por categoría
                </Label>
                <Select
                  value={categoriaFilter}
                  onValueChange={(value) => {
                    setCategoriaFilter(value)
                    setSelectedJugadorId("")
                    setPlayerData((prev) => ({ ...prev, name: "" }))
                  }}
                >
                  <SelectTrigger className="mt-2 h-12 text-lg">
                    <SelectValue placeholder="Todas las categorías" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" className="text-lg py-3">
                      Todas las categorías
                    </SelectItem>
                    {categorias.map((cat) => (
                      <SelectItem key={cat} value={cat} className="text-lg py-3">
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="player-select" className="text-base">
                  Seleccionar jugador *
                </Label>
                {loadingJugadores ? (
                  <div className="mt-2 h-12 flex items-center justify-center text-muted-foreground">
                    Cargando jugadores...
                  </div>
                ) : filteredJugadores.length === 0 ? (
                  <div className="mt-2 p-4 bg-secondary/50 rounded-lg text-center">
                    <p className="text-muted-foreground mb-2">
                      {jugadores.length === 0
                        ? "No hay jugadores registrados"
                        : "No hay jugadores en esta categoría"}
                    </p>
                    {jugadores.length === 0 && (
                      <Button variant="link" onClick={onBack} className="text-primary">
                        Ir a Gestión de jugadores para agregar
                      </Button>
                    )}
                  </div>
                ) : (
                  <Select value={selectedJugadorId} onValueChange={handleJugadorSelect}>
                    <SelectTrigger className="mt-2 h-12 text-lg">
                      <SelectValue placeholder="Seleccione un jugador" />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredJugadores.map((jugador) => (
                        <SelectItem key={jugador.id} value={jugador.id} className="text-lg py-3">
                          {getPlayerName(jugador)} ({jugador.categoria})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div>
                <Label htmlFor="date" className="text-base">
                  Fecha
                </Label>
                <Input
                  id="date"
                  type="date"
                  value={playerData.date}
                  onChange={(e) => setPlayerData((prev) => ({ ...prev, date: e.target.value }))}
                  className="mt-2 h-12 text-lg"
                />
              </div>

              <Button
                onClick={handlePlayerDataSubmit}
                disabled={!selectedJugadorId || !playerData.name.trim()}
                size="lg"
                className="w-full h-14 text-lg"
              >
                Continuar
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </div>
          </Card>
        </div>
      </div>
    )
  }

  if (step === "select-evaluation") {
    return (
      <div className="min-h-screen bg-background p-4">
        <div className="max-w-2xl mx-auto pt-8">
          <Button variant="ghost" onClick={() => setStep("player-data")} className="mb-6">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver
          </Button>

          <Card className="p-6 md:p-8">
            <h2 className="text-2xl font-bold text-primary mb-2">Seleccionar evaluación</h2>
            <p className="text-muted-foreground mb-6">Jugador: {playerData.name}</p>

            <div className="space-y-3">
              {Object.keys(evaluationTypes).map((type) => (
                <Button
                  key={type}
                  onClick={() => handleEvaluationSelect(type as EvaluationType)}
                  variant="secondary"
                  size="lg"
                  className="w-full h-16 text-lg justify-start"
                >
                  {type}
                </Button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    )
  }

  if (step === "leg-selection" && selectedEvaluation) {
    return (
      <div className="min-h-screen bg-background p-4">
        <div className="max-w-3xl mx-auto pt-8">
          <div className="mb-6">
            <Button variant="ghost" onClick={() => setStep("select-evaluation")}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver
            </Button>
          </div>

          <Card className="p-6 md:p-8">
            <h2 className="text-2xl font-bold text-primary mb-6">{selectedEvaluation}</h2>
            <p className="text-lg text-muted-foreground mb-8">¿Qué pierna querés evaluar primero?</p>

            <div className="space-y-4">
              <Button onClick={() => handleLegSelect("derecha")} size="lg" className="w-full h-16 text-lg">
                Pierna derecha
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
              <Button onClick={() => handleLegSelect("izquierda")} size="lg" className="w-full h-16 text-lg">
                Pierna izquierda
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </div>
          </Card>
        </div>
      </div>
    )
  }

  if (step === "leg-transition" && selectedEvaluation && firstLeg) {
    const otherLeg = firstLeg === "derecha" ? "izquierda" : "derecha"

    return (
      <div className="min-h-screen bg-background p-4">
        <div className="max-w-3xl mx-auto pt-8">
          <Card className="p-6 md:p-8 text-center">
            <h2 className="text-2xl font-bold text-primary mb-6">{selectedEvaluation}</h2>
            <p className="text-lg text-muted-foreground mb-8">
              Ahora evaluar la{" "}
              <span className="font-bold text-white">
                {otherLeg === "derecha" ? "pierna derecha" : "pierna izquierda"}
              </span>
              .
            </p>

            <Button onClick={handleLegTransitionNext} size="lg" className="w-full max-w-md h-16 text-lg">
              Continuar
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </Card>
        </div>
      </div>
    )
  }

  if (step === "questionnaire" && selectedEvaluation) {
    const questions = evaluationTypes[selectedEvaluation]
    const currentQuestion = questions[currentQuestionIndex]

    if (selectedEvaluation === "BKFO") {
      const canContinue = bkfoAnswers.leftCm.trim() !== "" && bkfoAnswers.rightCm.trim() !== ""

      return (
        <div className="min-h-screen bg-background p-4">
          <div className="max-w-3xl mx-auto pt-8">
            <div className="mb-6 flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep("select-evaluation")}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Volver
              </Button>
            </div>

            <Card className="p-6 md:p-8">
              <div className="mb-6">
                <h3 className="text-sm font-medium text-primary mb-1">{selectedEvaluation}</h3>
                <p className="text-xs text-muted-foreground">Jugador: {playerData.name}</p>
              </div>

              {(currentQuestion.vista || currentQuestion.región) && (
                <div className="flex gap-3 mb-6">
                  {currentQuestion.vista && (
                    <span className="px-5 py-2.5 bg-primary/20 text-primary text-base font-bold rounded-2xl uppercase tracking-wide">
                      Vista {currentQuestion.vista}
                    </span>
                  )}
                  {currentQuestion.región && (
                    <span className="px-5 py-2.5 bg-secondary text-secondary-foreground text-base font-bold rounded-2xl">
                      {currentQuestion.región}
                    </span>
                  )}
                </div>
              )}

              <div className="mb-8">
                <p className="text-3xl font-bold text-white leading-relaxed">{currentQuestion.description}</p>
              </div>

              <div className="space-y-6 mb-8">
                <div>
                  <Label htmlFor="bkfo-left" className="text-lg font-semibold text-white mb-2 block">
                    Izquierda (cm)
                  </Label>
                  <Input
                    id="bkfo-left"
                    type="number"
                    step="0.1"
                    placeholder="Ingresar distancia en cm"
                    value={bkfoAnswers.leftCm}
                    onChange={(e) => setBkfoAnswers((prev) => ({ ...prev, leftCm: e.target.value }))}
                    className="h-16 text-2xl text-center font-bold"
                  />
                </div>
                <div>
                  <Label htmlFor="bkfo-right" className="text-lg font-semibold text-white mb-2 block">
                    Derecha (cm)
                  </Label>
                  <Input
                    id="bkfo-right"
                    type="number"
                    step="0.1"
                    placeholder="Ingresar distancia en cm"
                    value={bkfoAnswers.rightCm}
                    onChange={(e) => setBkfoAnswers((prev) => ({ ...prev, rightCm: e.target.value }))}
                    className="h-16 text-2xl text-center font-bold"
                  />
                </div>
              </div>

              <Button onClick={handleNext} disabled={!canContinue} size="lg" className="w-full h-14 text-lg">
                Ver resumen
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Card>
          </div>
        </div>
      )
    }

    // Angle measurement UI
    if (selectedEvaluation === "Extensión de rodilla activa (AKE)") {
      const canContinue = angleAnswers.leftDeg !== null && angleAnswers.rightDeg !== null

      return (
        <div className="min-h-screen bg-background p-4">
          <div className="max-w-4xl mx-auto pt-8">
            <div className="mb-6 flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep("select-evaluation")}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Volver
              </Button>
            </div>

            <Card className="p-6 md:p-8">
              <div className="mb-6">
                <h3 className="text-sm font-medium text-primary mb-1">{selectedEvaluation}</h3>
                <p className="text-xs text-muted-foreground">Jugador: {playerData.name}</p>
              </div>

              <div className="flex gap-3 mb-6">
                <span className="px-5 py-2.5 bg-primary/20 text-primary text-base font-bold rounded-2xl uppercase tracking-wide">
                  Vista lateral
                </span>
                <span className="px-5 py-2.5 bg-secondary text-secondary-foreground text-base font-bold rounded-2xl">
                  Rodilla
                </span>
              </div>

              <div className="mb-6">
                <p className="text-2xl font-bold text-white leading-relaxed mb-2">
                  Subir una foto o video para medir el ángulo
                </p>
                <p className="text-muted-foreground">
                  {uploadedVideo 
                    ? "1. Pausar en el frame deseado → 2. Capturar frame → 3. Marcar puntos → 4. Guardar ángulo"
                    : "1. Subir imagen/video → 2. Click en rodilla (P1) → 3. Click en tobillo (P2) → 4. Guardar ángulo"}
                </p>
              </div>

              {/* Media upload options */}
              {!uploadedImage && !uploadedVideo && (
                <div className="mb-6 grid grid-cols-2 gap-4">
                  <label
                    htmlFor="image-upload-ake"
                    className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-primary/50 rounded-xl cursor-pointer hover:border-primary transition-colors"
                  >
                    <Upload className="h-10 w-10 text-primary mb-2" />
                    <span className="text-base font-semibold text-white">Subir imagen</span>
                    <span className="text-xs text-muted-foreground">JPG, PNG</span>
                    <input
                      id="image-upload-ake"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                  </label>
                  <label
                    htmlFor="video-upload-ake"
                    className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-blue-500/50 rounded-xl cursor-pointer hover:border-blue-500 transition-colors"
                  >
                    <Video className="h-10 w-10 text-blue-500 mb-2" />
                    <span className="text-base font-semibold text-white">Subir video</span>
                    <span className="text-xs text-muted-foreground">MP4, MOV</span>
                    <input
                      id="video-upload-ake"
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={handleVideoUpload}
                    />
                  </label>
                </div>
              )}

              {/* Video player with overlay canvas for marking */}
              {uploadedVideo && (
                <div className="mb-6">
                  <div ref={containerRef} className="relative w-full">
                    <video
                      ref={videoRef}
                      src={uploadedVideo}
                      className="w-full rounded-lg border border-border"
                      controls={false}
                      playsInline
                      onLoadedMetadata={() => {
                        if (videoRef.current) {
                          videoRef.current.currentTime = 0
                          setVideoDuration(videoRef.current.duration)
                        }
                      }}
                      onTimeUpdate={() => {
                        if (videoRef.current) {
                          setVideoCurrentTime(videoRef.current.currentTime)
                        }
                      }}
                    />
                    {/* Overlay canvas for drawing points on paused video */}
                    {isVideoPaused && (
                      <canvas
                        ref={canvasRef}
                        onClick={handleCanvasInteraction}
                        onTouchStart={handleCanvasInteraction}
                        className="absolute top-0 left-0 w-full h-full rounded-lg cursor-crosshair"
                        style={{ touchAction: "none" }}
                      />
                    )}
                  </div>

                  {/* Timeline / Progress bar */}
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-muted-foreground font-mono w-16">
                        {formatTime(videoCurrentTime)}
                      </span>
                      <input
                        type="range"
                        min="0"
                        max={videoDuration || 100}
                        step="0.001"
                        value={videoCurrentTime}
                        onChange={handleTimelineSeek}
                        className="flex-1 h-2 bg-secondary rounded-lg appearance-none cursor-pointer accent-primary"
                      />
                      <span className="text-xs text-muted-foreground font-mono w-16 text-right">
                        {formatTime(videoDuration)}
                      </span>
                    </div>
                  </div>

                  {/* Video controls */}
                  <div className="flex gap-2 mt-4 flex-wrap items-center justify-center">
                    <Button variant="secondary" onClick={stepFrameBackward} size="sm" title="Frame anterior">
                      <SkipBack className="h-4 w-4" />
                    </Button>
                    <Button variant="secondary" onClick={toggleVideoPlayPause} size="sm" className="min-w-[120px]">
                      {isVideoPaused ? (
                        <>
                          <Play className="h-4 w-4 mr-2" />
                          Reproducir
                        </>
                      ) : (
                        <>
                          <Pause className="h-4 w-4 mr-2" />
                          Pausar
                        </>
                      )}
                    </Button>
                    <Button variant="secondary" onClick={stepFrameForward} size="sm" title="Frame siguiente">
                      <SkipForward className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Point controls when paused */}
                  {isVideoPaused && (point1 || point2) && (
                    <div className="flex gap-3 mt-3 flex-wrap items-center justify-center">
                      <Button variant="secondary" onClick={resetPoints} size="sm">
                        <RotateCcw className="h-4 w-4 mr-2" />
                        Reiniciar puntos
                      </Button>
                      <Button variant="secondary" onClick={undoLastPoint} size="sm" disabled={!point1}>
                        <Undo2 className="h-4 w-4 mr-2" />
                        Deshacer
                      </Button>
                    </div>
                  )}

                  <div className="flex gap-3 mt-3 flex-wrap items-center justify-center">
                    <Button variant="outline" onClick={clearMedia} size="sm" className="bg-transparent">
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Cambiar archivo
                    </Button>
                  </div>

                  {!isVideoPaused && (
                    <p className="mt-3 text-sm text-muted-foreground text-center">
                      Pausa el video en el frame con mayor extensión de rodilla para marcar los puntos
                    </p>
                  )}
                  {isVideoPaused && !point1 && (
                    <p className="mt-3 text-sm text-primary text-center font-medium">
                      Video pausado. Toca sobre el video para marcar P1 (Rodilla)
                    </p>
                  )}
                  {isVideoPaused && point1 && !point2 && (
                    <p className="mt-3 text-sm text-primary text-center font-medium">
                      Ahora toca para marcar P2 (Tobillo)
                    </p>
                  )}

                  {/* Current angle display */}
                  {currentAngle !== null && (
                    <div className="mt-4 p-4 bg-primary/20 rounded-xl text-center">
                      <span className="text-3xl font-bold text-primary">{currentAngle}°</span>
                      <p className="text-sm text-muted-foreground mt-1">Ángulo medido</p>
                    </div>
                  )}

                  {/* Save buttons */}
                  {currentAngle !== null && (
                    <div className="grid grid-cols-2 gap-4 mt-4">
                      <Button
                        onClick={() => saveAngleForLeg("left")}
                        variant={angleAnswers.leftDeg !== null ? "secondary" : "default"}
                        size="lg"
                        className="h-14"
                      >
                        Guardar Izquierda
                        {angleAnswers.leftDeg !== null && (
                          <span className="ml-2 text-sm">({angleAnswers.leftDeg}°)</span>
                        )}
                      </Button>
                      <Button
                        onClick={() => saveAngleForLeg("right")}
                        variant={angleAnswers.rightDeg !== null ? "secondary" : "default"}
                        size="lg"
                        className="h-14"
                      >
                        Guardar Derecha
                        {angleAnswers.rightDeg !== null && (
                          <span className="ml-2 text-sm">({angleAnswers.rightDeg}°)</span>
                        )}
                      </Button>
                    </div>
                  )}

                  {/* Saved values display */}
                  {(angleAnswers.leftDeg !== null || angleAnswers.rightDeg !== null) && (
                    <div className="grid grid-cols-2 gap-4 mt-4">
                      <div
                        className={`p-4 rounded-xl text-center ${
                          angleAnswers.leftDeg !== null
                            ? angleAnswers.leftDeg <= 20
                              ? "bg-green-500/20 border border-green-500"
                              : "bg-red-500/20 border border-red-500"
                            : "bg-secondary"
                        }`}
                      >
                        <p className="text-sm text-muted-foreground mb-1">Izquierda</p>
                        <p className="text-2xl font-bold text-white">
                          {angleAnswers.leftDeg !== null ? `${angleAnswers.leftDeg}°` : "—"}
                        </p>
                      </div>
                      <div
                        className={`p-4 rounded-xl text-center ${
                          angleAnswers.rightDeg !== null
                            ? angleAnswers.rightDeg <= 20
                              ? "bg-green-500/20 border border-green-500"
                              : "bg-red-500/20 border border-red-500"
                            : "bg-secondary"
                        }`}
                      >
                        <p className="text-sm text-muted-foreground mb-1">Derecha</p>
                        <p className="text-2xl font-bold text-white">
                          {angleAnswers.rightDeg !== null ? `${angleAnswers.rightDeg}°` : "—"}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Canvas for measurement (image only) */}
              {uploadedImage && (
                <div className="mb-6">
                  <div ref={!uploadedVideo ? containerRef : undefined} className="relative w-full">
                    <canvas
                      ref={canvasRef}
                      onClick={handleCanvasInteraction}
                      onTouchStart={handleCanvasInteraction}
                      className="border border-border rounded-lg cursor-crosshair w-full"
                      style={{ touchAction: "none" }}
                    />
                  </div>

                  {/* Controls */}
                  <div className="flex gap-3 mt-4 flex-wrap">
                    <Button variant="secondary" onClick={resetPoints} size="sm">
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Reiniciar puntos
                    </Button>
                    <Button variant="secondary" onClick={undoLastPoint} size="sm" disabled={!point1}>
                      <Undo2 className="h-4 w-4 mr-2" />
                      Deshacer
                    </Button>
                    <label className="cursor-pointer">
                      <Button variant="outline" size="sm" asChild className="bg-transparent">
                        <span>
                          <Upload className="h-4 w-4 mr-2" />
                          Cambiar imagen
                        </span>
                      </Button>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageUpload}
                      />
                    </label>
                  </div>

                  {/* Current angle display */}
                  {currentAngle !== null && (
                    <div className="mt-4 p-4 bg-primary/20 rounded-xl text-center">
                      <span className="text-3xl font-bold text-primary">{currentAngle}°</span>
                      <p className="text-sm text-muted-foreground mt-1">Ángulo medido</p>
                    </div>
                  )}

                  {/* Save buttons */}
                  {currentAngle !== null && (
                    <div className="grid grid-cols-2 gap-4 mt-4">
                      <Button
                        onClick={() => saveAngleForLeg("left")}
                        variant={angleAnswers.leftDeg !== null ? "secondary" : "default"}
                        size="lg"
                        className="h-14"
                      >
                        Guardar Izquierda
                        {angleAnswers.leftDeg !== null && (
                          <span className="ml-2 text-sm">({angleAnswers.leftDeg}°)</span>
                        )}
                      </Button>
                      <Button
                        onClick={() => saveAngleForLeg("right")}
                        variant={angleAnswers.rightDeg !== null ? "secondary" : "default"}
                        size="lg"
                        className="h-14"
                      >
                        Guardar Derecha
                        {angleAnswers.rightDeg !== null && (
                          <span className="ml-2 text-sm">({angleAnswers.rightDeg}°)</span>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Saved values display */}
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="p-4 bg-secondary rounded-xl text-center">
                  <p className="text-sm text-muted-foreground mb-1">Izquierda</p>
                  <p className="text-2xl font-bold text-white">
                    {angleAnswers.leftDeg !== null ? `${angleAnswers.leftDeg}°` : "—"}
                  </p>
                </div>
                <div className="p-4 bg-secondary rounded-xl text-center">
                  <p className="text-sm text-muted-foreground mb-1">Derecha</p>
                  <p className="text-2xl font-bold text-white">
                    {angleAnswers.rightDeg !== null ? `${angleAnswers.rightDeg}°` : "—"}
                  </p>
                </div>
              </div>

              <Button onClick={handleNext} disabled={!canContinue} size="lg" className="w-full h-14 text-lg">
                Ver resumen
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Card>
          </div>
        </div>
      )
    }

    const currentAnswer =
      selectedEvaluation === "Sentadilla unipodal" ||
      selectedEvaluation === "Caída del cajón" ||
      selectedEvaluation === "Test de Thomas"
        ? currentLeg
          ? legAnswers[currentLeg][currentQuestion.id]
          : undefined
        : answers[currentQuestion.id]

    const isLastQuestion = currentQuestionIndex === questions.length - 1

    const hasOpciones = currentQuestion.opciones && currentQuestion.opciones.length > 0
    const isNumeric = currentQuestion.isNumeric === true

    return (
      <div className="min-h-screen bg-background p-4">
        <div className="max-w-3xl mx-auto pt-8">
          <div className="mb-6 flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={() => {
                if (
                  (selectedEvaluation === "Sentadilla unipodal" ||
                    selectedEvaluation === "Caída del cajón" ||
                    selectedEvaluation === "Test de Thomas") &&
                  currentQuestionIndex === 0 &&
                  currentLeg !== firstLeg
                ) {
                  setCurrentLeg(firstLeg)
                  setCurrentQuestionIndex(questions.length - 1)
                  setStep("questionnaire")
                } else if (
                  (selectedEvaluation === "Sentadilla unipodal" ||
                    selectedEvaluation === "Caída del cajón" ||
                    selectedEvaluation === "Test de Thomas") &&
                  currentQuestionIndex === 0 &&
                  currentLeg === firstLeg
                ) {
                  setStep("leg-selection")
                } else if (currentQuestionIndex > 0) {
                  setCurrentQuestionIndex((prev) => prev - 1)
                } else {
                  setStep("select-evaluation")
                }
              }}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver
            </Button>
            <span className="text-sm text-muted-foreground">
              {(selectedEvaluation === "Sentadilla unipodal" ||
                selectedEvaluation === "Caída del cajón" ||
                selectedEvaluation === "Test de Thomas") &&
                currentLeg && <span className="mr-2 font-semibold text-primary">Pierna {currentLeg} - </span>}
              Punto {currentQuestionIndex + 1} de {questions.length}
            </span>
          </div>

          <Card className="p-6 md:p-8">
            <div className="mb-6">
              <h3 className="text-sm font-medium text-primary mb-1">{selectedEvaluation}</h3>
              <p className="text-xs text-muted-foreground">Jugador: {playerData.name}</p>
            </div>

            {(currentQuestion.vista || currentQuestion.región) && (
              <div className="flex gap-3 mb-6">
                {currentQuestion.vista && (
                  <span className="px-5 py-2.5 bg-primary/20 text-primary text-base font-bold rounded-2xl uppercase tracking-wide">
                    Vista {currentQuestion.vista}
                  </span>
                )}
                {currentQuestion.región && (
                  <span className="px-5 py-2.5 bg-secondary text-secondary-foreground text-base font-bold rounded-2xl">
                    {currentQuestion.región}
                  </span>
                )}
              </div>
            )}

            <div className="mb-8">
              <p className="text-3xl font-bold text-white leading-relaxed">{currentQuestion.description}</p>
            </div>

            {isNumeric ? (
              <div className="space-y-6 mb-8">
                <Input
                  type="number"
                  step="0.1"
                  placeholder={currentQuestion.placeholder}
                  value={currentAnswer || ""}
                  onChange={(e) => handleAnswer(e.target.value)}
                  className="h-20 text-2xl text-center font-bold"
                />
              </div>
            ) : (
              <div className="space-y-3 mb-8">
                {hasOpciones ? (
                  currentQuestion.opciones!.map((option) => (
                    <Button
                      key={option.id}
                      onClick={() => handleAnswer(option.id)}
                      variant={currentAnswer === option.id ? "default" : "secondary"}
                      size="lg"
                      className="w-full h-16 text-lg justify-start"
                    >
                      {currentAnswer === option.id && <Check className="mr-2 h-5 w-5" />}
                      {option.label}
                    </Button>
                  ))
                ) : (
                  <>
                    <Button
                      onClick={() => handleAnswer("Adecuado")}
                      variant={currentAnswer === "Adecuado" ? "default" : "secondary"}
                      size="lg"
                      className="w-full h-16 text-lg"
                    >
                      {currentAnswer === "Adecuado" && <Check className="mr-2 h-5 w-5" />}
                      Adecuado
                    </Button>

                    <Button
                      onClick={() => handleAnswer("Compensado")}
                      variant={currentAnswer === "Compensado" ? "default" : "secondary"}
                      size="lg"
                      className="w-full h-16 text-lg"
                    >
                      {currentAnswer === "Compensado" && <Check className="mr-2 h-5 w-5" />}
                      Compensado
                    </Button>

                    <Button
                      onClick={() => handleAnswer("Dolor")}
                      variant={currentAnswer === "Dolor" ? "default" : "secondary"}
                      size="lg"
                      className="w-full h-16 text-lg"
                    >
                      {currentAnswer === "Dolor" && <Check className="mr-2 h-5 w-5" />}
                      Dolor
                    </Button>
                  </>
                )}
              </div>
            )}

            <Button onClick={handleNext} disabled={!currentAnswer} size="lg" className="w-full h-14 text-lg">
              {isLastQuestion ? "Ver resumen" : "Siguiente"}
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </Card>
        </div>
      </div>
    )
  }

  if (step === "summary" && selectedEvaluation) {
    const questions = evaluationTypes[selectedEvaluation]
    const isBilateral =
      selectedEvaluation === "Sentadilla unipodal" ||
      selectedEvaluation === "Caída del cajón" ||
      selectedEvaluation === "Test de Thomas"

    return (
      <div className="min-h-screen bg-background p-4">
        <div className="max-w-3xl mx-auto pt-8 pb-12">
          <Card className="p-6 md:p-8">
            <div className="mb-8 pb-6 border-b-2 border-border">
              <h2 className="text-3xl font-bold text-white mb-4">Resumen de evaluación</h2>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground text-lg">Jugador:</span>
                  <span className="font-bold text-white text-xl">{playerData.name}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground text-lg">Fecha:</span>
                  <span className="font-semibold text-white text-lg">
                    {new Date(playerData.date).toLocaleDateString("es-UY")}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground text-lg">Evaluación:</span>
                  <span className="font-semibold text-primary text-lg">{selectedEvaluation}</span>
                </div>
              </div>
            </div>

            {selectedEvaluation === "Extensión de rodilla activa (AKE)" ? (
              <div className="space-y-6 mb-8">
                <div className="space-y-3">
                  <div className="space-y-2">
                    <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                      Pierna izquierda
                    </div>
                    <div className="px-4 py-3 rounded-lg text-white font-semibold text-base bg-secondary">
                      {angleAnswers.leftDeg !== null ? `${angleAnswers.leftDeg}°` : "—"}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                      Pierna derecha
                    </div>
                    <div className="px-4 py-3 rounded-lg text-white font-semibold text-base bg-secondary">
                      {angleAnswers.rightDeg !== null ? `${angleAnswers.rightDeg}°` : "—"}
                    </div>
                  </div>
                </div>
              </div>
            ) : selectedEvaluation === "BKFO" ? (
              <div className="space-y-6 mb-8">
                <div className="space-y-3">
                  <div className="space-y-2">
                    <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                      Pierna izquierda
                    </div>
                    <div className="px-4 py-3 rounded-lg text-white font-semibold text-base bg-secondary">
                      {bkfoAnswers.leftCm} cm
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                      Pierna derecha
                    </div>
                    <div className="px-4 py-3 rounded-lg text-white font-semibold text-base bg-secondary">
                      {bkfoAnswers.rightCm} cm
                    </div>
                  </div>
                </div>
              </div>
            ) : isBilateral ? (
              <div className="space-y-8 mb-8">
                {/* Right leg */}
                <div>
                  <h3 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
                    <span className="px-4 py-2 bg-primary/30 rounded-xl">Pierna derecha</span>
                  </h3>
                  <div className="space-y-3">
                    {questions.map((question) => {
                      const answer = legAnswers.derecha[question.id]
                      let displayAnswer = answer as string
                      if (question.opciones) {
                        const selectedOption = question.opciones.find((opt) => opt.id === answer)
                        displayAnswer = selectedOption?.label || answer
                      }
                      if (question.isNumeric && displayAnswer) {
                        displayAnswer = `${displayAnswer} cm`
                      }

                      const acceptable = isAnswerAcceptable(selectedEvaluation, question, answer as string)

                      return (
                        <div key={`derecha-${question.id}`} className="space-y-2">
                          {question.región && (
                            <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                              {question.región}
                            </div>
                          )}
                          <div
                            className={`px-4 py-3 rounded-lg text-white font-semibold text-base ${
                              acceptable ? "bg-green-600" : "bg-red-600"
                            }`}
                          >
                            {displayAnswer}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Left leg */}
                <div>
                  <h3 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
                    <span className="px-4 py-2 bg-primary/30 rounded-xl">Pierna izquierda</span>
                  </h3>
                  <div className="space-y-3">
                    {questions.map((question) => {
                      const answer = legAnswers.izquierda[question.id]
                      let displayAnswer = answer as string
                      if (question.opciones) {
                        const selectedOption = question.opciones.find((opt) => opt.id === answer)
                        displayAnswer = selectedOption?.label || answer
                      }
                      if (question.isNumeric && displayAnswer) {
                        displayAnswer = `${displayAnswer} cm`
                      }

                      const acceptable = isAnswerAcceptable(selectedEvaluation, question, answer as string)

                      return (
                        <div key={`izquierda-${question.id}`} className="space-y-2">
                          {question.región && (
                            <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                              {question.región}
                            </div>
                          )}
                          <div
                            className={`px-4 py-3 rounded-lg text-white font-semibold text-base ${
                              acceptable ? "bg-green-600" : "bg-red-600"
                            }`}
                          >
                            {displayAnswer}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-6 mb-8">
                {(() => {
                  // Group questions by region
                  const regionGroups: Record<string, { question: Question; answer: string }[]> = {}

                  questions.forEach((question) => {
                    const answer = answers[question.id]
                    const region = question.región || "General"

                    if (!regionGroups[region]) {
                      regionGroups[region] = []
                    }

                    regionGroups[region].push({ question, answer: answer as string })
                  })

                  return Object.entries(regionGroups).map(([region, items]) => (
                    <div key={region}>
                      <h3 className="text-xl font-bold text-white mb-3">{region}</h3>
                      <div className="space-y-2">
                        {items.map(({ question, answer }) => {
                          let displayAnswer = answer
                          if (question.opciones) {
                            const selectedOption = question.opciones.find((opt) => opt.id === answer)
                            displayAnswer = selectedOption?.label || answer
                          }
                          if (question.isNumeric && displayAnswer) {
                            displayAnswer = `${displayAnswer} cm`
                          }

                          const acceptable = isAnswerAcceptable(selectedEvaluation, question, answer)

                          return (
                            <div
                              key={question.id}
                              className={`px-4 py-3 rounded-lg text-white font-semibold text-base ${
                                acceptable ? "bg-green-600" : "bg-red-600"
                              }`}
                            >
                              {displayAnswer}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))
                })()}
              </div>
            )}

            {saveError && (
              <div className="mb-4 p-4 bg-red-600/20 border border-red-600 rounded-lg text-red-400 text-center">
                {saveError}
              </div>
            )}

            <div className="space-y-3">
              <Button onClick={handleSaveAndChangePlayer} disabled={isSaving} size="lg" className="w-full h-14 text-lg">
                {isSaving ? "Guardando..." : "Guardar y evaluar otro jugador"}
              </Button>

              <Button
                onClick={handleSaveAndChangeEvaluation}
                disabled={isSaving}
                variant="secondary"
                size="lg"
                className="w-full h-14 text-lg"
              >
                {isSaving ? "Guardando..." : "Guardar y cambiar evaluación"}
              </Button>

              <Button
                onClick={handleSaveAndGoHome}
                disabled={isSaving}
                variant="outline"
                size="lg"
                className="w-full h-14 text-lg bg-transparent"
              >
                {isSaving ? "Guardando..." : "Guardar y volver a la página principal"}
              </Button>
            </div>
          </Card>
        </div>
      </div>
    )
  }

  return null
}
