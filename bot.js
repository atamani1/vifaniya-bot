import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import cron from 'node-cron';

const __dirname = dirname(fileURLToPath(import.meta.url));

const BOT_TOKEN = '5177275958:AAG8dWlK6cyFqUfo_jcsolFtDVl5vgWzPi0';
const CHANNEL_ID = '@vifaniyasochi';
const POSTS_FILE = join(__dirname, 'posts.json');
const STATE_FILE = join(__dirname, 'state.json');

function loadPosts() {
  if (!existsSync(POSTS_FILE)) {
    console.error('Файл posts.json не найден! Создайте его с постами.');
    process.exit(1);
  }
  return JSON.parse(readFileSync(POSTS_FILE, 'utf-8'));
}

function loadState() {
  if (!existsSync(STATE_FILE)) {
    return { lastIndex: 0, lastSentDate: null };
  }
  return JSON.parse(readFileSync(STATE_FILE, 'utf-8'));
}

function saveState(state) {
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

async function sendPhoto(token, chatId, photo, caption) {
  const formData = new FormData();
  formData.append('chat_id', chatId);
  formData.append('caption', caption);
  formData.append('parse_mode', 'HTML');

  if (photo.startsWith('http')) {
    formData.append('photo', photo);
  } else {
    const { readFileSync: read } = await import('fs');
    const filePath = join(__dirname, 'photos', photo);
    const blob = new Blob([read(filePath)]);
    formData.append('photo', blob, photo);
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
    method: 'POST',
    body: formData,
  });
  return res.json();
}

async function sendText(token, chatId, text) {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
      parse_mode: 'HTML',
    }),
  });
  return res.json();
}

async function sendPost(post) {
  console.log(`Отправляю пост: ${post.title || 'Без названия'}`);

  let result;
  if (post.photo) {
    result = await sendPhoto(BOT_TOKEN, CHANNEL_ID, post.photo, post.text);
  } else {
    result = await sendText(BOT_TOKEN, CHANNEL_ID, post.text);
  }

  if (result.ok) {
    console.log('Пост отправлен успешно!');
  } else {
    console.error('Ошибка отправки:', result);
  }
  return result;
}

async function sendNextPost() {
  const posts = loadPosts();
  const state = loadState();

  if (state.lastIndex >= posts.length) {
    console.log('Все посты отправлены! Добавьте новые в posts.json');
    return;
  }

  const post = posts[state.lastIndex];
  const result = await sendPost(post);

  if (result.ok) {
    state.lastIndex++;
    state.lastSentDate = new Date().toISOString().split('T')[0];
    saveState(state);
  }
}

async function testPost() {
  const posts = loadPosts();
  if (posts.length === 0) {
    console.log('Нет постов для теста');
    return;
  }
  await sendPost(posts[0]);
}

const args = process.argv.slice(2);
if (args.includes('--test')) {
  testPost();
} else {
  console.log('Бот запущен! Посты отправляются 3 раза в день: 8:00, 13:00, 18:00');
  console.log('Для теста: npm run test');
  console.log('Группа:', CHANNEL_ID);
  console.log('Постов в очереди:', loadPosts().length);

  cron.schedule('0 8,13,18 * * *', () => {
    console.log(`[${new Date().toLocaleString('ru-RU')}] Запуск отправки...`);
    sendNextPost();
  });
}
