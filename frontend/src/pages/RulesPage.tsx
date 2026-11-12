import { useMemo, useState } from 'react';
import {
  BookMarked,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog, PageHeader, LoadingState } from '@/components/common';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { RuleTextView } from '@/components/rules/RuleTextView';
import {
  RuleSectionDialog,
  type RuleSectionFormData,
} from '@/components/rules/RuleSectionDialog';
import {
  useAnnounceRules,
  useCreateRuleSection,
  useRemoveRuleSection,
  useReorderRules,
  useResetAllRules,
  useResetRuleSection,
  useRules,
  useRulesEditor,
  useUpdateRuleSection,
  type RuleSection,
} from '@/modules/rules';
import { useCompanyAllowedActions, useCompanyPermissions } from '@/modules/companies';
import { canDoAction } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import type { UserRole } from '@/stores/auth-store';

const VIEWS = ['mine', 'all'] as const;
type View = (typeof VIEWS)[number];

export function RulesPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role) as UserRole | undefined;
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canEdit = canDoAction(role, 'rules_edit', perms, allowedActions);

  const [view, setView] = useUrlTabs<View>('view', VIEWS, 'mine');
  const [editing, setEditing] = useState<RuleSection | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [removing, setRemoving] = useState<RuleSection | null>(null);
  const [resetAllOpen, setResetAllOpen] = useState(false);

  const readQuery = useRules(!canEdit);
  const editorQuery = useRulesEditor(canEdit);
  // Tahrir huquqi bo'lgan odam ham AYNAN xodim ko'radigan matnni ko'radi —
  // alohida «tahrir ko'rinishi» yasalsa, u nima chop etilgani bilan
  // mos kelmay qolardi.
  const data = canEdit ? editorQuery.data : readQuery.data;
  const isLoading = canEdit ? editorQuery.isLoading : readQuery.isLoading;

  const update = useUpdateRuleSection();
  const create = useCreateRuleSection();
  const remove = useRemoveRuleSection();
  const reset = useResetRuleSection();
  const resetAll = useResetAllRules();
  const reorder = useReorderRules();
  const announce = useAnnounceRules();

  const sections = useMemo(() => data?.sections ?? [], [data]);

  const mine = useMemo(() => {
    if (!role) return sections;
    return sections.filter(
      (s) => s.roles.length === 0 || s.roles.includes(role),
    );
  }, [sections, role]);

  // Tahrirchi bo'lmagan odamda ro'yxat allaqachon serverda filtrlangan.
  const visible = canEdit && view === 'all' ? sections : mine;

  const handleSubmit = async (values: RuleSectionFormData) => {
    const payload = {
      title: values.title,
      body: values.body,
      roles: values.roles as UserRole[],
    };
    if (editing) {
      await update.mutateAsync({ key: editing.key, data: payload });
    } else {
      await create.mutateAsync(payload);
    }
    setDialogOpen(false);
    setEditing(null);
    toast.success(t('rules.saved'));
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    // Ikkala bo'limning tartib raqamini ALMASHTIRAMIZ — butun ro'yxatni
    // qayta raqamlash boshqa tahrirchining o'zgarishini bosib ketardi.
    reorder.mutate([
      { key: sections[index].key, sortOrder: sections[target].sortOrder },
      { key: sections[target].key, sortOrder: sections[index].sortOrder },
    ]);
  };

  if (data && !data.enabled) {
    return (
      <div className="space-y-4">
        <PageHeader title={t('rules.title')} icon={BookMarked} />
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            {t('rules.disabled')}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('rules.title')}
        description={t('rules.description')}
        icon={BookMarked}
        action={
          canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setEditing(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="size-4" />
                {t('rules.addSection')}
              </Button>
              <Button
                variant="outline"
                disabled={announce.isPending}
                onClick={() =>
                  announce
                    .mutateAsync(undefined)
                    .then((res) =>
                      toast.success(
                        t('rules.announced', { count: res.notified }),
                      ),
                    )
                }
              >
                <Send className="size-4" />
                {t('rules.announce')}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon">
                    <MoreVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setResetAllOpen(true)}>
                    <RotateCcw className="size-4" />
                    {t('rules.resetAll')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : undefined
        }
      />

      {/* Bo'lim almashtirgich FAQAT tahrirchida: u hamma rol bo'limlarini
          tahrirlaydi. Oddiy xodimga server faqat umumiy va o'z roliga
          tegishlisini yuboradi — tanlaydigan narsa yo'q. */}
      {canEdit ? (
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              <TabsTrigger value="mine" className={segmentTabsTrigger}>
                {t('rules.views.mine')}
                <span className={segmentTabsCountBadge}>{mine.length}</span>
              </TabsTrigger>
              <TabsTrigger value="all" className={segmentTabsTrigger}>
                {t('rules.views.all')}
                <span className={segmentTabsCountBadge}>{sections.length}</span>
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>
      ) : null}

      {isLoading ? (
        <LoadingState kind="data" />
      ) : visible.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            {canEdit && view === 'mine' ? t('rules.emptyMine') : t('rules.empty')}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {visible.map((section) => (
            <SectionCard
              key={section.key}
              section={section}
              canEdit={canEdit}
              onEdit={() => {
                setEditing(section);
                setDialogOpen(true);
              }}
              onRemove={() => setRemoving(section)}
              onReset={() => reset.mutate(section.key)}
              onMoveUp={() => move(sections.indexOf(section), -1)}
              onMoveDown={() => move(sections.indexOf(section), 1)}
            />
          ))}
        </div>
      )}

      <RuleSectionDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditing(null);
        }}
        section={editing}
        onSubmit={handleSubmit}
        isSubmitting={update.isPending || create.isPending}
      />

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t('rules.removeTitle')}
        description={
          removing?.fromTemplate
            ? t('rules.removeTemplateHint')
            : t('rules.removeCustomHint')
        }
        isLoading={remove.isPending}
        onConfirm={() => {
          if (!removing) return;
          remove.mutate(removing.key, { onSuccess: () => setRemoving(null) });
        }}
      />

      <ConfirmDialog
        open={resetAllOpen}
        onOpenChange={setResetAllOpen}
        title={t('rules.resetAll')}
        description={t('rules.resetAllHint')}
        confirmLabel={t('rules.resetAll')}
        isLoading={resetAll.isPending}
        onConfirm={() =>
          resetAll.mutate(undefined, {
            onSuccess: () => setResetAllOpen(false),
          })
        }
      />
    </div>
  );
}

interface SectionCardProps {
  section: RuleSection;
  canEdit: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onReset: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}

function SectionCard({
  section,
  canEdit,
  onEdit,
  onRemove,
  onReset,
  onMoveUp,
  onMoveDown,
}: SectionCardProps) {
  const { t } = useTranslation();

  return (
    <Card>
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold">{section.title}</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {section.roles.length === 0 ? (
                <Badge variant="muted">{t('rules.forEveryone')}</Badge>
              ) : (
                section.roles.map((role) => (
                  <Badge key={role} variant="outline">
                    {t(`roles.${role}`)}
                  </Badge>
                ))
              )}
              {section.customized && section.fromTemplate ? (
                <Badge variant="outline" className="text-muted-foreground">
                  {t('rules.customized')}
                </Badge>
              ) : null}
            </div>
          </div>

          {canEdit ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="shrink-0">
                  <MoreVertical className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={onEdit}>
                  <Pencil className="size-4" />
                  {t('common.actions.edit')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onMoveUp}>
                  <ChevronUp className="size-4" />
                  {t('rules.moveUp')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onMoveDown}>
                  <ChevronDown className="size-4" />
                  {t('rules.moveDown')}
                </DropdownMenuItem>
                {section.fromTemplate && section.customized ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onReset}>
                      <Undo2 className="size-4" />
                      {t('rules.resetSection')}
                    </DropdownMenuItem>
                  </>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={onRemove}
                >
                  <Trash2 className="size-4" />
                  {t('rules.remove')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>

        <RuleTextView body={section.body} />
      </CardContent>
    </Card>
  );
}
