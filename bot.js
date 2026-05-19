const TelegramBot = require('node-telegram-bot-api');
const cron = require('node-cron');
const sqlite3 = require('sqlite3').verbose();
const express = require('express');
const fs = require('fs');

const app = express();

// ===== WEB SERVER FOR RENDER =====
app.get('/', (req, res) => {
  res.send('Ansar Bot работает');
});

app.listen(process.env.PORT || 3000, () => {
  console.log('Web server started');
});

// ===== TOKEN =====
const token = '8877275252:AAE3232GTgkezRGKY1FHmDoRMiRZCU0RVAQ';

// ===== BOT =====
const bot = new TelegramBot(token, { polling: true });

console.log('Бот запущен');

// ===== DATABASE =====
const db = new sqlite3.Database('./database.db');

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      chat_id INTEGER PRIMARY KEY,
      favorites TEXT DEFAULT '[]'
    )
  `);
});

// ===== USERS =====
const users = new Set();

// ===== АЯТЫ =====
const ayats = [
  {
    text: "Воистину, с тягостью — облегчение.",
    source: "Коран 94:6",
    explanation: "После трудностей приходит облегчение.",
    theme: "Терпение",
    image: "./images/patience.jpg"
  },
  {
    text: "Аллах не возлагает на душу сверх её возможностей.",
    source: "Коран 2:286",
    explanation: "Ты справишься с тем, что тебе дано.",
    theme: "Сила",
    image: "./images/strength.jpg"
  },
  {
    text: "Поминайте Меня, и Я буду помнить вас.",
    source: "Коран 2:152",
    explanation: "Всегда поминай Аллаха.",
    theme: "Зикр",
    image: "./images/zikr.jpg"
  },
  {
    text: "Поистине, Аллах любит терпеливых.",
    source: "Коран 3:146",
    explanation: "Терпение — качество любимых Аллахом.",
    theme: "Терпение",
    image: "./images/patience.jpg"
  }
];

// ===== СОХРАНЕНИЕ ПОЛЬЗОВАТЕЛЯ =====
function saveUser(chatId) {
  users.add(chatId);

  db.run(
    `INSERT OR IGNORE INTO users (chat_id) VALUES (?)`,
    [chatId]
  );
}

// ===== СЛУЧАЙНЫЙ АЯТ =====
function getRandomAyat() {
  return ayats[Math.floor(Math.random() * ayats.length)];
}

// ===== ГЛАВНОЕ МЕНЮ =====
function sendMainMenu(chatId) {
  bot.sendMessage(chatId, '☪️ Добро пожаловать в Ansar Bot', {
    reply_markup: {
      keyboard: [
        ['📖 Аят дня'],
        ['⭐ Избранное', '👤 Профиль'],
        ['📚 Темы']
      ],
      resize_keyboard: true
    }
  });
}

// ===== START =====
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;

  saveUser(chatId);

  sendMainMenu(chatId);
});

// ===== ОБРАБОТКА КНОПОК =====
bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;

  saveUser(chatId);

  // ===== АЯТ ДНЯ =====
  if (text === '📖 Аят дня') {

    const a = getRandomAyat();

    if (fs.existsSync(a.image)) {
      await bot.sendPhoto(
        chatId,
        a.image,
        {
          caption:
`📖 Аят дня

${a.text}

📚 ${a.source}

💡 ${a.explanation}

🕌 Тема: ${a.theme}`
        }
      );
    } else {
      await bot.sendMessage(
        chatId,
`📖 Аят дня

${a.text}

📚 ${a.source}

💡 ${a.explanation}

🕌 Тема: ${a.theme}`
      );
    }
  }

  // ===== ПРОФИЛЬ =====
  if (text === '👤 Профиль') {

    db.get(
      `SELECT favorites FROM users WHERE chat_id = ?`,
      [chatId],
      (err, row) => {

        let favs = [];

        if (row && row.favorites) {
          favs = JSON.parse(row.favorites);
        }

        bot.sendMessage(
          chatId,
`👤 Ваш профиль

⭐ Избранных аятов: ${favs.length}

🕌 Ansar Bot Pro`
        );
      }
    );
  }

  // ===== ИЗБРАННОЕ =====
  if (text === '⭐ Избранное') {

    db.get(
      `SELECT favorites FROM users WHERE chat_id = ?`,
      [chatId],
      (err, row) => {

        let favs = [];

        if (row && row.favorites) {
          favs = JSON.parse(row.favorites);
        }

        if (favs.length === 0) {
          bot.sendMessage(chatId, '⭐ Избранных аятов пока нет');
          return;
        }

        let message = '⭐ Ваши избранные аяты:\n\n';

        favs.forEach((f, index) => {
          message += `${index + 1}. ${f}\n\n`;
        });

        bot.sendMessage(chatId, message);
      }
    );
  }

  // ===== ТЕМЫ =====
  if (text === '📚 Темы') {

    bot.sendMessage(chatId, 'Выберите тему:', {
      reply_markup: {
        keyboard: [
          ['🕌 Терпение', '💰 Ризк'],
          ['❤️ Вера', '🤲 Дуа'],
          ['⬅️ Назад']
        ],
        resize_keyboard: true
      }
    });
  }

  // ===== НАЗАД =====
  if (text === '⬅️ Назад') {
    sendMainMenu(chatId);
  }

  // ===== ТЕРПЕНИЕ =====
  if (text === '🕌 Терпение') {

    const filtered = ayats.filter(a => a.theme === 'Терпение');

    const a = filtered[Math.floor(Math.random() * filtered.length)];

    bot.sendMessage(
      chatId,
`🕌 Тема: Терпение

${a.text}

📚 ${a.source}

💡 ${a.explanation}`
    );
  }

  // ===== ДОБАВИТЬ В ИЗБРАННОЕ =====
  if (text === '/fav') {

    const a = getRandomAyat();

    db.get(
      `SELECT favorites FROM users WHERE chat_id = ?`,
      [chatId],
      (err, row) => {

        let favs = [];

        if (row && row.favorites) {
          favs = JSON.parse(row.favorites);
        }

        favs.push(a.text);

        db.run(
          `UPDATE users SET favorites = ? WHERE chat_id = ?`,
          [JSON.stringify(favs), chatId]
        );

        bot.sendMessage(chatId, '⭐ Аят добавлен в избранное');
      }
    );
  }
});

// ===== ЕЖЕДНЕВНЫЙ АЯТ =====
cron.schedule('30 10 * * *', () => {

  console.log('Рассылка аятов...');

  users.forEach((chatId) => {

    const a = getRandomAyat();

    if (fs.existsSync(a.image)) {

      bot.sendPhoto(
        chatId,
        a.image,
        {
          caption:
`🌙 Ежедневный аят

${a.text}

📚 ${a.source}

💡 ${a.explanation}`
        }
      );

    } else {

      bot.sendMessage(
        chatId,
`🌙 Ежедневный аят

${a.text}

📚 ${a.source}

💡 ${a.explanation}`
      );
    }
  });

}, {
  timezone: "Europe/Moscow"
});
