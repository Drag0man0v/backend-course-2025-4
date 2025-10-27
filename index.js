//підключ бібліотеки
const { program } = require('commander'); //обробка аргументів командного рядка
const { XMLBuilder } = require('fast-xml-parser');// для перетворення json на xml
const fs = require('fs');//для роботи з файлами, асинхронного прочитання 
const http = require('http');//для створення сервера 

program
    .requiredOption('-i, --input <path>', 'path to JSON with Titanc data')
    .requiredOption('-h, --host <link>', 'link to host')
    .requiredOption('-p, --port <number>', 'server port')
    .configureOutput({
        writeErr: (str) => {
            if (str.toLowerCase().includes('required option \'-i, --input <path>\' not specified')) {//не вказали взагалі
                console.error('Please, specify input file');
            }
            else if (str.toLowerCase().includes('option \'-i, --input <path>\' argument missing')) {
                console.error('Cannot find input file');
            }
            else if (str.toLowerCase().includes('required option \'-h, --host <link>\' not specified')) {
                console.error('Please, specify host');
            }
            else if (str.toLowerCase().includes('option \'-h, --host <link>\' argument missing')) {
                console.error('Cannot find host');
            }
            else if (str.toLowerCase().includes('required option \'-p, --port <port>\' not specified')) {
                console.error('Please, specify port');
            }
            else if (str.toLowerCase().includes('option \'-p, --input <port>\' argument missing')) {
                console.error('Cannot find port');
            }
            else {
                console.error(str);
            }
            process.exit(1);
        }
    });


program.parse(process.argv);//парсимо вхідні аргументи

const options = program.opts();//

// Перевірка існування файлу
if (!fs.existsSync(options.input)) {
  console.error("Cannot Find Input File"); // кастомна помилка, якщо файлу нема
  process.exit(1);
}

async function readJSON(filePath) {
    try {
        const data = await fs.readFile(filePath, 'utf-8');
        const json = JSON.parse(data);
        return json;
    }
    catch (err) {
        console.log('Error reading json: ', err.message);
        return null;
    }
}

const builder = new XMLBuilder({
  ignoreAttributes: false,
  format: true
});


// --- 2. Створення та запуск HTTP-сервера ---
// Створюємо сервер, (req, res) - це функція, що обробляє кожен запит
const server = http.createServer((req, res) => {
  // Поки що сервер просто відповідає "Привіт!"
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Веб-сервер працює!');
});

// Запускаємо сервер, використовуючи опції з commander
server.listen(options.port, options.host, () => {
  console.log(`Сервер успішно запущено за адресою http://${options.host}:${options.port}`);
  console.log(`Nodemon стежить за змінами...`);
});