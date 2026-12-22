import { useMemo, useState } from 'react';
import { User } from 'lucide-react';
import type { Teacher } from '../domain/types';
import maleEmeraldImg from '../assets/images/teacher_male_emerald_1797920267147.jpg';
import maleSapphireImg from '../assets/images/teacher_male_sapphire_1797920267981.jpg';
import maleBrassImg from '../assets/images/teacher_male_brass_1797920268046.jpg';
import femaleEmeraldImg from '../assets/images/teacher_female_emerald_1797920267634.jpg';
import femaleSapphireImg from '../assets/images/teacher_female_sapphire_1797920268535.jpg';
import femalePlumImg from '../assets/images/teacher_female_plum_1797920269939.jpg';

/**
 * Intelligent gender detection for Indonesian Islamic Madrasah context
 */
export function detectTeacherGender(
  name: string,
  roleTitle?: string,
  explicitGender?: 'male' | 'female'
): 'male' | 'female' {
  if (explicitGender) return explicitGender;
  const text = `${name} ${roleTitle || ''}`.toLowerCase();

  const femalePatterns = [
    /\b(ibu|ustadzah|ustazah|ustz|hajjah|hj\.|dra\.|siti|nur|fatimah|rahmah|maryam|khadijah|aisyah|putri|dewi|ani|sri|wulandari|lestari|indri|zahra|wardah|mutmainah|fadilah|aminah|sholehah|fitria|kurnia|zulaiha|hasanah|azizah|mardiah|nadia|safitri|khoiriyah|marhamah|sholihat|nisa|salma|latifah|muthiah)\b/i,
  ];

  for (const pattern of femalePatterns) {
    if (pattern.test(text)) return 'female';
  }

  return 'male';
}

interface ClayAvatarSpec {
  src: string;
  objectPosition: string;
  scale: number;
  transformOrigin: string;
  fallbackBg: string;
}

const CLAY_AVATAR_VARIANTS: Record<'male' | 'female', readonly [ClayAvatarSpec, ClayAvatarSpec, ClayAvatarSpec]> = {
  male: [
    {
      src: maleEmeraldImg,
      objectPosition: 'center 26%',
      scale: 1.06,
      transformOrigin: 'center 28%',
      fallbackBg: 'linear-gradient(135deg, #0b2e25 0%, #164d3f 100%)',
    },
    {
      src: maleSapphireImg,
      objectPosition: 'center 26%',
      scale: 1.06,
      transformOrigin: 'center 28%',
      fallbackBg: 'linear-gradient(135deg, #113347 0%, #1e5473 100%)',
    },
    {
      src: maleBrassImg,
      objectPosition: 'center 24%',
      scale: 1.2,
      transformOrigin: 'center 24%',
      fallbackBg: 'linear-gradient(135deg, #3b2d18 0%, #6b532f 100%)',
    },
  ],
  female: [
    {
      src: femaleEmeraldImg,
      objectPosition: 'center 20%',
      scale: 1.26,
      transformOrigin: 'center 20%',
      fallbackBg: 'linear-gradient(135deg, #0d352b 0%, #226654 100%)',
    },
    {
      src: femaleSapphireImg,
      objectPosition: 'center 22%',
      scale: 1.22,
      transformOrigin: 'center 22%',
      fallbackBg: 'linear-gradient(135deg, #1e2c45 0%, #31486f 100%)',
    },
    {
      src: femalePlumImg,
      objectPosition: 'center 22%',
      scale: 1.16,
      transformOrigin: 'center 22%',
      fallbackBg: 'linear-gradient(135deg, #381c30 0%, #633256 100%)',
    },
  ],
};

interface MadrasahTeacherAvatarProps {
  teacher: Teacher;
  size?: number;
  showStatusDot?: boolean;
  className?: string;
}

export function MadrasahTeacherAvatar({
  teacher,
  size = 40,
  showStatusDot = true,
  className = '',
}: MadrasahTeacherAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const gender = useMemo(
    () => detectTeacherGender(teacher.name, teacher.roleTitle, teacher.gender),
    [teacher.name, teacher.roleTitle, teacher.gender]
  );

  // Deterministic variant (0, 1, 2)
  const variantIndex = useMemo(() => {
    let hash = 0;
    const str = teacher.id || teacher.code || teacher.name;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) % 3;
  }, [teacher.id, teacher.code, teacher.name]);

  const avatar = CLAY_AVATAR_VARIANTS[gender][variantIndex];
  const radius = Math.round(size * 0.28);

  return (
    <div
      className={`madrasah-avatar-container ${className}`}
      style={{
        position: 'relative',
        width: `${size}px`,
        height: `${size}px`,
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      title={`${teacher.name} (${gender === 'male' ? 'Asatidz / Guru Putra' : 'Ustadzah / Guru Putri'})`}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          borderRadius: `${radius}px`,
          overflow: 'hidden',
          background: avatar.fallbackBg,
          boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.2), 0 2px 6px rgba(11, 41, 35, 0.16)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {failedSrc !== avatar.src ? (
          <img
            src={avatar.src}
            alt={`Avatar 3D ${teacher.name}`}
            referrerPolicy="no-referrer"
            decoding="async"
            draggable={false}
            onError={() => setFailedSrc(avatar.src)}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: avatar.objectPosition,
              transform: `scale(${avatar.scale})`,
              transformOrigin: avatar.transformOrigin,
              display: 'block',
              userSelect: 'none',
            }}
          />
        ) : (
          <User size={Math.round(size * 0.48)} color="#E4EFEA" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: `${radius}px`,
            boxShadow: 'inset 0 0 0 1px rgba(212, 175, 55, 0.28)',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Online/Active Micro Status Dot */}
      {showStatusDot && (
        <span
          className={`madrasah-avatar-status ${teacher.isActive ? 'active' : 'inactive'}`}
          style={{
            position: 'absolute',
            bottom: '-1px',
            right: '-1px',
            width: `${Math.max(8, Math.round(size * 0.24))}px`,
            height: `${Math.max(8, Math.round(size * 0.24))}px`,
            borderRadius: '50%',
            background: teacher.isActive ? '#16a34a' : '#94a3b8',
            border: '2px solid #ffffff',
            boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
          }}
          title={teacher.isActive ? 'Status: Aktif' : 'Status: Nonaktif'}
        />
      )}
    </div>
  );
}
