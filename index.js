//--- 1. ПІДКЛЮЧЕННЯ ЗАЛЕЖНОСТЕЙ ---
//для створення консольних команд
const { Command } = require('commander');
//для створення XML з об'єктів
const { XMLBuilder } = require('fast-xml-parser');
//для асинхронної роботи з файлами (читання, перевірка)
const fs = require('fs').promises; 
//для створення нашого веб-сервера
const http = require('http');


//--- 2. НАЛАШТУВАННЯ АРГУМЕНТІВ КОМАНДНОГО РЯДКА ---
// Створюємо основний об'єкт програми
const program = new Command();

program
    // Реєструємо обов'язковий прапорець '-i' або '--input' (шлях до файлу)
    .requiredOption('-i, --input <path>', 'path to JSON with Titanic data')
    // Реєструємо обов'язковий прапорець '-h' або '--host' (адреса сервера)
    .requiredOption('-h, --host <link>', 'link to host')
    // Реєструємо обов'язковий прапорець '-p' або '--port' (порт сервера)
    .requiredOption('-p, --port <number>', 'server port')
    // Налаштовуємо власні повідомлення про помилки
    .configureOutput({
        writeErr: (str) => {
            // Ця функція перехоплює стандартні помилки (str) 
            // і виводить замість них більш зрозумілі повідомлення
            if (str.toLowerCase().includes('required option \'-i, --input <path>\' not specified')) {
                console.error('Помилка: Ви забули вказати прапорець -i (файл).');
            }
            else if (str.toLowerCase().includes('option \'-i, --input <path>\' argument missing')) {
                console.error('Помилка: Ви вказали -i, але не вказали шлях до файлу.');
            }
            else if (str.toLowerCase().includes('required option \'-h, --host <link>\' not specified')) {
                console.error('Помилка: Ви забули вказати прапорець -h (хост).');
            }
            else if (str.toLowerCase().includes('option \'-h, --host <link>\' argument missing')) {
                console.error('Помилка: Ви вказали -h, але не вказали адресу хоста.');
            }
            else if (str.toLowerCase().includes('required option \'-p, --port <port>\' not specified')) {
                console.error('Помилка: Ви забули вказати прапорець -p (порт).');
            }
            else if (str.toLowerCase().includes('option \'-p, --port <port>\' argument missing')) {
                console.error('Помилка: Ви вказали -p, але не вказали номер порту.');
            }
            else {
                // Виводимо будь-яку іншу помилку від commander
                console.error(str);
            }
            // Негайно зупиняємо програму з кодом помилки
            process.exit(1); 
        }
    });

// Запускаємо парсинг аргументів, які передав користувач (process.argv)
program.parse(process.argv);
// Зберігаємо всі розпарсені опції (input, host, port) у об'єкт
const options = program.opts();

//--- 3. ДОПОМІЖНІ ФУНКЦІЇ ---
/**
 * Асинхронно читає файл за вказаним шляхом і перетворює його з JSON-тексту на JavaScript-об'єкт.
 */
async function readJSON(filePath) {
    // Асинхронно чекаємо, поки файл прочитається
    const data = await fs.readFile(filePath, 'utf-8');
    // Перетворюємо текстовий вміст файлу на об'єкт/масив
    const json = JSON.parse(data);
    return json;
}

/**
 * Отримує масив пасажирів і параметри з URL,
 * повертає новий масив, відфільтрований і оброблений згідно з правилами.
 */
function processPassengerData(passengers, survivedParam, ageParam) {
    // Створюємо копію, щоб не змінити оригінальний масив
    let filteredData = passengers;

    // --- Етап 1: Фільтрація за 'survived' ---
    
    // Якщо користувач передав ?s=true, ?survived=true, ?s=1 або просто ?s
    if (survivedParam !== null && survivedParam !== 'false' && survivedParam !== '0') {
        filteredData = filteredData.filter(p => p.Survived == 1 || p.Survived === true);
    } 
    // Якщо користувач передав ?s=false або ?s=0
    else if (survivedParam === 'false' || survivedParam === '0') {
        filteredData = filteredData.filter(p => p.Survived == 0 || p.Survived === false);
    }
    // В іншому випадку (якщо survivedParam === null), нічого не робимо

    // --- Етап 2: Обробка 'age' ---
    
    // .map() створює новий масив, де кожен елемент - результат цієї функції
    const processedData = filteredData.map(p => {
        // Створюємо копію об'єкта пасажира
        const passengerData = { ...p }; 

        // Якщо параметр 'age' НЕ дорівнює 'true' або '1'
        if (ageParam !== 'true' && ageParam !== '1' && passengerData.hasOwnProperty('Age')) {
            // Видаляємо поле 'Age' з копії об'єкта
            delete passengerData.Age;
        }
        // Повертаємо оброблений об'єкт
        return passengerData;
    });

    // Повертаємо масив, який пройшов фільтрацію та обробку
    return processedData;
}

//--- 4. ГОЛОВНА АСИНХРОННА ФУНКЦІЯ (ЗАПУСК СЕРВЕРА) ---

// Ми створюємо цю функцію, щоб мати змогу використати 'await' 
// на верхньому рівні (для перевірки файлу)
async function startServer() {

    // 4.1. Асинхронно перевіряємо, чи файл взагалі існує
    try {
        // 'fs.access' перевіряє, чи доступний файл
        await fs.access(options.input); 
    } catch (err) {
        // Якщо файл не знайдено, виводимо помилку і зупиняємо програму
        console.error(`ПОМИЛКА: Неможливо отримати доступ до файлу: ${options.input}`);
        console.error(err.message);
        process.exit(1);
    }

    // 4.2. Налаштовуємо "будівельник" XML
    const builder = new XMLBuilder({
        ignoreAttributes: false, // Не ігнорувати атрибути (якщо вони є)
        format: true // Робити XML "красивим" (з відступами)
    });

    // 4.3. Створюємо HTTP-сервер
    // 'http.createServer' приймає функцію, яка буде
    // виконуватись НА КОЖЕН HTTP-ЗАПИТ до сервера
    const server = http.createServer(async (req, res) => {
        
        // 'req' (request) - що до нас прийшло
        // 'res' (response) - що ми відповімо
        
        // Використовуємо 'new URL' для легкого парсингу параметрів
        const url = new URL(req.url, `http://${req.headers.host}`);
        
        // Дістаємо параметри з URL (або 'null', якщо їх немає)
        // 'survived' або 's'
        const survived = url.searchParams.get('survived') || url.searchParams.get('s');
        // 'age' або 'a'
        const age = url.searchParams.get('age') || url.searchParams.get('a');

        try {
            // --- Початок обробки запиту ---
            
            // А) Читаємо JSON-файл (кожен раз, коли приходить запит)
            const json = await readJSON(options.input);

            // Перевіряємо, чи є дані в файлі масивом
            if (!Array.isArray(json)) {
                throw new Error('Дані у JSON-файлі не є масивом.');
            }

            // Б) Обробляємо дані згідно з параметрами URL
            const filteredResult = processPassengerData(json, survived, age);

            // В) Готуємо фінальний об'єкт для конвертації в XML
            const xmlObject = {
                passengers: { // Кореневий тег
                    passenger: filteredResult // Масив стане набором тегів <passenger>
                }
            };
            
            // Г) Конвертуємо JavaScript-об'єкт у XML-рядок
            const xmlString = builder.build(xmlObject);

            // Д) Надсилаємо успішну відповідь (200 OK)
            res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
            res.end(xmlString); // Відправляємо XML користувачу

        }
        catch (err) {
            // Якщо на будь-якому етапі (читання, парсинг) сталася помилка
            console.error(`[Помилка сервера]: ${err.message}`);
            // Надсилаємо відповідь про помилку (500 Internal Server Error)
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Помилка сервера: ' + err.message);
        }

    });

    // 4.4. Запускаємо сервер, щоб він почав слухати запити
    server.listen(options.port, options.host, () => {
        // Ця функція (callback) виконається один раз, коли сервер успішно запуститься
        console.log(`Сервер запущено за адресою http://${options.host}:${options.port}`);
        console.log(`Читання даних з файлу: ${options.input}`);
    });
}

//--- 5. ЗАПУСК ГОЛОВНОЇ ФУНКЦІЇ ---
startServer();