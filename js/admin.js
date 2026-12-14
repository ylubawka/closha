import { SKINS } from './config.js';
import {
  deletePortfolioEntry,
  checkEditorAccess,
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

let activeUser = null;
let editorAuthorized = false;
let entries = [];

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
  listStatus.textContent = '';
  listStatus.classList.remove('is-error');
}

function renderEntries() {
  entryList.replaceChildren();
  entries.forEach(entry => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'admin-list__name';
    name.textContent = entry.name;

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
      entryId.value = entry.id;
      entryName.value = entry.name;
      skinFile.value = '';
      previewFile.value = '';
      clearPreview.checked = false;
      clearPreviewLabel.hidden = !entry.cardPath;
      saveButton.textContent = 'Сохранить';
      cancelEditButton.hidden = false;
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
    item.append(name, actions);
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
    entries = await listPortfolioEntries();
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
    if (!activeUser || activeUser.uid !== user.uid) return;
    editorAuthorized = allowed;
  } catch (error) {
    if (!activeUser || activeUser.uid !== user.uid) return;
    showError(status, error, 'Не удалось проверить доступ.');
    return;
  }
  if (!currentUserIsOwner()) {
    status.textContent = 'Этому аккаунту не выдан доступ к редактору. Обратись к владельцу сайта.';
    status.classList.add('is-error');
    return;
  }
  editorPanel.hidden = false;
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
