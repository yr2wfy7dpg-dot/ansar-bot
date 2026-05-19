const TelegramBot = require('node-telegram-bot-api');
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');
const cron = require('node-cron');

const token = '8877275252:AAE3232GTgkezRGKY1FHmDoRMiRZCU0RVAQ';
const bot = new TelegramBot(token, { polling: true });

console.log("Бот запущен");

const ADMIN_ID = 1262666901;

// ===== DB =====
const db = new sqlite3.Database('./bot.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT,
    count INTEGER DEFAULT 0
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER,
    text TEXT
  )`);
});

// ===== LOAD AYATS =====
function loadAyats() {
  return JSON.parse(fs.readFileSync('./ayats.json', 'utf8'));
}

let ayats = loadAyats();

// ===== THEME IMAGES =====
const themeImages = {
  stress: "stress.jpg",
  rizq: "rizq.jpg",
  patience: "patience.jpg",
  namaz: "namaz.jpg"
};

// ===== BUTTONS =====
const buttons = {
  stress: "😔 Тревога",
  rizq: "💰 Ризк",
  patience: "🤲 Терпение",
  namaz: "🕌 Намаз"
};

const reverseButtons = {
  "😔 Тревога": "stress",
  "💰 Ризк": "rizq",
  "🤲 Терпение": "patience",
  "🕌 Намаз": "namaz"
};

// ===== QUEUE (без повторов внутри темы) =====
const queues = {};

function shuffle(arr) {
  return arr.sort(() => Math.random() - 0.5);
}

function getNext(theme) {
  if (!queues[theme] || queues[theme].length === 0) {
    queues[theme] = shuffle([...ayats[theme]]);
  }
  return queues[theme].shift();
}

// ===== MENU =====
function menu(id) {
  bot.sendMessage(id, "📱 Главное меню:", {
    reply_markup: {
      keyboard: [
        ["📖 Аяты"],
        ["⭐ Избранное", "🧠 Профиль"]
      ],
      resize_keyboard: true
    }
  });
}

// ===== START =====
bot.onText(/\/start/, (msg) => {

  db.run(`INSERT OR IGNORE INTO users (id, name, count) VALUES (?, ?, 0)`,
    [msg.chat.id, msg.chat.first_name]);

  menu(msg.chat.id);
});

// ===== MAIN =====
bot.on('message', (msg) => {

  if (!msg.text) return;

  const id = msg.chat.id;
  const text = msg.text.trim();

  // MENU
  if (text === "📖 Аяты") {
    return bot.sendMessage(id, "Выбери тему:", {
      reply_markup: {
        keyboard: [
          [buttons.stress, buttons.rizq],
          [buttons.patience, buttons.namaz],
          ["⬅️ Назад"]
        ],
        resize_keyboard: true
      }
    });
  }

  if (text === "⬅️ Назад") return menu(id);

  // PROFILE
  if (text === "🧠 Профиль") {
    db.get(`SELECT * FROM users WHERE id = ?`, [id], (err, row) => {
      bot.sendMessage(id,
`👤 Профиль

Имя: ${msg.chat.first_name}
Просмотрено: ${row?.count || 0}`);
    });
    return;
  }

  // FAVORITES
  if (text === "⭐ Избранное") {
    db.all(`SELECT text FROM favorites WHERE id = ?`, [id], (err, rows) => {
      if (!rows.length) return bot.sendMessage(id, "⭐ Пусто");
      bot.sendMessage(id, rows.map(r => r.text).join("\n\n"));
    });
    return;
  }

  // THEMES
  const theme = reverseButtons[text];

  if (theme) {

    const a = getNext(theme);

    db.run(`UPDATE users SET count = count + 1 WHERE id = ?`, [id]);

    const imgPath = path.join(__dirname, "images", themeImages[theme]);

    return bot.sendPhoto(id, imgPath, {
      caption:
`📖 Аят

${a.arabic}

${a.text}

${a.source}`
    });
  }
});

// ===== DAILY NOTIFICATION 10:30 =====
cron.schedule('30 10 * * *', () => {

  console.log("📢 Рассылка аята дня");

  db.all(`SELECT id FROM users`, [], (err, users) => {

    if (!users) return;

    const allAyats = [];

    Object.keys(ayats).forEach(theme => {
      ayats[theme].forEach(a => {
        allAyats.push(a);
      });
    });

    users.forEach(u => {

      const a = allAyats[Math.floor(Math.random() * allAyats.length)];

      bot.sendMessage(u.id,
`🌙 Аят дня

${a.arabic}

${a.text}

${a.source}`).catch(() => {});
    });
  });

}, {
  timezone: "Europe/Vilnius"
});