import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js';

const SDK_URL = 'https://esm.sh/@supabase/supabase-js@2.49.1';
let clientPromise;

function isConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

async function getClient() {
  if (!isConfigured()) throw new Error('Supabase ещё не настроен.');
  if (!clientPromise) {
    clientPromise = import(SDK_URL).then(({ createClient }) =>
      createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          persistSession: true
        }
      })
    );
  }
  return clientPromise;
}

function throwIfError(error) {
  if (error) throw error;
}

function validName(name) {
  return typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 60;
}

function imageExtension(file) {
  return file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : '';
}

export function isSupabaseReady() {
  return isConfigured();
}

export async function checkEditorAccess(user) {
  if (!user || !user.id || !user.email) return false;
  const client = await getClient();
  const { data, error } = await client.rpc('is_portfolio_admin');
  throwIfError(error);
  return data === true;
}

export async function subscribeToAuth(callback) {
  const client = await getClient();
  const { data, error } = await client.auth.getSession();
  throwIfError(error);
  callback(data.session ? data.session.user : null);
  const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => callback(session ? session.user : null), 0);
  });
  return () => listener.subscription.unsubscribe();
}

export async function signInWithPassword(email, password) {
  const client = await getClient();
  const { error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password
  });
  throwIfError(error);
}

export async function signOut() {
  const client = await getClient();
  const { error } = await client.auth.signOut();
  throwIfError(error);
}

async function listPortfolioEntriesWithClient(client) {
  const { data, error } = await client
    .from('portfolio')
    .select('id, name, image_path, card_path, sort_order')
    .order('sort_order', { ascending: true });
  throwIfError(error);
  return data;
}

export async function getPublicPortfolio() {
  if (!isConfigured()) return null;
  const client = await getClient();
  const { data: state, error: stateError } = await client
    .from('portfolio_settings')
    .select('managed')
    .eq('id', 'state')
    .maybeSingle();
  throwIfError(stateError);
  if (!state || state.managed !== true) return null;

  const entries = await listPortfolioEntriesWithClient(client);
  return entries.map(entry => {
    const bucket = client.storage.from('portfolio');
    const file = bucket.getPublicUrl(entry.image_path).data.publicUrl;
    const card = entry.card_path
      ? bucket.getPublicUrl(entry.card_path).data.publicUrl
      : null;
    return {
      file,
      card,
      name: entry.name,
      order: entry.sort_order
    };
  });
}

export async function listPortfolioEntries() {
  const client = await getClient();
  return listPortfolioEntriesWithClient(client);
}

export async function getPortfolioImageUrl(path) {
  const client = await getClient();
  return client.storage.from('portfolio').getPublicUrl(path).data.publicUrl;
}

async function uploadImage(client, path, file, allowedTypes, maxBytes) {
  if (!allowedTypes.includes(file.type) || file.size > maxBytes) {
    throw new Error('Файл не подходит по формату или размеру.');
  }
  const { error } = await client.storage.from('portfolio').upload(path, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: true
  });
  throwIfError(error);
}

async function markPortfolioManaged(client) {
  const { error } = await client.from('portfolio_settings').upsert({
    id: 'state',
    managed: true,
    updated_at: new Date().toISOString()
  });
  throwIfError(error);
}

export async function savePortfolioEntry({ id, name, skinFile, previewFile, clearPreview }) {
  if (!validName(name)) throw new Error('Имя должно содержать от 1 до 60 символов.');
  if (!id && !skinFile) throw new Error('Выбери PNG-скин 64×64.');
  if (skinFile && (skinFile.type !== 'image/png' || skinFile.size > 1024 * 1024)) {
    throw new Error('Скин должен быть PNG не больше 1 МБ.');
  }
  if (previewFile && (!imageExtension(previewFile) || previewFile.size > 5 * 1024 * 1024)) {
    throw new Error('Превью должно быть PNG или JPEG не больше 5 МБ.');
  }
  if (skinFile) {
    const bitmap = await createImageBitmap(skinFile);
    const validDimensions = bitmap.width === 64 && bitmap.height === 64;
    bitmap.close();
    if (!validDimensions) throw new Error('Размер скина должен быть ровно 64×64 пикселя.');
  }

  const client = await getClient();
  const entries = await listPortfolioEntriesWithClient(client);
  if (!id && entries.length >= 500) {
    throw new Error('В портфолио нельзя разместить больше 500 работ.');
  }
  const entryId = id || crypto.randomUUID();
  const existing = entries.find(entry => entry.id === entryId);
  const imagePath = `${entryId}/skin.png`;
  let cardPath = clearPreview ? null : (existing?.card_path || null);

  if (skinFile) {
    await uploadImage(client, imagePath, skinFile, ['image/png'], 1024 * 1024);
  }
  const previousCardPath = existing?.card_path || null;
  if (previewFile) {
    cardPath = `${entryId}/preview.${imageExtension(previewFile)}`;
    await uploadImage(client, cardPath, previewFile, ['image/png', 'image/jpeg'], 5 * 1024 * 1024);
  }

  const { error } = await client.from('portfolio').upsert({
    id: entryId,
    name: name.trim(),
    image_path: imagePath,
    card_path: cardPath,
    sort_order: existing
      ? existing.sort_order
      : entries.reduce((max, entry) => Math.max(max, entry.sort_order), -1) + 1,
    updated_at: new Date().toISOString()
  });
  throwIfError(error);
  try {
    await markPortfolioManaged(client);
  } catch (stateError) {
    const detail = stateError && typeof stateError.message === 'string'
      ? stateError.message
      : 'Попробуй ещё раз.';
    throw new Error(`Работа сохранена, но портфолио не удалось включить: ${detail}`);
  }

  if (previousCardPath && previousCardPath !== cardPath) {
    const { error: removeError } = await client.storage
      .from('portfolio')
      .remove([previousCardPath]);
    if (removeError) {
      throw new Error(`Работа сохранена, но старое превью не удалось удалить: ${removeError.message}`);
    }
  }
  return entryId;
}

export async function deletePortfolioEntry(id) {
  const client = await getClient();
  const { data: entry, error: readError } = await client
    .from('portfolio')
    .select('image_path, card_path')
    .eq('id', id)
    .maybeSingle();
  throwIfError(readError);
  if (!entry) throw new Error('Эта работа уже удалена.');

  const paths = [entry.image_path, entry.card_path].filter(Boolean);
  if (paths.length) {
    const { error: removeError } = await client.storage.from('portfolio').remove(paths);
    throwIfError(removeError);
  }
  const { error } = await client.from('portfolio').delete().eq('id', id);
  throwIfError(error);
}

export async function reorderPortfolioEntries(orderedIds) {
  const client = await getClient();
  if (orderedIds.length > 500) throw new Error('В портфолио нельзя разместить больше 500 работ.');
  const current = await listPortfolioEntriesWithClient(client);
  const currentIds = new Set(current.map(entry => entry.id));
  if (
    orderedIds.length !== current.length ||
    new Set(orderedIds).size !== current.length ||
    orderedIds.some(id => !currentIds.has(id))
  ) {
    throw new Error('Список работ изменился. Обнови страницу и попробуй снова.');
  }

  const entriesById = new Map(current.map(entry => [entry.id, entry]));
  const updates = orderedIds.map((id, sortOrder) => {
    const entry = entriesById.get(id);
    return {
      id,
      name: entry.name,
      image_path: entry.image_path,
      card_path: entry.card_path,
      sort_order: sortOrder,
      updated_at: new Date().toISOString()
    };
  });
  const { error } = await client.from('portfolio').upsert(updates);
  throwIfError(error);
}

export async function migrateStaticPortfolio(entries, onProgress) {
  const client = await getClient();
  const existing = await listPortfolioEntriesWithClient(client);
  const existingIds = new Set(existing.map(entry => entry.id));

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const match = entry.file.match(/([^/]+)\.png$/i);
    if (!match) throw new Error(`Не удалось определить имя файла для «${entry.name}».`);
    const id = `legacy-${match[1].toLowerCase()}`;
    if (!existingIds.has(id)) {
      const skinResponse = await fetch(entry.file);
      if (!skinResponse.ok) throw new Error(`Не удалось загрузить ${entry.file}.`);
      const skinBlob = await skinResponse.blob();
      const skinFile = new File([skinBlob], 'skin.png', { type: 'image/png' });
      const bitmap = await createImageBitmap(skinFile);
      const validDimensions = bitmap.width === 64 && bitmap.height === 64;
      bitmap.close();
      if (!validDimensions) throw new Error(`Файл ${entry.file} не имеет размер 64×64.`);
      await uploadImage(client, `${id}/skin.png`, skinFile, ['image/png'], 1024 * 1024);

      let cardPath = null;
      if (entry.card) {
        const cardResponse = await fetch(entry.card);
        if (!cardResponse.ok) throw new Error(`Не удалось загрузить ${entry.card}.`);
        const cardBlob = await cardResponse.blob();
        const extension = imageExtension(cardBlob);
        if (!extension) throw new Error(`Формат превью ${entry.card} не поддерживается.`);
        cardPath = `${id}/preview.${extension}`;
        await uploadImage(client, cardPath, cardBlob, ['image/png', 'image/jpeg'], 5 * 1024 * 1024);
      }

      const { error } = await client.from('portfolio').upsert({
        id,
        name: entry.name.trim(),
        image_path: `${id}/skin.png`,
        card_path: cardPath,
        sort_order: index,
        updated_at: new Date().toISOString()
      });
      throwIfError(error);
    }
    onProgress(index + 1, entries.length);
  }
  await markPortfolioManaged(client);
}
