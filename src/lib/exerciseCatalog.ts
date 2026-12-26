export type MovementType =
  | 'press'
  | 'fly'
  | 'pull_down'
  | 'row'
  | 'shoulder_press'
  | 'lateral_raise'
  | 'curl'
  | 'triceps'
  | 'squat'
  | 'hinge'
  | 'calf'
  | 'core';

export const EXERCISE_CATALOG: Record<string, string[]> = {
  Peito: [
    'Supino reto com barra',
    'Supino reto com halteres',
    'Supino inclinado com halteres',
    'Supino inclinado com barra',
    'Supino declinado',
    'Supino na máquina',
    'Crucifixo reto com halteres',
    'Crucifixo inclinado',
    'Crossover na polia',
    'Peck deck (voador)',
    'Flexão de braço',
    'Paralelas (foco peito)',
  ],
  Costas: [
    'Puxada alta aberta (frente)',
    'Puxada neutra / triângulo',
    'Puxada supinada',
    'Barra fixa',
    'Remada curvada com barra',
    'Remada baixa na polia',
    'Remada unilateral (serrote)',
    'Remada cavalinho',
    'Remada articulada máquina',
    'Pulldown na polia',
    'Levantamento terra',
    'Hiperextensão lombar',
  ],
  Ombros: [
    'Desenvolvimento com halteres',
    'Desenvolvimento militar com barra',
    'Desenvolvimento na máquina',
    'Desenvolvimento Arnold',
    'Elevação lateral com halteres',
    'Elevação lateral na polia',
    'Elevação frontal',
    'Crucifixo inverso',
    'Face pull na polia',
    'Encolhimento com halteres',
  ],
  Bíceps: [
    'Rosca direta com barra',
    'Rosca direta com halteres',
    'Rosca alternada',
    'Rosca martelo',
    'Rosca Scott',
    'Rosca concentrada',
    'Rosca inclinada no banco',
    'Rosca na polia baixa',
    'Rosca inversa (antebraço)',
  ],
  Tríceps: [
    'Tríceps corda na polia',
    'Tríceps barra reta na polia',
    'Tríceps testa com barra W',
    'Tríceps francês com halter',
    'Tríceps francês na polia',
    'Tríceps coice',
    'Mergulho em paralelas',
    'Supino fechado',
    'Tríceps unilateral na polia',
  ],
  Pernas: [
    'Agachamento livre',
    'Agachamento hack',
    'Agachamento frontal',
    'Leg press 45°',
    'Cadeira extensora',
    'Mesa flexora',
    'Cadeira flexora',
    'Stiff com barra / halteres',
    'Afundo / passada',
    'Agachamento búlgaro',
    'Panturrilha em pé',
    'Panturrilha sentado',
    'Cadeira adutora',
  ],
  Glúteos: [
    'Elevação pélvica (Hip Thrust)',
    'Cadeira abdutora',
    'Glúteo no cabo (coice)',
    'Agachamento sumô',
    'Afundo reverso',
    'Stiff unilateral',
    'Step-up no banco',
  ],
  Abdômen: [
    'Abdominal supra (crunch)',
    'Abdominal infra (elevação de pernas)',
    'Prancha isométrica',
    'Prancha lateral',
    'Abdominal na polia',
    'Abdominal bicicleta',
    'Roda abdominal',
    'Oblíquo russo',
  ],
};

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  press: 'Empurrar horizontal',
  fly: 'Adução peitoral',
  pull_down: 'Puxada vertical',
  row: 'Remada horizontal',
  shoulder_press: 'Empurrar vertical',
  lateral_raise: 'Elevação de ombros',
  curl: 'Flexão de cotovelo',
  triceps: 'Extensão de cotovelo',
  squat: 'Dominância de joelho',
  hinge: 'Extensão de quadril',
  calf: 'Flexão plantar',
  core: 'Estabilização do core',
};

export function getExercisesForMuscle(muscleGroup: string): string[] {
  return EXERCISE_CATALOG[muscleGroup] ?? EXERCISE_CATALOG.Peito;
}

export function getExerciseMovementType(exerciseName: string, muscleGroup: string): MovementType {
  const s = (exerciseName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/panturrilh|gemeos|soleo|calf/.test(s)) return 'calf';
  if (/prancha|abdom|crunch|infra|supra|bicicleta|roda\s*abdom|obliquo|russo|core/.test(s)) return 'core';
  if (/crucifixo\s*inverso|face\s*pull|elevacao\s*lateral|elevacao\s*frontal|encolhimento/.test(s)) {
    return 'lateral_raise';
  }
  if (/desenvolvimento|arnold|militar/.test(s)) return 'shoulder_press';
  if (/crucifixo|crossover|peck\s*deck|voador/.test(s)) return 'fly';
  if (/supino\s*fechado|triceps|testa|frances|coice|mergulho/.test(s)) return 'triceps';
  if (/rosca|scott|martelo|concentrad|biceps/.test(s)) return 'curl';
  if (/puxada|barra\s*fixa|pulldown/.test(s)) return 'pull_down';
  if (/remada|serrote|cavalinho/.test(s)) return 'row';
  if (/stiff|terra|hip\s*thrust|elevacao\s*pelvica|hiperextensao|lombar|flexora/.test(s)) return 'hinge';
  if (/agachamento|leg\s*press|extensora|afundo|passada|bulgaro|sumo|step|adutora|abdutora|gluteo/.test(s)) {
    return 'squat';
  }
  if (/supino|flexao|paralela|peito/.test(s)) return 'press';

  // Fallback by muscle group
  switch (muscleGroup) {
    case 'Peito':
      return 'press';
    case 'Costas':
      return 'pull_down';
    case 'Ombros':
      return 'shoulder_press';
    case 'Bíceps':
      return 'curl';
    case 'Tríceps':
      return 'triceps';
    case 'Pernas':
      return 'squat';
    case 'Glúteos':
      return 'hinge';
    case 'Abdômen':
      return 'core';
    default:
      return 'press';
  }
}
