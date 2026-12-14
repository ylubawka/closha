import { SKINS } from './config.js';
import * as THREE from './lib/three.module.min.js';
import { buildSkin, isSlim } from './skin-model.js';
import {
  deletePortfolioEntry,
  checkEditorAccess,
  getPortfolioImageUrl,
  isSupabaseReady,
  listPortfolioEntries,
  migrateStaticPortfolio,
  reorderPortfolioEntries,
  savePortfolioEntry,
  signInWithPassword,
  signOut,
  subscribeToAuth
} from './portfolio-data.js';

const status = document.getElementById('adminStatus');
const signInForm = document.getElementById('signInForm');
const signInButton = document.getElementById('signInButton');
const loginEmail = document.getElementById('loginEmail');
const loginPassword = document.getElementById('loginPassword');
const signOutButton = document.getElementById('signOutButton');
const editorPanel = document.getElementById('editorPanel');
const form = document.getElementById('entryForm');
const entryId = document.getElementById('entryId');
const entryName = document.getElementById('entryName');
const skinFile = document.getElementById('skinFile');
const previewFile = document.getElementById('previewFile');
const clearPreview = document.getElementById('clearPreview');
const clearPreviewLabel = document.getElementById('clearPreviewLabel');
const saveButton = document.getElementById('saveButton');
const cancelEditButton = document.getElementById('cancelEditButton');
const migrateButton = document.getElementById('migrateButton');
const listStatus = document.getElementById('listStatus');
const entryList = document.getElementById('entryList');
const skinPreviewCanvas = document.getElementById('skinPreviewCanvas');
const skinPreviewEmpty = document.getElementById('skinPreviewEmpty');
const previewName = document.getElementById('previewName');
const previewCardWrap = document.getElementById('previewCardWrap');
const previewCard = document.getElementById('previewCard');
const previewCardEmpty = document.getElementById('previewCardEmpty');

let activeUser = null;
let editorAuthorized = false;
let entries = [];
let skinRenderer = null;
let skinScene = null;
let skinCamera = null;
let previewSkin = null;
let previewTexture = null;
let previewGeneration = 0;
let baseSkinUrl = null;
let baseCardUrl = null;
let skinObjectUrl = null;
let cardObjectUrl = null;

function initSkinPreview() {
  if (skinRenderer) return;
  try {
    const box = skinPreviewCanvas.parentElement;
    skinRenderer = new THREE.WebGLRenderer({
      canvas: skinPreviewCanvas,
      alpha: true,
      antialias: true
    });
    skinRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    skinRenderer.setClearColor(0x000000, 0);
    skinScene = new THREE.Scene();
    skinCamera = new THREE.PerspectiveCamera(30, 1, 10, 600);
    skinCamera.position.set(0, 16, 85);
    skinCamera.lookAt(0, 16, 0);

    const resize = () => {
      const width = box.clientWidth, height = box.clientHeight;
      if (!width || !height) return;
      skinRenderer.setSize(width, height, false);
      skinCamera.aspect = width / height;
      skinCamera.updateProjectionMatrix();
    };
    window.addEventListener('resize', resize);
    resize();

    (function render() {
      requestAnimationFrame(render);
      if (previewSkin && !editorPanel.hidden) previewSkin.rotation.y += 0.008;
      if (!editorPanel.hidden) skinRenderer.render(skinScene, skinCamera);
    })();
  } catch (error) {
    console.error('Не удалось создать 3D-предпросмотр.', error);
    skinPreviewEmpty.textContent = '3D-предпросмотр недоступен в этом браузере.';
  }
}

function clearSkinModel() {
  if (previewSkin) {
    skinScene.remove(previewSkin);
    previewSkin.traverse(object => {
      if (!object.isMesh) return;
      object.geometry.dispose();
      object.material.dispose();
    });
    previewSkin = null;
  }
  if (previewTexture) {
    previewTexture.dispose();
    previewTexture = null;
  }
}

async function showSkinPreview(src) {
  const generation = ++previewGeneration;
  clearSkinModel();
  if (!src) {
    skinPreviewCanvas.hidden = true;
    skinPreviewEmpty.hidden = false;
    skinPreviewEmpty.textContent = 'Выбери PNG-скин, чтобы увидеть его здесь.';
    return;
  }
  if (!skinRenderer) initSkinPreview();
  if (!skinRenderer) return;

  skinPreviewCanvas.hidden = false;
  skinPreviewEmpty.hidden = false;
  skinPreviewEmpty.textContent = 'Загружаю 3D-предпросмотр…';
  try {
    const texture = await new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(src, resolve, undefined, reject);
    });
    if (generation !== previewGeneration) {
      texture.dispose();
      return;
    }
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    previewTexture = texture;
    previewSkin = buildSkin(texture, isSlim(texture.image));
    skinScene.add(previewSkin);
    skinPreviewEmpty.hidden = true;
  } catch (error) {
    if (generation !== previewGeneration) return;
    console.error('Не удалось загрузить 3D-предпросмотр скина.', error);
    skinPreviewCanvas.hidden = true;
    skinPreviewEmpty.hidden = false;
    skinPreviewEmpty.textContent = 'Не удалось показать этот PNG-скин.';
  }
}

function updateCardPreview() {
  const src = previewFile.files[0]
    ? cardObjectUrl
    : clearPreview.checked
      ? null
      : baseCardUrl;
  previewCardWrap.hidden = !src;
  previewCardEmpty.hidden = Boolean(src);
  if (src) {
    previewCard.src = src;
    previewCard.alt = `Превью: ${previewName.textContent}`;
  } else {
    previewCard.removeAttribute('src');
  }
}

function revokeObjectUrl(url) {
  if (url) URL.revokeObjectURL(url);
}

function currentUserIsOwner() {
  return Boolean(
    activeUser &&
    activeUser.id &&
    editorAuthorized
  );
}

function showError(target, error, prefix) {
  console.error(prefix, error);
  const detail = error && typeof error.message === 'string'
    ? error.message
    : 'Попробуй ещё раз.';
  target.textContent = `${prefix} ${detail}`;
  target.classList.add('is-error');
}

function resetForm() {
  form.reset();
  entryId.value = '';
  clearPreviewLabel.hidden = true;
  saveButton.textContent = 'Добавить работу';
  cancelEditButton.hidden = true;
  revokeObjectUrl(skinObjectUrl);
  revokeObjectUrl(cardObjectUrl);
  skinObjectUrl = null;
  cardObjectUrl = null;
  baseSkinUrl = null;
  baseCardUrl = null;
  previewName.textContent = 'Название работы';
  void showSkinPreview(null);
  updateCardPreview();
  listStatus.textContent = '';
  listStatus.classList.remove('is-error');
}

function renderEntries() {
  entryList.replaceChildren();
  entries.forEach(entry => {
    const item = document.createElement('li');
    const work = document.createElement('div');
    work.className = 'admin-list__work';
    const thumb = document.createElement('img');
    thumb.className = 'admin-list__thumb';
    thumb.src = entry.image_url;
    thumb.alt = '';
    const name = document.createElement('span');
    name.className = 'admin-list__name';
    name.textContent = entry.name;
    work.append(thumb, name);

    const actions = document.createElement('div');
    actions.className = 'admin-actions';
    const position = entries.findIndex(current => current.id === entry.id);
    const moveUp = document.createElement('button');
    moveUp.className = 'btn btn--line';
    moveUp.type = 'button';
    moveUp.textContent = '↑';
    moveUp.setAttribute('aria-label', `Переместить «${entry.name}» выше`);
    moveUp.disabled = position === 0;
    moveUp.addEventListener('click', () => moveEntry(position, -1, moveUp));

    const moveDown = document.createElement('button');
    moveDown.className = 'btn btn--line';
    moveDown.type = 'button';
    moveDown.textContent = '↓';
    moveDown.setAttribute('aria-label', `Переместить «${entry.name}» ниже`);
    moveDown.disabled = position === entries.length - 1;
    moveDown.addEventListener('click', () => moveEntry(position, 1, moveDown));

    const edit = document.createElement('button');
    edit.className = 'btn btn--line';
    edit.type = 'button';
    edit.textContent = 'Изменить';
    edit.addEventListener('click', () => {
      revokeObjectUrl(skinObjectUrl);
      revokeObjectUrl(cardObjectUrl);
      skinObjectUrl = null;
      cardObjectUrl = null;
      entryId.value = entry.id;
      entryName.value = entry.name;
      skinFile.value = '';
      previewFile.value = '';
      clearPreview.checked = false;
      clearPreviewLabel.hidden = !entry.card_path;
      saveButton.textContent = 'Сохранить';
      cancelEditButton.hidden = false;
      baseSkinUrl = entry.image_url;
      baseCardUrl = entry.card_url;
      previewName.textContent = entry.name;
      void showSkinPreview(baseSkinUrl);
      updateCardPreview();
      listStatus.textContent = 'При редактировании PNG-скин можно не выбирать, если его не нужно заменять.';
      listStatus.classList.remove('is-error');
      entryName.focus();
    });

    const remove = document.createElement('button');
    remove.className = 'btn btn--line';
    remove.type = 'button';
    remove.textContent = 'Удалить';
    remove.addEventListener('click', async () => {
      if (!window.confirm(`Удалить работу «${entry.name}»?`)) return;
      remove.disabled = true;
      try {
        await deletePortfolioEntry(entry.id);
        if (entryId.value === entry.id) resetForm();
        entries = entries.filter(current => current.id !== entry.id);
        renderEntries();
        listStatus.textContent = 'Работа удалена.';
        listStatus.classList.remove('is-error');
      } catch (error) {
        remove.disabled = false;
        showError(listStatus, error, 'Не удалось удалить работу.');
      }
    });

    actions.append(moveUp, moveDown, edit, remove);
    item.append(work, actions);
    entryList.append(item);
  });
  if (!entries.length) listStatus.textContent = 'Работ пока нет. Перенеси существующее портфолио или добавь первую работу.';
}

async function moveEntry(position, offset, button) {
  const nextPosition = position + offset;
  if (nextPosition < 0 || nextPosition >= entries.length) return;
  const ordered = entries.map(entry => entry.id);
  [ordered[position], ordered[nextPosition]] = [ordered[nextPosition], ordered[position]];
  const buttons = [...entryList.querySelectorAll('button')];
  buttons.forEach(current => { current.disabled = true; });
  listStatus.textContent = 'Меняю порядок…';
  listStatus.classList.remove('is-error');
  try {
    await reorderPortfolioEntries(ordered);
    await loadEntries();
    listStatus.textContent = 'Порядок обновлён.';
  } catch (error) {
    buttons.forEach(current => { current.disabled = false; });
    showError(listStatus, error, 'Не удалось изменить порядок.');
  } finally {
    if (button.isConnected) button.disabled = false;
  }
}

async function loadEntries() {
  listStatus.textContent = 'Загружаю работы…';
  listStatus.classList.remove('is-error');
  try {
    const rows = await listPortfolioEntries();
    entries = await Promise.all(rows.map(async entry => ({
      ...entry,
      image_url: await getPortfolioImageUrl(entry.image_path),
      card_url: entry.card_path ? await getPortfolioImageUrl(entry.card_path) : null
    })));
    renderEntries();
  } catch (error) {
    showError(listStatus, error, 'Не удалось загрузить список.');
  }
}

async function setSignedIn(user) {
  activeUser = user;
  editorAuthorized = false;
  editorPanel.hidden = true;
  signInForm.hidden = Boolean(user);
  signOutButton.hidden = !user;

  if (!user) {
    status.textContent = 'Войди по email и паролю, выданным владельцем сайта.';
    status.classList.remove('is-error');
    return;
  }
  status.textContent = 'Проверяю доступ этого аккаунта…';
  status.classList.remove('is-error');
  try {
    const allowed = await checkEditorAccess(user);
    if (!activeUser || activeUser.id !== user.id) return;
    editorAuthorized = allowed;
  } catch (error) {
    if (!activeUser || activeUser.id !== user.id) return;
    showError(status, error, 'Не удалось проверить доступ.');
    return;
  }
  if (!currentUserIsOwner()) {
    status.textContent = 'Этому аккаунту не выдан доступ к редактору. Обратись к владельцу сайта.';
    status.classList.add('is-error');
    return;
  }
  editorPanel.hidden = false;
  initSkinPreview();
  status.textContent = `Вошли как ${user.email}. Доступ к редактированию проверяется сервером.`;
  status.classList.remove('is-error');
  loadEntries();
}

signInForm.addEventListener('submit', async event => {
  event.preventDefault();
  signInButton.disabled = true;
  try {
    await signInWithPassword(loginEmail.value, loginPassword.value);
    loginPassword.value = '';
  } catch (error) {
    showError(status, error, 'Не удалось войти.');
  } finally {
    signInButton.disabled = false;
  }
});

signOutButton.addEventListener('click', async () => {
  signOutButton.disabled = true;
  try {
    await signOut();
  } catch (error) {
    showError(status, error, 'Не удалось выйти.');
  } finally {
    signOutButton.disabled = false;
  }
});

entryName.addEventListener('input', () => {
  previewName.textContent = entryName.value.trim() || 'Название работы';
  updateCardPreview();
});

skinFile.addEventListener('change', () => {
  revokeObjectUrl(skinObjectUrl);
  skinObjectUrl = skinFile.files[0] ? URL.createObjectURL(skinFile.files[0]) : null;
  void showSkinPreview(skinObjectUrl || baseSkinUrl);
});

previewFile.addEventListener('change', () => {
  revokeObjectUrl(cardObjectUrl);
  cardObjectUrl = previewFile.files[0] ? URL.createObjectURL(previewFile.files[0]) : null;
  updateCardPreview();
});

clearPreview.addEventListener('change', updateCardPreview);

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!currentUserIsOwner()) {
    status.textContent = 'Сессия редактора не активна. Войди снова.';
    status.classList.add('is-error');
    return;
  }
  saveButton.disabled = true;
  listStatus.textContent = 'Сохраняю работу…';
  listStatus.classList.remove('is-error');
  try {
    await savePortfolioEntry({
      id: entryId.value || null,
      name: entryName.value,
      skinFile: skinFile.files[0] || null,
      previewFile: previewFile.files[0] || null,
      clearPreview: clearPreview.checked
    });
    resetForm();
    await loadEntries();
    listStatus.textContent = 'Сохранено. Работа появится на сайте после обновления страницы.';
  } catch (error) {
    showError(listStatus, error, 'Не удалось сохранить работу.');
  } finally {
    saveButton.disabled = false;
  }
});

cancelEditButton.addEventListener('click', resetForm);

migrateButton.addEventListener('click', async () => {
  if (!currentUserIsOwner()) {
    status.textContent = 'Сессия редактора не активна. Войди снова.';
    status.classList.add('is-error');
    return;
  }
  migrateButton.disabled = true;
  listStatus.classList.remove('is-error');
  try {
    await migrateStaticPortfolio(SKINS, (done, total) => {
      listStatus.textContent = `Перенос работ: ${done} из ${total}…`;
    });
    await loadEntries();
    listStatus.textContent = 'Перенос завершён. Уже перенесённые работы были пропущены.';
  } catch (error) {
    showError(listStatus, error, 'Перенос остановлен.');
  } finally {
    migrateButton.disabled = false;
  }
});

async function init() {
  if (!isSupabaseReady()) {
    status.textContent = 'Редактор подготовлен, но Supabase ещё не подключён. Следуй инструкции SUPABASE_SETUP.md.';
    status.classList.add('is-error');
    return;
  }
  try {
    await subscribeToAuth(setSignedIn);
  } catch (error) {
    showError(status, error, 'Не удалось подключиться к Supabase.');
  }
}

init();
