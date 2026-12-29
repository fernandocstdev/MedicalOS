import type { FormDefinition, FormField } from './form';

/**
 * Formularios de fábrica, por clave de especialidad (`specialtyKey`). Cada clínica recibe una copia la primera vez que
 * se usa. Para cambiar uno: súbele `version`; la clínica publica la nueva sola y las consultas anteriores conservan la suya.
 * Una clave no se reutiliza con otro tipo, unidad o significado.
 *
 * No repiten lo que ya tiene toda consulta (motivo, padecimiento, exploración, plan, diagnósticos, signos vitales) ni
 * los antecedentes de la ficha.
 */
export interface BaseForm { version: number; definition: FormDefinition }

const area = (key: string, label: string, hint?: string): FormField => ({ type: 'textarea', key, label, max: 2000, ...(hint ? { hint } : {}) });
const number = (key: string, label: string, unit: string | undefined, min: number, max: number, decimals = 0, hint?: string): FormField =>
  ({ type: 'number', key, label, ...(unit ? { unit } : {}), min, max, decimals, ...(hint ? { hint } : {}) });
const select = (key: string, label: string, options: string[]): FormField => ({ type: 'select', key, label, options });
const multiselect = (key: string, label: string, options: string[]): FormField => ({ type: 'multiselect', key, label, options });
const scale = (key: string, label: string, minLabel: string, maxLabel: string, max = 10, hint?: string): FormField =>
  ({ type: 'scale', key, label, min: 0, max, minLabel, maxLabel, ...(hint ? { hint } : {}) });

const ADHERENCE = ['Buena', 'Regular', 'Mala', 'No aplica'];

export const BASE_FORMS: Record<string, BaseForm> = {
  'medicina general': {
    version: 1,
    definition: { sections: [
      { title: 'Síntoma principal', fields: [
        number('symptom_days', 'Días de evolución', 'días', 0, 3650),
        scale('pain_level', 'Intensidad del dolor', 'Sin dolor', 'El peor dolor'),
      ] },
      { title: 'Interrogatorio por aparatos y sistemas', fields: [
        area('ros_general', 'Síntomas generales', 'Fiebre, pérdida de peso, cansancio…'),
        area('ros_cardiorespiratory', 'Cardiovascular y respiratorio'),
        area('ros_digestive', 'Digestivo'),
        area('ros_genitourinary', 'Genitourinario'),
        area('ros_neuro_musculoskeletal', 'Neurológico y musculoesquelético'),
        area('ros_skin', 'Piel'),
      ] },
      { title: 'Seguimiento', fields: [
        area('reviewed_studies', 'Estudios revisados en la consulta', 'Estudio, fecha y resultado relevante'),
        select('treatment_adherence', 'Apego al tratamiento anterior', ADHERENCE),
      ] },
    ] },
  },
  nutricion: {
    version: 1,
    definition: { sections: [
      { title: 'Composición corporal', fields: [
        number('body_fat_pct', 'Grasa corporal', '%', 2, 70, 1, 'El peso y la talla van en signos vitales'),
        number('muscle_mass_kg', 'Masa muscular', 'kg', 1, 150, 1),
        number('waist_cm', 'Cintura', 'cm', 20, 250, 1),
        number('hip_cm', 'Cadera', 'cm', 20, 250, 1),
        number('arm_cm', 'Brazo', 'cm', 5, 100, 1),
      ] },
      { title: 'Hábitos', fields: [
        number('meals_per_day', 'Comidas al día', undefined, 1, 12),
        number('water_l', 'Agua al día', 'L', 0, 15, 1),
        select('activity_level', 'Actividad física', ['Sedentaria', 'Ligera', 'Moderada', 'Intensa']),
        number('exercise_min_week', 'Ejercicio a la semana', 'min', 0, 3000),
        area('diet_recall_24h', 'Recordatorio de 24 horas', 'Lo que comió y bebió ayer, por tiempo de comida'),
        area('food_restrictions', 'Intolerancias y alimentos que evita', 'Las alergias van en la ficha del paciente'),
        area('supplements', 'Suplementos'),
      ] },
      { title: 'Plan alimenticio', fields: [
        select('nutrition_goal', 'Objetivo', ['Bajar de peso', 'Mantener peso', 'Subir de peso', 'Aumentar masa muscular', 'Control de una enfermedad', 'Otro']),
        number('target_weight_kg', 'Peso meta', 'kg', 0.3, 500, 1),
        number('energy_kcal', 'Energía', 'kcal', 200, 10000),
        number('protein_g', 'Proteínas', 'g', 0, 1000),
        number('carbs_g', 'Carbohidratos', 'g', 0, 2000),
        number('fat_g', 'Grasas', 'g', 0, 1000),
        select('plan_adherence', 'Apego al plan anterior', ADHERENCE),
      ] },
    ] },
  },
  psicologia: {
    version: 1,
    definition: { sections: [
      { title: 'Sesión', fields: [
        select('session_type', 'Tipo de sesión', ['Primera vez', 'Seguimiento', 'Cierre']),
        select('session_mode', 'Modalidad', ['Presencial', 'En línea']),
        number('session_number', 'Número de sesión', undefined, 1, 1000),
      ] },
      { title: 'Estado actual', fields: [
        { type: 'multiselect', key: 'mood', label: 'Estado de ánimo', options: ['Estable', 'Triste', 'Ansioso', 'Irritable', 'Eufórico', 'Aplanado'] },
        scale('distress_level', 'Malestar que refiere', 'Ninguno', 'El máximo'),
        select('sleep', 'Sueño', ['Adecuado', 'Dificultad para dormir', 'Despertares frecuentes', 'Duerme de más']),
        select('appetite', 'Apetito', ['Sin cambios', 'Disminuido', 'Aumentado']),
      ] },
      { title: 'Valoración de riesgo', fields: [
        select('suicidal_ideation', 'Ideación suicida', ['No se exploró', 'La niega', 'Pasiva', 'Activa sin plan', 'Activa con plan']),
        select('self_harm', 'Autolesiones', ['No se exploró', 'Las niega', 'En el pasado', 'Recientes']),
        select('risk_to_others', 'Riesgo para otras personas', ['No se exploró', 'Sin indicios', 'Con indicios']),
        area('safety_measures', 'Medidas acordadas', 'Plan de seguridad, red de apoyo, canalización'),
      ] },
      { title: 'Trabajo en la sesión', fields: [
        area('session_topics', 'Temas tratados'),
        area('interventions', 'Intervenciones y técnicas'),
        area('homework', 'Tareas para la próxima sesión'),
        scale('goal_progress', 'Avance hacia los objetivos', 'Sin avance', 'Objetivo logrado'),
      ] },
      { title: 'Escalas aplicadas', fields: [
        number('phq9_score', 'PHQ-9', 'puntos', 0, 27, 0, 'Solo el puntaje total'),
        number('gad7_score', 'GAD-7', 'puntos', 0, 21, 0, 'Solo el puntaje total'),
      ] },
    ] },
  },
  fisioterapia: {
    version: 1,
    definition: { sections: [
      { title: 'Sesión', fields: [
        select('session_type', 'Tipo de sesión', ['Valoración inicial', 'Tratamiento', 'Revaloración', 'Alta']),
        number('session_number', 'Número de sesión', undefined, 1, 1000),
        number('sessions_planned', 'Sesiones indicadas', undefined, 1, 1000, 0, 'El total del tratamiento'),
      ] },
      { title: 'Lesión y dolor', fields: [
        multiselect('affected_area', 'Zona afectada', [
          'Cabeza y mandíbula', 'Cuello', 'Hombro', 'Codo', 'Muñeca y mano', 'Espalda alta', 'Espalda baja', 'Cadera', 'Rodilla', 'Tobillo y pie', 'Otra',
        ]),
        select('affected_side', 'Lado', ['Derecho', 'Izquierdo', 'Ambos', 'No aplica']),
        select('injury_duration', 'Tiempo de evolución', ['Menos de 6 semanas', 'De 6 semanas a 3 meses', 'Más de 3 meses']),
        multiselect('injury_type', 'Tipo de lesión', ['Muscular', 'Tendinosa', 'Ligamentosa', 'Articular', 'Ósea', 'Neurológica', 'Posquirúrgica', 'Otra']),
        scale('pain_rest', 'Dolor en reposo', 'Sin dolor', 'El peor dolor'),
        scale('pain_movement', 'Dolor al moverse', 'Sin dolor', 'El peor dolor'),
        area('pain_factors', 'Qué aumenta y qué alivia el dolor'),
      ] },
      { title: 'Evaluación física', fields: [
        select('mobility', 'Movilidad articular', ['Completa', 'Limitación leve', 'Limitación moderada', 'Limitación grave']),
        select('gait', 'Marcha', ['Normal', 'Alterada, sin apoyo', 'Con bastón, muletas o andadera', 'No camina']),
        area('mobility_detail', 'Arcos de movimiento', 'Articulación, movimiento y grados de cada lado'),
        scale('strength_grade', 'Fuerza muscular (Daniels)', 'Sin contracción', 'Normal', 5, 'La del grupo muscular más débil'),
        area('strength_detail', 'Fuerza por grupo muscular'),
        area('posture', 'Evaluación postural', 'De frente, de lado y de espalda'),
        area('special_tests', 'Pruebas especiales', 'Prueba, lado y resultado'),
        area('functional_limits', 'Actividades que se le dificultan', 'Trabajo, deporte, vestirse, subir escaleras…'),
      ] },
      { title: 'Tratamiento de la sesión', fields: [
        multiselect('techniques', 'Técnicas', [
          'Terapia manual', 'Ejercicio terapéutico', 'Estiramientos', 'Electroterapia', 'Ultrasonido', 'Láser', 'Calor', 'Frío', 'Punción seca', 'Vendaje', 'Tracción', 'Hidroterapia',
        ]),
        area('technique_detail', 'Detalle de las técnicas', 'Zona, parámetros y tiempo'),
        area('exercises', 'Ejercicios en la sesión', 'Ejercicio, series, repeticiones y carga'),
        area('home_exercises', 'Ejercicios para casa', 'Ejercicio, repeticiones y frecuencia'),
        select('home_adherence', 'Apego a los ejercicios en casa', ADHERENCE),
        scale('pain_after', 'Dolor al terminar la sesión', 'Sin dolor', 'El peor dolor'),
        scale('goal_progress', 'Avance hacia los objetivos', 'Sin avance', 'Objetivo logrado'),
      ] },
    ] },
  },
  // Lo de cada pieza va en el odontograma, no aquí
  odontologia: {
    version: 1,
    definition: { sections: [
      { title: 'Visita', fields: [
        select('visit_type', 'Tipo de visita', ['Revisión', 'Urgencia', 'Tratamiento', 'Control']),
        scale('pain_level', 'Intensidad del dolor', 'Sin dolor', 'El peor dolor'),
        multiselect('pain_triggers', 'Cuándo duele', ['Con frío', 'Con calor', 'Con dulce', 'Al masticar', 'De noche', 'Sin motivo']),
      ] },
      { title: 'Precauciones', fields: [
        select('anesthesia_reaction', 'Reacción previa a la anestesia', ['No se exploró', 'La niega', 'Sí']),
        select('prolonged_bleeding', 'Sangrado prolongado', ['No se exploró', 'Lo niega', 'Sí']),
        area('precautions', 'Detalle y cuidados', 'Las alergias y los medicamentos, como los anticoagulantes, van en la ficha del paciente'),
      ] },
      { title: 'Higiene y hábitos', fields: [
        number('brushing_per_day', 'Cepillados al día', undefined, 0, 10),
        select('flossing', 'Hilo dental', ['Diario', 'A veces', 'Nunca']),
        multiselect('oral_habits', 'Hábitos', ['Aprieta o rechina los dientes', 'Respira por la boca', 'Se muerde las uñas', 'Muerde objetos', 'Se chupa el dedo']),
      ] },
      { title: 'Exploración bucal', fields: [
        select('periodontal_status', 'Encías', ['Sanas', 'Gingivitis', 'Periodontitis']),
        select('calculus', 'Sarro', ['Sin sarro', 'Leve', 'Moderado', 'Abundante']),
        number('plaque_pct', 'Placa dentobacteriana', '%', 0, 100, 0, "Índice de O'Leary"),
        number('deepest_pocket_mm', 'Bolsa periodontal más profunda', 'mm', 0, 20),
        select('occlusion', 'Oclusión (Angle)', ['Clase I', 'Clase II', 'Clase III', 'No valorable']),
        area('soft_tissues', 'Tejidos blandos', 'Labios, lengua, paladar, piso de la boca y carrillos'),
        area('tmj', 'Articulación temporomandibular', 'Dolor, chasquidos y apertura'),
        area('reviewed_xrays', 'Radiografías revisadas', 'Tipo, fecha y hallazgos. El archivo se sube en la ficha del paciente'),
      ] },
      { title: 'Procedimiento', fields: [
        area('procedure', 'Procedimiento realizado', 'Técnica y materiales. Las piezas se marcan en el odontograma'),
        area('anesthesia', 'Anestesia', 'Anestésico, cantidad y técnica'),
        area('complications', 'Complicaciones'),
      ] },
    ] },
  },
};
