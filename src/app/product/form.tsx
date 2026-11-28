import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InfoNote } from '@/components/widgets';
import { Button, Card, Chip, Field, IconButton, Row, Txt } from '@/components/ui';
import { getDb } from '@/db/client';
import { createCategory, createProduct, deleteProduct, getProduct, listCategories, updateProduct } from '@/db/products';
import { useMutation, useQuery } from '@/hooks/data';
import { errorMessage, useDirection, useT } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';
import { centsToInput, parseIntSafe, parseMoney } from '@/utils/format';
import { deleteImage, pickImage, imageSource } from '@/utils/images';

type Errors = Partial<Record<'name' | 'price' | 'cost' | 'stock' | 'min', string>>;

export default function ProductForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = !!id;
  const t = useT();
  const { c } = useTheme();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const mutate = useMutation();
  const lang = useApp((s) => s.settings.language);
  const currency = useApp((s) => s.settings.currency);
  const showToast = useApp((s) => s.showToast);
  const askConfirm = useApp((s) => s.askConfirm);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [newCat, setNewCat] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(!editing);

  const { data: categories } = useQuery((db) => listCategories(db), []);

  useEffect(() => {
    if (!id) return;
    getProduct(getDb(), id).then((p) => {
      if (!p) return;
      setName(p.name);
      setPrice(centsToInput(p.sell_price));
      setCost(centsToInput(p.purchase_price));
      setStock(String(p.stock));
      setMinStock(String(p.min_stock));
      setCategoryId(p.category_id);
      setImage(p.image);
      setDescription(p.description ?? '');
      setLoaded(true);
    });
  }, [id]);

  const choosePhoto = async (source: 'library' | 'camera') => {
    try {
      const ref = await pickImage(source);
      if (ref) setImage(ref);
    } catch (e) {
      showToast((e as Error).message === 'permission' ? t('err_permission') : errorMessage(lang, e), 'error');
    }
  };

  const addCategory = async () => {
    if (newCat === null) return;
    const catId = await mutate((db) => createCategory(db, newCat));
    if (catId) {
      setCategoryId(catId);
      setNewCat(null);
    }
  };

  const save = async () => {
    const e: Errors = {};
    const sell = parseMoney(price);
    const purchase = cost.trim() ? parseMoney(cost) : null;
    const qty = parseIntSafe(stock || '0');
    const min = parseIntSafe(minStock || '0');
    if (!name.trim()) e.name = t('err_name_required');
    if (sell === null) e.price = t('err_price_invalid');
    if (cost.trim() && purchase === null) e.cost = t('err_price_invalid');
    if (!editing && qty === null) e.stock = t('err_qty_invalid');
    if (min === null) e.min = t('err_qty_invalid');
    setErrors(e);
    if (Object.keys(e).length) return;

    setSaving(true);
    const input = {
      name,
      sell_price: sell!,
      purchase_price: purchase,
      min_stock: min!,
      category_id: categoryId,
      image,
      description,
    };
    const ok = await mutate(
      async (db) => {
        if (editing) await updateProduct(db, id!, input);
        else await createProduct(db, { ...input, stock: qty! });
        return true;
      },
      t('product_saved'),
    );
    setSaving(false);
    if (ok) {
      if (router.canGoBack()) router.back();
      else router.replace('/products');
    }
  };

  const remove = async () => {
    const yes = await askConfirm({
      title: t('delete_product_q'),
      message: t('delete_product_text', { name }),
      confirmLabel: t('delete'),
      destructive: true,
    });
    if (!yes) return;
    const ok = await mutate(async (db) => {
      await deleteProduct(db, id!);
      return true;
    }, t('product_deleted'));
    if (ok) {
      deleteImage(image);
      router.dismissTo('/products');
    }
  };

  const uri = imageSource(image);
  const money = (s: string) => (s ? ` (${currency})` : '');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: editing ? t('edit_product') : t('add_product') }} />
      {loaded && (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
          {/* Photo */}
          <Card>
            <Row gap={14}>
              <View
                style={{
                  width: 120,
                  height: 120,
                  borderRadius: 26,
                  backgroundColor: c.input,
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                {uri ? (
                  <Image source={uri} style={{ width: 120, height: 120 }} />
                ) : (
                  <IconButton icon="image-outline" bg="transparent" color={c.faint} size={60} onPress={() => choosePhoto('library')} />
                )}
              </View>
              <View style={{ flex: 1, gap: 8 }}>
                <Txt variant="label">
                  {t('image')} <Txt variant="caption">({t('optional')})</Txt>
                </Txt>
                <Row gap={8} style={{ flexWrap: 'wrap' }}>
                  <Button size="sm" kind="soft" color="blue" icon="images-outline" title={uri ? t('change_photo') : t('add_photo')} onPress={() => choosePhoto('library')} />
                  {Platform.OS !== 'web' && (
                    <Button size="sm" kind="soft" color="purple" icon="camera-outline" title={t('take_photo')} onPress={() => choosePhoto('camera')} />
                  )}
                  {uri && <Button size="sm" kind="ghost" color="red" title={t('remove_photo')} onPress={() => setImage(null)} />}
                </Row>
              </View>
            </Row>
          </Card>

          <Card style={{ gap: 14 }}>
            <Field
              label={`${t('product_name')} *`}
              placeholder={t('product_name_ph')}
              value={name}
              onChangeText={setName}
              error={errors.name}
              autoFocus={!editing}
              returnKeyType="next"
            />
            <Row gap={12} style={{ alignItems: 'flex-start' }}>
              <Field
                style={{ flex: 1 }}
                label={`${t('selling_price')} *${money(currency)}`}
                placeholder="10"
                value={price}
                onChangeText={setPrice}
                keyboardType="decimal-pad"
                error={errors.price}
              />
              <Field
                style={{ flex: 1 }}
                label={`${t('purchase_price')}${money(currency)}`}
                placeholder={t('optional')}
                value={cost}
                onChangeText={setCost}
                keyboardType="decimal-pad"
                error={errors.cost}
              />
            </Row>
            <Txt variant="caption" style={{ marginTop: -6 }}>
              {t('purchase_price_hint')}
            </Txt>
            <Row gap={12} style={{ alignItems: 'flex-start' }}>
              <Field
                style={{ flex: 1 }}
                label={t('initial_stock')}
                value={stock}
                onChangeText={setStock}
                keyboardType="number-pad"
                editable={!editing}
                error={errors.stock}
              />
              <Field style={{ flex: 1 }} label={t('min_stock')} value={minStock} onChangeText={setMinStock} keyboardType="number-pad" error={errors.min} />
            </Row>
            {editing ? <InfoNote text={t('stock_edit_hint')} accent="blue" /> : <Txt variant="caption">{t('min_stock_hint')}</Txt>}
          </Card>

          <Card style={{ gap: 10 }}>
            <Txt variant="label">{t('category')}</Txt>
            <View style={{ flexDirection: dir.row, flexWrap: 'wrap', gap: 8 }}>
              <Chip label={t('no_category')} active={categoryId === null} onPress={() => setCategoryId(null)} color={c.muted} />
              {categories?.map((cat) => (
                <Chip key={cat.id} label={cat.name} color={cat.color} active={categoryId === cat.id} onPress={() => setCategoryId(cat.id)} />
              ))}
              {newCat === null && <Chip label={t('new_category')} icon="add" onPress={() => setNewCat('')} />}
            </View>
            {newCat !== null && (
              <Row gap={8}>
                <Field
                  style={{ flex: 1 }}
                  placeholder={t('category_name')}
                  value={newCat}
                  onChangeText={setNewCat}
                  autoFocus
                  onSubmitEditing={addCategory}
                  returnKeyType="done"
                />
                <IconButton icon="checkmark" bg={c.green} color="#fff" size={50} onPress={addCategory} label={t('save')} />
                <IconButton icon="close" size={50} onPress={() => setNewCat(null)} label={t('cancel')} />
              </Row>
            )}
          </Card>

          <Card>
            <Field
              label={`${t('description')} (${t('optional')})`}
              value={description}
              onChangeText={setDescription}
              multiline
            />
          </Card>

          <Button title={t('save')} icon="checkmark-circle" size="lg" loading={saving} onPress={save} />
          {editing && <Button title={t('delete')} icon="trash-outline" kind="ghost" color="red" onPress={remove} />}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
