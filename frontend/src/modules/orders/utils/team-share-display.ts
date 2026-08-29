export type TeamShareMemberInput = {
  workerId?: string;
  workerName?: string | null;
  worker?: { fullName?: string | null } | null;
  share: string;
  isLead?: boolean;
  approved?: boolean;
};

export type NormalizedTeamShareMember = {
  key: string;
  name: string;
  isLead: boolean;
  shareLabel: string | null;
};

export function teamShareMemberName(member: TeamShareMemberInput): string | null {
  const name = member.workerName?.trim() || member.worker?.fullName?.trim();
  return name || null;
}

export function normalizeTeamShareMembers(
  members?: TeamShareMemberInput[],
  fallbackName?: string | null,
): NormalizedTeamShareMember[] {
  const approved = (members ?? []).filter((m) => m.approved !== false);
  const sorted = [...approved].sort(
    (a, b) =>
      Number(b.isLead) - Number(a.isLead) ||
      Number(b.share) - Number(a.share),
  );

  const rows = sorted
    .map((member) => {
      const name = teamShareMemberName(member);
      if (!name) return null;
      const pct = Math.round(Number(member.share) * 100);
      return {
        key: member.workerId ?? name,
        name,
        isLead: Boolean(member.isLead),
        shareLabel: Number.isFinite(pct) ? `${pct}%` : null,
      };
    })
    .filter((row): row is NormalizedTeamShareMember => row != null);

  if (rows.length) return rows;

  const fallback = fallbackName?.trim();
  if (!fallback) return [];

  return [
    {
      key: 'fallback',
      name: fallback,
      isLead: false,
      shareLabel: null,
    },
  ];
}
