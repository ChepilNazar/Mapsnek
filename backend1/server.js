const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
const PORT = 3000;

// 1. Дозволяємо сайту (фронтенду) робити запити до сервера
app.use(cors());
app.use(express.json());

// 2. Налаштування підключення до Бази Даних
// ЗМІНІТЬ 'password' НА ВАШ ПАРОЛЬ ВІД POSTGRES
const pool = new Pool({
  user: 'postgres',       // Ім'я користувача (зазвичай postgres)
  host: 'localhost',      // Де знаходиться база (локально)
  database: 'lox', // Ім'я вашої бази даних (яку ви створили)
  password: '17032203',       // ВАШ ПАРОЛЬ (наприклад: '1234', 'admin', 'root')
  port: 5432,             // Стандартний порт PostgreSQL
});

// 3. API Маршрут: Отримати всі ресторани зі стравами
app.get('/api/restaurants', async (req, res) => {
  try {
    console.log('Отримано запит на список ресторанів...');
    // КРОК А: Отримуємо список самих ресторанів
    const restaurantsResult = await pool.query('SELECT * FROM restaurants ORDER BY rating DESC');
    const restaurants = restaurantsResult.rows;

    // КРОК Б: Для кожного ресторану знаходимо його страви
    // Ми використовуємо цикл, щоб зібрати повну структуру даних для фронтенду
    for (let i = 0; i < restaurants.length; i++) {
      const restaurant = restaurants[i];
      // Отримуємо страви для поточного ресторану
      const dishesResult = await pool.query(
        'SELECT name, price FROM menu_items WHERE restaurant_id = $1', 
        [restaurant.id]
      );
      
      // Додаємо масив страв до об'єкта ресторану
      restaurant.dishes = dishesResult.rows;

      // КРОК В: Адаптація назв полів
      // База даних віддає "image_url", а сайт чекає "imageUrl". Виправляємо це:
      restaurant.imageUrl = restaurant.image_url;
      restaurant.mapsUrl = restaurant.maps_url;
      // (Необов'язково) Можна видалити старі поля, щоб не засмічувати відповідь
      delete restaurant.image_url;
      delete restaurant.maps_url;
    }

    // Відправляємо готовий JSON на сайт
    console.log(`Успішно відправлено ${restaurants.length} ресторанів.`);
    res.json(restaurants);
  } catch (err) {
    console.error('Помилка сервера:', err.message);
    res.status(500).send('Помилка сервера');
  }
});

// Нова функція для пошуку комбінацій страв (оптимізована)
async function findCombinationsOptimized(targetSum, allDishes, tolerance = 0.10, maxResults = 50) {
  const foundCombinations = [];
  const minPrice = targetSum * (1 - tolerance);
  const maxPrice = targetSum * (1 + tolerance);

  // Сортуємо страви за ціною, щоб швидше знаходити комбінації
  const sortedDishes = allDishes.sort((a, b) => a.price - b.price);

  function backtrack(currentCombo, currentSum, startIndex) {
    if (currentSum >= minPrice && currentSum <= maxPrice) {
      foundCombinations.push({ combo: [...currentCombo], totalPrice: currentSum });
      if (foundCombinations.length >= maxResults) {
        return true; // Досягнуто максимальної кількості результатів
      }
    }

    if (currentSum > maxPrice) {
      return false; // Поточна сума перевищила максимальне значення
    }

    for (let i = startIndex; i < sortedDishes.length; i++) {
      const dish = sortedDishes[i];
      currentCombo.push(dish);
      if (backtrack(currentCombo, currentSum + dish.price, i + 1)) {
        return true;
      }
      currentCombo.pop();
    }
    return false;
  }

  backtrack([], 0, 0);

  // Сортуємо знайдені комбінації за близькістю до targetSum
  foundCombinations.sort((a, b) => {
    const diffA = Math.abs(a.totalPrice - targetSum);
    const diffB = Math.abs(b.totalPrice - targetSum);
    return diffA - diffB;
  });

  return foundCombinations.slice(0, maxResults);
}

// 4. API Маршрут: Отримати комбінації страв за заданою ціною (оновлений)
app.get('/api/combinations', async (req, res) => {
  try {
    const targetSum = parseFloat(req.query.sum);
    if (isNaN(targetSum) || targetSum <= 0) {
      return res.status(400).send('Будь ласка, вкажіть дійсну суму для пошуку.');
    }

    console.log(`Отримано запит на комбінації страв на суму ${targetSum} (наближено)...`);

    // Отримуємо всі страви з їх цінами та restaurant_id
    const allDishesResult = await pool.query('SELECT id, name, price, restaurant_id FROM menu_items');
    const allDishes = allDishesResult.rows.map(dish => ({ ...dish, price: parseFloat(dish.price) }));

    const combinationsWithPrices = await findCombinationsOptimized(targetSum, allDishes);

    // Групуємо знайдені комбінації за ресторанами
    const groupedCombinations = {};

    combinationsWithPrices.forEach(({ combo, totalPrice }) => {
      const restaurantIdsInCombo = new Set(combo.map(d => d.restaurant_id));

      restaurantIdsInCombo.forEach(restaurantId => {
        if (!groupedCombinations[restaurantId]) {
          groupedCombinations[restaurantId] = { restaurant: null, combinations: [] };
        }

        // Перевіряємо, чи така комбінація (за набором страв) вже існує для цього ресторану
        const comboDishIds = combo.map(d => d.id).sort().join(',');
        const existingCombo = groupedCombinations[restaurantId].combinations.find(c => 
          c.combo.map(d => d.id).sort().join(',') === comboDishIds
        );

        if (!existingCombo) {
          groupedCombinations[restaurantId].combinations.push({ combo, totalPrice });
        }
      });
    });

    // Завантажуємо інформацію про ресторани
    const restaurantIds = Object.keys(groupedCombinations);
    if (restaurantIds.length > 0) {
      const restaurantsResult = await pool.query('SELECT id, name, category, rating, address, phone, hours, image_url, maps_url FROM restaurants WHERE id = ANY($1::int[])', [restaurantIds]);
      restaurantsResult.rows.forEach(r => {
        if (groupedCombinations[r.id]) {
          groupedCombinations[r.id].restaurant = { 
            ...r, 
            imageUrl: r.image_url, 
            mapsUrl: r.maps_url 
          };
          delete groupedCombinations[r.id].restaurant.image_url;
          delete groupedCombinations[r.id].restaurant.maps_url;
        }
      });
    }

    const finalResult = Object.values(groupedCombinations).filter(g => g.restaurant !== null && g.combinations.length > 0);

    console.log(`Знайдено ${combinationsWithPrices.length} наближених комбінацій.`);
    res.json(finalResult);

  } catch (err) {
    console.error('Помилка сервера при пошуку комбінацій:', err.message);
    res.status(500).send('Помилка сервера при пошуку комбінацій');
  }
});

// 4. Запуск сервера
app.listen(PORT, () => {
  console.log(`--------------------------------------------------`);
  console.log(`Сервер запущено!`);
  console.log(`Адреса API: http://localhost:3000/api/restaurants`);
  console.log(`Адреса API для комбінацій: http://localhost:3000/api/combinations?sum=700`);
  console.log(`--------------------------------------------------`);
});

