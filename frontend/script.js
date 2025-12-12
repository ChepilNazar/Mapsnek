// Ініціалізація іконок після завантаження сторінки
lucide.createIcons();

// Обробка Enter у полі вводу
function handleKeyPress(event) {
    if (event.key === 'Enter') {
        findMenuOptions();
    }
}

// ГОЛОВНА ФУНКЦІЯ ПОШУКУ
async function findMenuOptions() {
    const budgetInput = document.getElementById('budgetInput');
    const errorMsg = document.getElementById('errorMessage');
    const resultsGrid = document.getElementById('resultsGrid');
    const noResults = document.getElementById('noResults');
    const btnLoader = document.getElementById('btnLoader');
    const btnText = document.getElementById('btnText');
    const searchButton = document.getElementById('searchButton');

    budgetInput.addEventListener('keypress', handleKeyPress);

    const budgetAmount = parseFloat(budgetInput.value);

    // 1. Валідація суми
    if (isNaN(budgetAmount) || budgetAmount <= 0) {
        errorMsg.textContent = 'Будь ласка, введіть коректну суму';
        errorMsg.classList.remove('hidden');
        return;
    }

    errorMsg.classList.add('hidden');

    // 2. Вмикаємо стан завантаження
    searchButton.disabled = true;
    btnText.classList.add('hidden');
    btnLoader.classList.remove('hidden');

    resultsGrid.innerHTML = '';
    noResults.classList.add('hidden');

    try {
        // 3. Запит до Node.js API
        const response = await fetch('http://localhost:3000/api/restaurants');

        if (!response.ok) {
            throw new Error('Помилка мережі');
        }

        const restaurants = await response.json();
        const menuOptions = [];

        // minBudget буде оброблятися всередині findBestCombinations або буде 0
        // const minBudget = budgetAmount * 0.65;

        // 4. Пошук комбінацій
        restaurants.forEach(restaurant => {
            const affordableDishes = restaurant.dishes.filter(
                dish => dish.price <= budgetAmount
            );

            if (affordableDishes.length > 0) {
                const bestCombinations = findBestCombinations(
                    affordableDishes,
                    budgetAmount,
                    Math.min(budgetAmount * 0.65, 500) // minBudget буде або 65% від бюджету, або 500 грн (щоб показати варіанти на 500 грн для великих бюджетів)
                );

                if (bestCombinations.length > 0) {
                    menuOptions.push({
                        restaurant,
                        combinations: bestCombinations
                    });
                }
            }
        });

        // Перемішуємо результати, щоб показати більше різноманітних ресторанів
        menuOptions.sort(() => Math.random() - 0.5);

        // 5. Відображення
        setTimeout(() => {
            if (menuOptions.length === 0) {
                noResults.classList.remove('hidden');
            } else {
                renderResults(menuOptions);
            }

            searchButton.disabled = false;
            btnText.classList.remove('hidden');
            btnLoader.classList.add('hidden');
        }, 600);

    } catch (error) {
        console.error(error);
        errorMsg.textContent = 'Не вдалося зʼєднатися з сервером. Переконайтеся, що Node.js запущено.';
        errorMsg.classList.remove('hidden');

        searchButton.disabled = false;
        btnText.classList.remove('hidden');
        btnLoader.classList.add('hidden');
    }
}


// АЛГОРИТМ ПОШУКУ НАЙКРАЩИХ КОМБІНАЦІЙ (оновлено для більшої різноманітності)
function findBestCombinations(dishes, maxBudget, minBudget) {
    const combinations = [];
    const maxItemsInCombination = 6; // Максимальна кількість страв у комбінації

    // Рекурсивна функція для генерації комбінацій
    function generateCombinations(startIndex, currentCombination, currentTotal) {
        // Якщо поточна комбінація знаходиться в межах бюджету, додаємо її
        if (currentTotal >= minBudget && currentTotal <= maxBudget && currentCombination.length > 0) {
            combinations.push({ dishes: [...currentCombination], total: currentTotal });
        }

        // Якщо досягнуто максимальної кількості страв, або вичерпано страви, повертаємося
        if (currentCombination.length >= maxItemsInCombination || startIndex >= dishes.length) {
            return;
        }

        // Рекурсивний виклик для включення поточної страви
        for (let i = startIndex; i < dishes.length; i++) {
            const dish = dishes[i];
            if (currentTotal + dish.price <= maxBudget) { // Перевіряємо, чи не перевищує бюджет
                currentCombination.push(dish);
                generateCombinations(i + 1, currentCombination, currentTotal + dish.price);
                currentCombination.pop(); // Видаляємо страву для наступної ітерації (бектрекінг)
            }
        }
    }

    generateCombinations(0, [], 0);

    // Сортуємо комбінації за загальною вартістю (від більшої до меншої)
    combinations.sort((a, b) => b.total - a.total);

    return combinations;
}


// РЕНДЕР РЕЗУЛЬТАТІВ
function renderResults(options) {
    const grid = document.getElementById('resultsGrid');

    options.forEach(({ restaurant, combinations }, index) => {
        const card = document.createElement('div');

        card.className =
            "group bg-stone-800/80 backdrop-blur-md rounded-[2rem] overflow-hidden shadow-2xl border border-stone-700/50 hover:border-orange-500/30 transition-all duration-300 hover:-translate-y-1 fade-in";
        card.style.animationDelay = `${index * 100}ms`;

        const combinationsHtml = combinations.map((combo, idx) => `
            <div class="bg-stone-900/50 rounded-xl p-5 border border-stone-700/50 hover:bg-stone-900/80 hover:border-orange-500/30 transition-all flex flex-col justify-between relative overflow-hidden">
                <div class="absolute top-0 left-0 w-1 h-full bg-orange-600/50"></div>

                <div class="mb-4">
                    <div class="flex justify-between items-center mb-3">
                        <span class="font-bold text-orange-200 uppercase text-sm tracking-wider">Варіант №${idx + 1}</span>
                    </div>

                    <ul class="space-y-2.5">
                        ${combo.dishes.map(dish => `
                            <li class="flex justify-between items-start text-sm border-b border-stone-800 pb-2 last:border-0 last:pb-0">
                                <span class="text-stone-200 font-medium pr-2">${dish.name}</span>
                                <span class="text-stone-400 whitespace-nowrap">${dish.price} ₴</span>
                            </li>
                        `).join('')}
                    </ul>
                </div>

                <div class="flex items-center justify-end gap-3 pt-3 border-t border-stone-800/80 mt-auto">
                    <span class="text-stone-400 text-sm font-medium">Разом:</span>
                    <span class="text-xl font-extrabold text-orange-400 bg-orange-950/40 px-3 py-1 rounded-lg border border-orange-900/50">
                        ${parseFloat(combo.total).toFixed(2)} ₴
                    </span>
                </div>
            </div>
        `).join('');

        card.innerHTML = `
            <div class="relative h-64 overflow-hidden">
                <img src="${restaurant.imageUrl}" alt="${restaurant.name}"
                    class="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-500">

                <div class="absolute inset-0 bg-gradient-to-t from-stone-900 via-stone-900/40 to-transparent"></div>

                <div class="absolute bottom-0 left-0 p-6 w-full">
                    <div class="flex justify-between items-end">
                        <div>
                            <p class="text-orange-300 font-medium text-sm uppercase tracking-wider mb-1">${restaurant.category}</p>
                            <h2 class="text-4xl font-bold text-white mb-2 drop-shadow-md">${restaurant.name}</h2>
                        </div>

                        <div class="flex items-center gap-1.5 bg-orange-500 text-white px-3 py-1.5 rounded-full font-bold shadow-lg">
                            <i data-lucide="star" class="w-4 h-4 fill-current"></i>
                            <span class="text-lg">${restaurant.rating}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div class="p-6 md:p-8 relative">
                <div class="flex flex-wrap gap-y-3 mb-8 text-stone-300 border-b border-stone-700/50 pb-6">
                    <div class="w-full md:w-1/2 flex items-center gap-2 pr-4">
                        <i data-lucide="map-pin" class="text-orange-500 w-4 h-4"></i>
                        <a href="${restaurant.mapsUrl}" target="_blank"
                           class="hover:text-orange-300 transition-colors truncate underline-offset-2 hover:underline">
                            ${restaurant.address}
                        </a>
                    </div>

                    <div class="w-1/2 md:w-1/4 flex items-center gap-2">
                        <i data-lucide="clock" class="text-orange-500 w-4 h-4"></i>
                        <span class="truncate">${restaurant.hours}</span>
                    </div>

                    <div class="w-1/2 md:w-1/4 flex items-center gap-2">
                        <i data-lucide="phone" class="text-orange-500 w-4 h-4"></i>
                        <span class="truncate">${restaurant.phone}</span>
                    </div>
                </div>

                <h3 class="font-bold text-xl mb-6 text-white flex items-center gap-2">
                    <i data-lucide="utensils-crossed" class="text-orange-500 w-5 h-5"></i>
                    Рекомендовані меню для вас:
                </h3>

                <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    ${combinationsHtml}
                </div>
            </div>
        `;

        grid.appendChild(card);
    });

    // Переініціалізація іконок
    // lucide.createIcons();
}
