import { useMemo } from 'react';
import { getPresetElementsForTemplate } from '../../domain/cards/templates';
import type {
  CardCustomization,
  CardElementSchema,
  CardRecipient,
  InstitutionProfile,
} from '../../domain/cards/types';
import type { AppSettings } from '../../domain/types';
import { getDefaultMadrasahLogo } from '../../utils/madrasahLogo';
import { CardStudioCanvas } from './CardStudioCanvas';

export interface CardVisualRendererProps {
  recipient: CardRecipient;
  customization: CardCustomization;
  settings: AppSettings;
  side: 'front' | 'back';
  elements?: CardElementSchema[];
  institutionProfile?: InstitutionProfile | null;
  fixedScale?: number;
}

export function CardVisualRenderer({
  recipient,
  customization,
  settings,
  side,
  elements,
  institutionProfile,
  fixedScale = 0.24,
}: CardVisualRendererProps) {
  const preset = useMemo(
    () => getPresetElementsForTemplate(customization.templateId, customization.orientation),
    [customization.templateId, customization.orientation]
  );

  const activeElements =
    elements ?? (side === 'back' ? preset.backElements : preset.frontElements);

  const resolvedProfile: InstitutionProfile = useMemo(
    () => ({
      id: institutionProfile?.id ?? 'default',
      institutionName:
        institutionProfile?.institutionName?.trim() ||
        settings.schoolName?.trim() ||
        'MTs Daruttafsir Al-Husaini',
      subHeader:
        institutionProfile?.subHeader?.trim() ||
        [settings.address, settings.city].filter(Boolean).join(', ') ||
        preset.template.defaultSubtitle,
      accentColor:
        institutionProfile?.accentColor || customization.customPrimaryHex || '#064E3B',
      leaderName:
        institutionProfile?.leaderName?.trim() ||
        settings.headmasterName?.trim() ||
        'Kepala Madrasah',
      leaderNip:
        institutionProfile?.leaderNip?.trim() || settings.headmasterNip?.trim() || '',
      logoUrl:
        institutionProfile?.logoUrl?.trim() ||
        settings.logoUrl?.trim() ||
        getDefaultMadrasahLogo(),
      signatureUrl: institutionProfile?.signatureUrl?.trim() || '',
      stampUrl: institutionProfile?.stampUrl?.trim() || '',
    }),
    [institutionProfile, settings, customization.customPrimaryHex, preset.template.defaultSubtitle]
  );

  return (
    <CardStudioCanvas
      elements={activeElements}
      side={side}
      context={{
        recipient,
        customization,
        institutionProfile: resolvedProfile,
        academicYear: settings.academicYear || '2026/2027',
      }}
      backgroundUrl={
        side === 'back'
          ? customization.backBackgroundUrl
          : customization.frontBackgroundUrl
      }
      interactive={false}
      fixedScale={fixedScale}
      hidePlaceholdersForExport
    />
  );
}
