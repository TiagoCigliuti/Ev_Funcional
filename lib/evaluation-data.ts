export type Answer = "Adecuado" | "Compensado" | "Dolor"

export type EvaluationType =
  | "Sentadilla overhead"
  | "Sentadilla unipodal"
  | "Caída del cajón"
  | "Test de Thomas"
  | "BKFO"
  | "Extensión de rodilla activa (AKE)"

export interface QuestionOption {
  id: string
  label: string
  outcome: "good" | "bad"
  side?: "izq" | "der" | "bilateral" | null
}

export interface Question {
  id: string
  title: string
  description: string
  vista?: "frontal" | "lateral"
  región?: string
  opciones?: QuestionOption[]
  isNumeric?: boolean
  isPhotoAngle?: boolean
  placeholder?: string
}

export const evaluationTypes: Record<EvaluationType, Question[]> = {
  "Sentadilla overhead": [
    // Vista frontal
    {
      id: "ohs_pies_rot_int",
      vista: "frontal",
      región: "Pies/tobillos",
      title: "Rotación interna de pies/tobillos",
      description: "Observar si durante la sentadilla los pies o tobillos giran hacia adentro.",
      opciones: [
        { id: "sin_rot_int", label: "Sin rotación interna", outcome: "good", side: null },
        { id: "rot_int_izq", label: "Rotación interna izquierda", outcome: "bad", side: "izq" },
        { id: "rot_int_der", label: "Rotación interna derecha", outcome: "bad", side: "der" },
        { id: "rot_int_bilateral", label: "Rotación interna bilateral", outcome: "bad", side: "bilateral" },
      ],
    },
    {
      id: "ohs_pies_rot_ext",
      vista: "frontal",
      región: "Pies/tobillos",
      title: "Rotación externa de pies/tobillos",
      description: "Observar si durante la sentadilla los pies o tobillos giran hacia afuera.",
      opciones: [
        { id: "sin_rot_ext", label: "Sin rotación externa", outcome: "good", side: null },
        { id: "rot_ext_izq", label: "Rotación externa izquierda", outcome: "bad", side: "izq" },
        { id: "rot_ext_der", label: "Rotación externa derecha", outcome: "bad", side: "der" },
        { id: "rot_ext_bilateral", label: "Rotación externa bilateral", outcome: "bad", side: "bilateral" },
      ],
    },
    {
      id: "ohs_rodillas_valgo",
      vista: "frontal",
      región: "Rodillas",
      title: "Rodillas hacia adentro (valgo dinámico)",
      description: "Observar si las rodillas se desplazan hacia adentro respecto a la línea del pie.",
      opciones: [
        { id: "sin_valgo", label: "Sin valgo", outcome: "good", side: null },
        { id: "valgo_izq", label: "Valgo izquierda", outcome: "bad", side: "izq" },
        { id: "valgo_der", label: "Valgo derecha", outcome: "bad", side: "der" },
        { id: "valgo_bilateral", label: "Valgo bilateral", outcome: "bad", side: "bilateral" },
      ],
    },
    {
      id: "ohs_rodillas_varo",
      vista: "frontal",
      región: "Rodillas",
      title: "Rodillas hacia afuera (varo dinámico)",
      description: "Observar si las rodillas se separan hacia afuera respecto a la línea del pie.",
      opciones: [
        { id: "sin_varo", label: "Sin varo", outcome: "good", side: null },
        { id: "varo_izq", label: "Varo izquierda", outcome: "bad", side: "izq" },
        { id: "varo_der", label: "Varo derecha", outcome: "bad", side: "der" },
        { id: "varo_bilateral", label: "Varo bilateral", outcome: "bad", side: "bilateral" },
      ],
    },
    // Vista lateral
    {
      id: "ohs_tronco_tibia",
      vista: "lateral",
      región: "Tronco/tibia",
      title: "Inclinación de tronco",
      description: "Observar si la inclinación del tronco es excesiva y se pierde el paralelismo con la tibia.",
      opciones: [
        { id: "tronco_paralelo", label: "Paralelismo adecuado", outcome: "good", side: null },
        { id: "tronco_excesivo", label: "Inclinación excesiva del tronco", outcome: "bad", side: null },
      ],
    },
    {
      id: "ohs_lumbares",
      vista: "lateral",
      región: "Lumbares",
      title: "Arco lumbar",
      description: "Observar si se arquea en exceso la zona baja de la espalda (hiperlordosis).",
      opciones: [
        { id: "lumbar_neutro", label: "Lumbares neutras", outcome: "good", side: null },
        { id: "lumbar_aumentado", label: "Aumento del arco lumbar", outcome: "bad", side: null },
      ],
    },
    {
      id: "ohs_hombros_brazos",
      vista: "lateral",
      región: "Hombros/brazos",
      title: "Alineación de brazos",
      description:
        "Observar si los brazos pierden altura y se van hacia adelante, sin poder mantener la alineación con el tronco.",
      opciones: [
        { id: "brazos_alineados", label: "Brazos alineados con el tronco", outcome: "good", side: null },
        { id: "brazos_adelantados", label: "Brazos adelantados / descienden", outcome: "bad", side: null },
      ],
    },
  ],
  "Sentadilla unipodal": [
    {
      id: "su_rodilla",
      vista: "frontal",
      región: "Rodilla",
      title: "Rodilla",
      description: "Observar la alineación de la rodilla durante la sentadilla.",
      opciones: [
        { id: "rodilla_alineada", label: "Rodilla alineada", outcome: "good", side: null },
        { id: "rodilla_adentro", label: "Rodilla se desplaza hacia adentro", outcome: "bad", side: null },
        { id: "rodilla_afuera", label: "Rodilla se desplaza hacia afuera", outcome: "bad", side: null },
      ],
    },
    {
      id: "su_cadera",
      vista: "frontal",
      región: "Cadera",
      title: "Cadera",
      description: "Observar si la pelvis se mantiene alineada o cae hacia algún lado.",
      opciones: [
        { id: "cadera_alineada", label: "Cadera alineada", outcome: "good", side: null },
        { id: "cadera_caida_apoyo", label: "Cae hacia la pierna que ejecuta", outcome: "bad", side: null },
        { id: "cadera_caida_libre", label: "Cae hacia la pierna libre", outcome: "bad", side: null },
      ],
    },
    {
      id: "su_tronco",
      vista: "frontal",
      región: "Tronco",
      title: "Tronco",
      description: "Observar si el tronco rota o se inclina hacia alguno de los lados.",
      opciones: [
        { id: "tronco_alineado", label: "Tronco alineado", outcome: "good", side: null },
        { id: "tronco_rot_apoyo", label: "Rota hacia la pierna que ejecuta", outcome: "bad", side: null },
        { id: "tronco_rot_libre", label: "Rota hacia la pierna libre", outcome: "bad", side: null },
      ],
    },
  ],
  "Caída del cajón": [
    {
      id: "cc_global_alineacion",
      vista: "frontal",
      región: "Pie / rodilla / cadera",
      title: "Alineación global pie/rodilla/cadera",
      description:
        "Observar si el pie, la rodilla y la cadera se mantienen alineados al entrar en contacto con el suelo.",
      opciones: [
        { id: "global_alineado", label: "Se mantienen alineados", outcome: "good", side: null },
        { id: "global_no_alineado", label: "Se pierde la alineación", outcome: "bad", side: null },
      ],
    },
    {
      id: "cc_pie",
      vista: "frontal",
      región: "Pie",
      title: "Pie",
      description: "Observar la posición del pie al contacto con el suelo.",
      opciones: [
        { id: "pie_alineado", label: "Pie alineado", outcome: "good", side: null },
        { id: "pie_adentro", label: "Pie rota hacia adentro", outcome: "bad", side: null },
        { id: "pie_afuera", label: "Pie rota hacia afuera", outcome: "bad", side: null },
      ],
    },
    {
      id: "cc_rodilla_frontal",
      vista: "frontal",
      región: "Rodilla",
      title: "Rodilla",
      description: "Observar la alineación de la rodilla respecto al pie al entrar en contacto con el suelo.",
      opciones: [
        { id: "rodilla_alineada", label: "Rodilla alineada", outcome: "good", side: null },
        { id: "rodilla_adentro", label: "Rodilla se desplaza hacia adentro", outcome: "bad", side: null },
        { id: "rodilla_afuera", label: "Rodilla se desplaza hacia afuera", outcome: "bad", side: null },
      ],
    },
    {
      id: "cc_cadera_frontal",
      vista: "frontal",
      región: "Cadera",
      title: "Cadera",
      description: "Observar si la pelvis se mantiene alineada o cae hacia algún lado durante el aterrizaje.",
      opciones: [
        { id: "cadera_alineada", label: "Cadera alineada", outcome: "good", side: null },
        { id: "cadera_caida_apoyo", label: "Cae hacia la pierna que ejecuta", outcome: "bad", side: null },
        { id: "cadera_caida_libre", label: "Cae hacia la pierna libre", outcome: "bad", side: null },
      ],
    },
    {
      id: "cc_rodilla_lateral",
      vista: "lateral",
      región: "Rodilla",
      title: "Rodilla",
      description:
        "Observar cómo se comporta la rodilla al hacer contacto con el suelo: si permanece rígida o si flexiona para absorber el impacto.",
      opciones: [
        { id: "rodilla_flexiona", label: "Rodilla flexiona y absorbe el impacto", outcome: "good", side: null },
        { id: "rodilla_rigida", label: "Rodilla demasiado extendida", outcome: "bad", side: null },
      ],
    },
    {
      id: "cc_cadera_lateral",
      vista: "lateral",
      región: "Cadera",
      title: "Cadera",
      description: "Observar si la cadera permanece rígida o si flexiona para ayudar a amortiguar el impacto.",
      opciones: [
        { id: "cadera_flexiona", label: "Cadera flexiona y absorbe el impacto", outcome: "good", side: null },
        { id: "cadera_rigida", label: "Cadera demasiado extendida", outcome: "bad", side: null },
      ],
    },
    {
      id: "cc_tronco_lateral",
      vista: "lateral",
      región: "Tronco",
      title: "Tronco",
      description: "Observar la inclinación del tronco al entrar en contacto con el suelo.",
      opciones: [
        { id: "tronco_alineado", label: "Tronco alineado", outcome: "good", side: null },
        { id: "tronco_adelante", label: "Tronco se inclina hacia adelante", outcome: "bad", side: null },
      ],
    },
  ],
  "Test de Thomas": [
    {
      id: "thomas_muslo_rodilla",
      vista: "lateral",
      región: "Muslo / rodilla",
      title: "Muslo / rodilla",
      description: "Observar si la rodilla se eleva o mantiene su posición durante la prueba.",
      opciones: [
        { id: "rodilla_posicion", label: "La rodilla mantiene su posición", outcome: "good", side: null },
        { id: "rodilla_arriba", label: "La rodilla se desplaza hacia arriba", outcome: "bad", side: null },
      ],
    },
    {
      id: "thomas_pierna_pie",
      vista: "lateral",
      región: "Pierna / pie",
      title: "Pierna / pie",
      description: "Observar si el pie se desplaza hacia adelante o mantiene su posición.",
      opciones: [
        { id: "pie_posicion", label: "El pie mantiene su posición", outcome: "good", side: null },
        { id: "pie_adelante", label: "El pie se desplaza hacia adelante", outcome: "bad", side: null },
      ],
    },
  ],
  BKFO: [
    {
      id: "bkfo_medicion",
      vista: "frontal",
      región: "Medición",
      title: "Medición BKFO",
      description:
        "Medir la distancia desde la cara externa de la rodilla (cabeza del peroné) hasta la base de la camilla o el suelo.",
      isNumeric: true,
      placeholder: "Ingresar distancia en cm",
    },
  ],
  "Extensión de rodilla activa (AKE)": [
    {
      id: "ake_angulo",
      vista: "lateral",
      región: "Rodilla",
      title: "Ángulo de extensión activa de rodilla (AKE)",
      description:
        "Subir una foto y marcar dos puntos: primero el punto medio de la rodilla (P1), luego el tobillo (P2). Se calculará el ángulo de extensión activa de rodilla.",
      isNumeric: true,
      isPhotoAngle: true,
      placeholder: "Ángulo en grados",
    },
  ],
}
