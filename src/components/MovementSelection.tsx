import { useState } from 'react';
import { deleteMovements, undoMovements, updateMovementReason } from '../db/inventory';
import type { InventoryMovement } from '../db/types';
import { useMutation } from '../hooks/data';
import type { useSelection } from '../hooks/selection';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { SelectionBar, TextPromptSheet } from './selection';

/**
 * Selection bar + sheets for stock movements: edit the note of one movement,
 * or undo several (auditable: originals stay, opposite corrections are added).
 * Render it at the root of the screen so the bar floats above the content.
 */
export function MovementSelection({
  sel,
  movements,
}: {
  sel: ReturnType<typeof useSelection>;
  movements: InventoryMovement[];
}) {
  const t = useT();
  const mutate = useMutation();
  const showToast = useApp((s) => s.showToast);
  const [sheet, setSheet] = useState<'undo' | 'note' | null>(null);
  const askConfirm = useApp((s) => s.askConfirm);
  const first = movements.find((m) => m.id === sel.ids[0]);

  const remove = async () => {
    const ids = sel.ids;
    const ok = await askConfirm({
      title: t('delete_mv_q', { n: ids.length }),
      message: t('delete_mv_text'),
      confirmLabel: t('delete'),
      destructive: true,
    });
    if (!ok) return;
    const n = await mutate((db) => deleteMovements(db, ids), (n) => t('mv_deleted', { n }));
    if (n !== undefined) sel.clear();
  };

  return (
    <>
      <SelectionBar
        count={sel.count}
        onClose={sel.clear}
        onSelectAll={() => sel.setAll(movements.map((m) => m.id))}
        actions={[
          { icon: 'create-outline', label: t('edit_note'), hidden: sel.count !== 1, onPress: () => setSheet('note') },
          { icon: 'arrow-undo', label: t('undo'), color: 'orange', onPress: () => setSheet('undo') },
          { icon: 'trash-outline', label: t('delete'), color: 'red', onPress: remove },
        ]}
      />
      <TextPromptSheet
        visible={sheet === 'undo'}
        onClose={() => setSheet(null)}
        title={t('undo_q', { n: sel.count })}
        message={t('undo_text')}
        label={t('reason')}
        placeholder={t('reason_ph')}
        confirmLabel={t('undo')}
        danger
        onSubmit={async (reason) => {
          const ids = sel.ids;
          const n = await mutate((db) => undoMovements(db, ids, reason));
          if (n === undefined) return;
          showToast(n > 0 ? t('undone', { n }) : t('nothing_to_undo'), n > 0 ? 'success' : 'info');
          setSheet(null);
          sel.clear();
        }}
      />
      <TextPromptSheet
        visible={sheet === 'note'}
        onClose={() => setSheet(null)}
        title={t('edit_note')}
        label={t('reason')}
        initial={first?.reason ?? ''}
        required={false}
        confirmLabel={t('save')}
        onSubmit={async (note) => {
          if (!first) return;
          const ok = await mutate(async (db) => {
            await updateMovementReason(db, first.id, note);
            return true;
          }, t('note_saved'));
          if (ok) {
            setSheet(null);
            sel.clear();
          }
        }}
      />
    </>
  );
}
