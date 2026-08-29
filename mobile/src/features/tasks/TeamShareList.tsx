import { Star } from 'lucide-react-native';
import { View } from 'react-native';
import {
  normalizeTeamShareMembers,
  type TeamShareMemberInput,
} from '@/modules/orders/utils/team-share-display';
import { Text } from '~/components/ui';
import { useThemeColors } from '~/theme/ThemeProvider';
import { useTranslation } from '~/i18n';

/** Asosiy yuvuvchi/qadoqlovchi — web'dagi `LeadStar` ning mobil ko'zgusi. */
export function LeadStar({ label }: { label?: string }) {
  const colors = useThemeColors();
  const { t } = useTranslation();
  const accessibilityLabel = label ?? t('operations.workshop.lead');
  return (
    <Star
      size={12}
      color={colors.warning}
      fill={colors.warning}
      accessibilityLabel={accessibilityLabel}
    />
  );
}

export function TeamShareList({
  members,
  fallbackName,
  leadTooltip,
  emptyLabel = '—',
}: {
  members?: TeamShareMemberInput[];
  fallbackName?: string | null;
  leadTooltip?: string;
  emptyLabel?: string;
}) {
  const { t } = useTranslation();
  const tooltip = leadTooltip ?? t('operations.workshop.lead');
  const rows = normalizeTeamShareMembers(members, fallbackName);

  if (!rows.length) {
    return (
      <Text variant="bodyStrong" tone="muted">
        {emptyLabel}
      </Text>
    );
  }

  return (
    <View className="gap-1.5">
      {rows.map((member) => (
        <View key={member.key} className="flex-row items-center gap-1.5">
          <Text
            variant="bodyStrong"
            tone={member.isLead ? 'default' : 'muted'}
            numberOfLines={2}
            className="shrink"
          >
            {member.name}
          </Text>
          {member.isLead ? <LeadStar label={tooltip} /> : null}
          {member.shareLabel ? (
            <Text
              variant="caption"
              tone="muted"
              className="ml-auto tabular-nums"
            >
              {member.shareLabel}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
