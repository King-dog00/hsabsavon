import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Card, Divider, EmptyState, Field, IconButton, Row, Txt } from '@/components/ui';
import { createCategory, deleteCategory, listCategories, renameCategory } from '@/db/products';
import type { Category } from '@/db/types';
import { useMutation, useQuery } from '@/hooks/data';
import { useT } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';

export default function Categories() {
  const t = useT();
  const { c } = useTheme();
  const mutate = useMutation();
  const askConfirm = useApp((s) => s.askConfirm);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const { data } = useQuery((db) => listCategories(db), []);

  const add = async () => {
    const id = await mutate((db) => createCategory(db, name));
    if (id) setName('');
  };

  const remove = async (cat: Category) => {
    const ok = await askConfirm({
      title: t('delete_category_q'),
      message: t('delete_category_text', { name: cat.name }),
      confirmLabel: t('delete'),
      destructive: true,
    });
    if (ok) await mutate((db) => deleteCategory(db, cat.id));
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <Card>
        <Row gap={8}>
          <Field style={{ flex: 1 }} placeholder={t('new_category')} value={name} onChangeText={setName} onSubmitEditing={add} returnKeyType="done" />
          <IconButton icon="add" bg={c.green} color="#fff" size={50} onPress={add} label={t('new_category')} />
        </Row>
      </Card>
      <Card style={{ paddingVertical: 4 }}>
        {data && data.length === 0 ? (
          <EmptyState icon="folder-open-outline" title={t('no_data')} />
        ) : (
          data?.map((cat, i) => (
            <View key={cat.id}>
              {i > 0 && <Divider />}
              {editing?.id === cat.id ? (
                <Row gap={8} style={{ paddingVertical: 8 }}>
                  <Field
                    style={{ flex: 1 }}
                    value={editing.name}
                    onChangeText={(v) => setEditing({ id: cat.id, name: v })}
                    autoFocus
                    returnKeyType="done"
                  />
                  <IconButton
                    icon="checkmark"
                    bg={c.green}
                    color="#fff"
                    size={44}
                    label={t('save')}
                    onPress={async () => {
                      const ok = await mutate(async (db) => {
                        await renameCategory(db, cat.id, editing.name);
                        return true;
                      });
                      if (ok) setEditing(null);
                    }}
                  />
                  <IconButton icon="close" size={44} onPress={() => setEditing(null)} label={t('cancel')} />
                </Row>
              ) : (
                <Row gap={12} style={{ paddingVertical: 10 }}>
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: cat.color }} />
                  <View style={{ flex: 1 }}>
                    <Txt variant="label" style={{ fontSize: 16 }}>
                      {cat.name}
                    </Txt>
                    <Txt variant="caption">{t('n_products', { n: cat.product_count })}</Txt>
                  </View>
                  <IconButton icon="create-outline" size={40} onPress={() => setEditing({ id: cat.id, name: cat.name })} label={t('edit')} />
                  <IconButton icon="trash-outline" size={40} color={c.red} bg={c.redSoft} onPress={() => remove(cat)} label={t('delete')} />
                </Row>
              )}
            </View>
          ))
        )}
      </Card>
    </ScrollView>
  );
}
