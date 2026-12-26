import React from 'react';
import { getExerciseMovementType, MOVEMENT_LABELS, type MovementType } from '../lib/exerciseCatalog';

interface ExerciseAnimationProps {
  exerciseName: string;
  muscleGroup: string;
  size?: 'sm' | 'md';
  showLabel?: boolean;
}

function renderMovementSvg(movement: MovementType) {
  const strokeMain = 'var(--ms-text-soft)';
  const strokeMuted = 'var(--ms-border-strong)';
  const accent = 'var(--ms-accent)';
  const accent2 = 'var(--ms-accent-2)';

  switch (movement) {
    case 'press':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          {/* Bench */}
          <rect x="20" y="54" width="80" height="5" rx="2.5" fill={strokeMuted} />
          <rect x="30" y="59" width="5" height="16" rx="2" fill={strokeMuted} />
          <rect x="85" y="59" width="5" height="16" rx="2" fill={strokeMuted} />
          {/* Supine body */}
          <circle cx="30" cy="45" r="7" fill={strokeMain} />
          <rect x="38" y="45" width="38" height="9" rx="4.5" fill={strokeMain} />
          <rect x="44" y="43" width="16" height="8" rx="4" fill={accent2} className="ex-anim-muscle" />
          <line x1="74" y1="50" x2="92" y2="54" stroke={strokeMain} strokeWidth="5" strokeLinecap="round" />
          <line x1="92" y1="54" x2="95" y2="71" stroke={strokeMain} strokeWidth="5" strokeLinecap="round" />
          {/* Moving barbell + arms */}
          <g className="ex-anim-press">
            <line x1="50" y1="45" x2="50" y2="27" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <line x1="36" y1="27" x2="64" y2="27" stroke={accent} strokeWidth="4" strokeLinecap="round" />
            <rect x="32" y="19" width="6" height="16" rx="2" fill={accent} />
            <rect x="62" y="19" width="6" height="16" rx="2" fill={accent} />
          </g>
        </svg>
      );

    case 'fly':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          {/* Bench top view / chest */}
          <rect x="48" y="18" width="24" height="52" rx="8" fill={strokeMuted} />
          <circle cx="60" cy="21" r="7" fill={strokeMain} />
          <rect x="49" y="30" width="22" height="14" rx="5" fill={accent2} className="ex-anim-muscle" />
          {/* Left arm sweeping */}
          <g className="ex-anim-fly-l" style={{ transformOrigin: '49px 36px' }}>
            <line x1="49" y1="36" x2="49" y2="12" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="49" cy="11" r="4.5" fill={accent} />
          </g>
          {/* Right arm sweeping */}
          <g className="ex-anim-fly-r" style={{ transformOrigin: '71px 36px' }}>
            <line x1="71" y1="36" x2="71" y2="12" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="71" cy="11" r="4.5" fill={accent} />
          </g>
        </svg>
      );

    case 'pull_down':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          {/* Cable frame */}
          <line x1="22" y1="10" x2="98" y2="10" stroke={strokeMuted} strokeWidth="4" strokeLinecap="round" />
          {/* Seated athlete */}
          <circle cx="60" cy="34" r="7" fill={strokeMain} />
          <rect x="48" y="42" width="24" height="22" rx="7" fill={strokeMain} />
          <rect x="50" y="43" width="20" height="12" rx="5" fill={accent2} className="ex-anim-muscle" />
          <rect x="38" y="64" width="44" height="5" rx="2.5" fill={strokeMuted} />
          {/* Bar moving down */}
          <g className="ex-anim-pulldown">
            <line x1="60" y1="10" x2="60" y2="18" stroke={strokeMuted} strokeWidth="2.5" />
            <line x1="34" y1="18" x2="86" y2="18" stroke={accent} strokeWidth="4.5" strokeLinecap="round" />
            <line x1="40" y1="19" x2="49" y2="42" stroke={strokeMain} strokeWidth="4" strokeLinecap="round" />
            <line x1="80" y1="19" x2="71" y2="42" stroke={strokeMain} strokeWidth="4" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'row':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          {/* Cable anchor */}
          <line x1="16" y1="18" x2="16" y2="70" stroke={strokeMuted} strokeWidth="4" strokeLinecap="round" />
          <line x1="16" y1="68" x2="104" y2="68" stroke={strokeMuted} strokeWidth="3" strokeLinecap="round" />
          {/* Athlete torso */}
          <circle cx="72" cy="30" r="7" fill={strokeMain} />
          <rect x="64" y="38" width="16" height="24" rx="6" fill={strokeMain} />
          <rect x="66" y="40" width="13" height="13" rx="4" fill={accent2} className="ex-anim-muscle" />
          <line x1="72" y1="62" x2="40" y2="64" stroke={strokeMain} strokeWidth="5.5" strokeLinecap="round" />
          {/* Cable & handle rowing */}
          <g className="ex-anim-row">
            <line x1="16" y1="44" x2="54" y2="44" stroke={strokeMuted} strokeWidth="2" strokeDasharray="3 3" />
            <line x1="68" y1="43" x2="50" y2="44" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <rect x="46" y="38" width="7" height="12" rx="2.5" fill={accent} />
          </g>
        </svg>
      );

    case 'shoulder_press':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          <circle cx="60" cy="36" r="7" fill={strokeMain} />
          <rect x="48" y="44" width="24" height="24" rx="7" fill={strokeMain} />
          <circle cx="48" cy="46" r="5.5" fill={accent2} className="ex-anim-muscle" />
          <circle cx="72" cy="46" r="5.5" fill={accent2} className="ex-anim-muscle" />
          <line x1="42" y1="70" x2="78" y2="70" stroke={strokeMuted} strokeWidth="4" strokeLinecap="round" />
          <g className="ex-anim-shoulder">
            <line x1="46" y1="45" x2="40" y2="27" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <line x1="74" y1="45" x2="80" y2="27" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <rect x="31" y="22" width="16" height="6" rx="3" fill={accent} />
            <rect x="73" y="22" width="16" height="6" rx="3" fill={accent} />
          </g>
        </svg>
      );

    case 'lateral_raise':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          <circle cx="60" cy="24" r="7" fill={strokeMain} />
          <rect x="49" y="32" width="22" height="26" rx="7" fill={strokeMain} />
          <circle cx="48" cy="35" r="5" fill={accent2} className="ex-anim-muscle" />
          <circle cx="72" cy="35" r="5" fill={accent2} className="ex-anim-muscle" />
          <line x1="54" y1="58" x2="52" y2="74" stroke={strokeMain} strokeWidth="5" strokeLinecap="round" />
          <line x1="66" y1="58" x2="68" y2="74" stroke={strokeMain} strokeWidth="5" strokeLinecap="round" />
          {/* Left arm */}
          <g className="ex-anim-raise-l" style={{ transformOrigin: '72px 35px' }}>
            <line x1="72" y1="35" x2="72" y2="57" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="72" cy="59" r="4" fill={accent} />
          </g>
          {/* Right arm */}
          <g className="ex-anim-raise-r" style={{ transformOrigin: '48px 35px' }}>
            <line x1="48" y1="35" x2="48" y2="57" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="48" cy="59" r="4" fill={accent} />
          </g>
        </svg>
      );

    case 'curl':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          <circle cx="54" cy="20" r="7" fill={strokeMain} />
          <rect x="46" y="28" width="16" height="28" rx="6" fill={strokeMain} />
          <line x1="52" y1="56" x2="50" y2="75" stroke={strokeMain} strokeWidth="5.5" strokeLinecap="round" />
          <line x1="58" y1="56" x2="60" y2="75" stroke={strokeMain} strokeWidth="5.5" strokeLinecap="round" />
          {/* Upper arm fixed */}
          <line x1="56" y1="31" x2="59" y2="47" stroke={accent2} strokeWidth="6" strokeLinecap="round" className="ex-anim-muscle" />
          {/* Forearm curling */}
          <g className="ex-anim-curl" style={{ transformOrigin: '59px 47px' }}>
            <line x1="59" y1="47" x2="79" y2="47" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="81" cy="47" r="4.5" fill={accent} />
          </g>
        </svg>
      );

    case 'triceps':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          {/* Cable column */}
          <line x1="92" y1="8" x2="92" y2="76" stroke={strokeMuted} strokeWidth="4" strokeLinecap="round" />
          <line x1="72" y1="10" x2="92" y2="10" stroke={strokeMuted} strokeWidth="3.5" strokeLinecap="round" />
          {/* Athlete */}
          <circle cx="48" cy="20" r="7" fill={strokeMain} />
          <rect x="40" y="28" width="16" height="28" rx="6" fill={strokeMain} />
          <line x1="46" y1="56" x2="44" y2="75" stroke={strokeMain} strokeWidth="5.5" strokeLinecap="round" />
          <line x1="52" y1="56" x2="54" y2="75" stroke={strokeMain} strokeWidth="5.5" strokeLinecap="round" />
          {/* Upper arm fixed */}
          <line x1="52" y1="31" x2="56" y2="46" stroke={accent2} strokeWidth="6" strokeLinecap="round" className="ex-anim-muscle" />
          {/* Forearm extending down */}
          <g className="ex-anim-triceps" style={{ transformOrigin: '56px 46px' }}>
            <line x1="56" y1="46" x2="74" y2="46" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="75" cy="46" r="4.5" fill={accent} />
          </g>
        </svg>
      );

    case 'squat':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          {/* Floor */}
          <line x1="22" y1="74" x2="98" y2="74" stroke={strokeMuted} strokeWidth="3" strokeLinecap="round" />
          {/* Fixed feet */}
          <line x1="48" y1="72" x2="58" y2="72" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="64" y1="72" x2="74" y2="72" stroke={strokeMain} strokeWidth="4.5" strokeLinecap="round" />
          {/* Squatting upper body + barbell */}
          <g className="ex-anim-squat">
            <line x1="34" y1="24" x2="86" y2="24" stroke={accent} strokeWidth="4" strokeLinecap="round" />
            <rect x="30" y="16" width="6" height="16" rx="2" fill={accent} />
            <rect x="84" y="16" width="6" height="16" rx="2" fill={accent} />
            <circle cx="60" cy="18" r="7" fill={strokeMain} />
            <rect x="52" y="25" width="16" height="22" rx="6" fill={strokeMain} />
            <line x1="54" y1="46" x2="46" y2="59" stroke={accent2} strokeWidth="6" strokeLinecap="round" className="ex-anim-muscle" />
            <line x1="66" y1="46" x2="74" y2="59" stroke={accent2} strokeWidth="6" strokeLinecap="round" className="ex-anim-muscle" />
          </g>
        </svg>
      );

    case 'hinge':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          <line x1="22" y1="74" x2="98" y2="74" stroke={strokeMuted} strokeWidth="3" strokeLinecap="round" />
          {/* Legs fixed */}
          <line x1="56" y1="46" x2="56" y2="72" stroke={accent2} strokeWidth="6.5" strokeLinecap="round" className="ex-anim-muscle" />
          {/* Torso hinging forward */}
          <g className="ex-anim-hinge" style={{ transformOrigin: '56px 46px' }}>
            <rect x="49" y="20" width="14" height="26" rx="6" fill={strokeMain} />
            <circle cx="56" cy="14" r="7" fill={strokeMain} />
            <line x1="60" y1="26" x2="66" y2="48" stroke={strokeMain} strokeWidth="4" strokeLinecap="round" />
            <circle cx="67" cy="51" r="5" fill={accent} />
          </g>
        </svg>
      );

    case 'calf':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          <rect x="34" y="68" width="52" height="6" rx="2" fill={strokeMuted} />
          <g className="ex-anim-calf">
            <circle cx="60" cy="18" r="7" fill={strokeMain} />
            <rect x="52" y="26" width="16" height="22" rx="6" fill={strokeMain} />
            <line x1="55" y1="48" x2="55" y2="66" stroke={accent2} strokeWidth="6" strokeLinecap="round" className="ex-anim-muscle" />
            <line x1="65" y1="48" x2="65" y2="66" stroke={accent2} strokeWidth="6" strokeLinecap="round" className="ex-anim-muscle" />
            <circle cx="55" cy="67" r="3" fill={accent} />
            <circle cx="65" cy="67" r="3" fill={accent} />
          </g>
        </svg>
      );

    case 'core':
      return (
        <svg viewBox="0 0 120 84" className="w-full h-full" aria-hidden="true">
          {/* Mat */}
          <line x1="16" y1="68" x2="104" y2="68" stroke={strokeMuted} strokeWidth="4" strokeLinecap="round" />
          {/* Legs bent */}
          <line x1="62" y1="62" x2="80" y2="44" stroke={strokeMain} strokeWidth="5.5" strokeLinecap="round" />
          <line x1="80" y1="44" x2="90" y2="64" stroke={strokeMain} strokeWidth="5.5" strokeLinecap="round" />
          {/* Highlighted abs */}
          <rect x="46" y="57" width="18" height="8" rx="4" fill={accent2} className="ex-anim-muscle" />
          {/* Torso crunching */}
          <g className="ex-anim-crunch" style={{ transformOrigin: '60px 62px' }}>
            <rect x="30" y="56" width="30" height="9" rx="4.5" fill={strokeMain} />
            <circle cx="24" cy="54" r="6.5" fill={strokeMain} />
            <line x1="36" y1="56" x2="26" y2="45" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
          </g>
        </svg>
      );
  }
}

export function ExerciseAnimation({
  exerciseName,
  muscleGroup,
  size = 'md',
  showLabel = true,
}: ExerciseAnimationProps) {
  const movement = getExerciseMovementType(exerciseName, muscleGroup);
  const label = MOVEMENT_LABELS[movement];

  const boxCls =
    size === 'sm'
      ? 'w-20 h-14 rounded-xl bg-surface border border-line p-1 shrink-0'
      : 'w-28 h-20 sm:w-32 sm:h-24 rounded-2xl bg-elevated border border-line p-1.5 shrink-0';

  return (
    <div className={size === 'sm' ? 'flex items-center gap-2.5 min-w-0' : 'flex flex-col items-center gap-1.5 shrink-0'}>
      <div className={boxCls}>{renderMovementSvg(movement)}</div>
      {showLabel && (
        <div className="min-w-0">
          <p className={`text-[11px] font-semibold text-accent leading-tight ${size === 'sm' ? 'truncate' : 'text-center'}`}>
            {label}
          </p>
          {size === 'sm' && (
            <p className="text-[11px] text-ink-faint truncate">{muscleGroup} · execução animada</p>
          )}
        </div>
      )}
    </div>
  );
}
