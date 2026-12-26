import type { ComponentType } from 'react';
import {
  Award,
  BookOpen,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Feather,
  Flag,
  Globe,
  GraduationCap,
  Heart,
  Home,
  IdCard,
  Info,
  Mail,
  MapPin,
  Phone,
  QrCode,
  School,
  ShieldCheck,
  Sparkles,
  Star,
  User,
} from 'lucide-react';
import type { CardIconName } from '../../domain/cards/types';

export const CARD_ICON_MAP: Record<
  CardIconName,
  ComponentType<{ size?: number; color?: string; strokeWidth?: number; fill?: string; className?: string }>
> = {
  'map-pin': MapPin,
  'book-open': BookOpen,
  feather: Feather,
  'graduation-cap': GraduationCap,
  'shield-check': ShieldCheck,
  star: Star,
  award: Award,
  phone: Phone,
  mail: Mail,
  globe: Globe,
  calendar: Calendar,
  home: Home,
  user: User,
  'id-card': IdCard,
  school: School,
  sparkles: Sparkles,
  heart: Heart,
  'check-circle': CheckCircle2,
  compass: Compass,
  flag: Flag,
  bookmark: Bookmark,
  clock: Clock,
  info: Info,
  'qr-code': QrCode,
};

export interface CardIconRendererProps {
  name?: CardIconName;
  size: number;
  color?: string;
  strokeWidth?: number;
  filled?: boolean;
  className?: string;
}

export function CardIconRenderer({
  name = 'star',
  size,
  color = '#FFFFFF',
  strokeWidth = 2.1,
  filled = false,
  className,
}: CardIconRendererProps) {
  const IconComp = CARD_ICON_MAP[name] ?? Star;
  return (
    <IconComp
      size={Math.max(10, Math.round(size))}
      color={color}
      strokeWidth={strokeWidth}
      fill={filled ? color : 'none'}
      className={className}
      aria-hidden="true"
    />
  );
}
