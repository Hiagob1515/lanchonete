const express = require('express');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'lanchonete-secreta';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || bcrypt.hashSync('senha123', 10);
const WHATSAPP_NUMBER = process.env.WHATSAPP_NUMBER || '5527998801314';

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database(path.join(__dirname, 'database.db'));

function runDb(query, params = []) {
  return new Promise((resolve, reject) => {
    db.run(query, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

function getDb(query, params = []) {
  return new Promise((resolve, reject) => {
    db.get(query, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function allDb(query, params = []) {
  return new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

async function initializeDatabase() {
  await runDb(`CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    address TEXT,
    paymentMethod TEXT,
    code TEXT
  )`);

  await runDb(`CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL
  )`);

  await runDb(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    categoryId INTEGER NOT NULL,
    price REAL NOT NULL,
    description TEXT,
    promotion INTEGER DEFAULT 0,
    FOREIGN KEY(categoryId) REFERENCES categories(id)
  )`);

  await runDb(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customerId INTEGER,
    customerName TEXT,
    phone TEXT,
    address TEXT,
    paymentMethod TEXT,
    total REAL,
    status TEXT DEFAULT 'em rota',
    code TEXT,
    createdAt TEXT,
    whatsappLink TEXT,
    FOREIGN KEY(customerId) REFERENCES customers(id)
  )`);

  await runDb(`CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orderId INTEGER,
    productId INTEGER,
    quantity INTEGER,
    price REAL,
    FOREIGN KEY(orderId) REFERENCES orders(id),
    FOREIGN KEY(productId) REFERENCES products(id)
  )`);

  const categories = await allDb('SELECT * FROM categories');
  if (categories.length === 0) {
    await runDb('INSERT INTO categories (name) VALUES (?), (?), (?), (?)', [
      'Lanches', 'Porções', 'Bebidas', 'Sobremesas'
    ]);
  }

  const products = await allDb('SELECT * FROM products');
  if (products.length === 0) {
    await runDb(`INSERT INTO products (name, categoryId, price, description, promotion) VALUES
      ('X-Burger', 1, 18.90, 'Pão, hamburguer, queijo, alface, tomate, molho especial', 1),
      ('X-Salada', 1, 22.50, 'Hambúrguer, ovo, alface, tomate, queijo e maionese', 0),
      ('Batata Frita Média', 2, 12.50, 'Batata frita crocante e salgadinha', 1),
      ('Frango a Passarinho', 2, 28.00, 'Porção de frango temperado', 0),
      ('Refrigerante 2L', 3, 14.90, 'Coca-Cola, Guaraná ou Fanta', 0),
      ('Suco Natural', 3, 10.00, 'Suco natural do dia', 1),
      ('Pudim de Leite', 4, 9.50, 'Pudim cremoso com calda', 0),
      ('Brownie com Sorvete', 4, 16.00, 'Brownie quente com sorvete de creme', 1)
    `);
  }
}

function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function createWhatsappLink(order) {
  const message = [];
  message.push('Pedido para lanchonete:');
  message.push(`Cliente: ${order.customerName}`);
  message.push(`Telefone: ${order.phone}`);
  message.push(`Endereço: ${order.address}`);
  message.push(`Pagamento: ${order.paymentMethod}`);
  message.push('Itens:');
  order.items.forEach(item => {
    message.push(`- ${item.quantity}x ${item.name} (R$ ${item.price.toFixed(2)})`);
  });
  message.push(`Total: R$ ${order.total.toFixed(2)}`);
  message.push(`Código do cliente: ${order.code}`);
  const text = encodeURIComponent(message.join('\n'));
  return `https://api.whatsapp.com/send?phone=${WHATSAPP_NUMBER}&text=${text}`;
}

function verifyAdminToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'Token não informado' });
  const token = authHeader.replace('Bearer ', '');
  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) return res.status(401).json({ error: 'Token inválido' });
    req.admin = decoded;
    next();
  });
}

app.get('/api/categories', async (req, res) => {
  const categories = await allDb('SELECT * FROM categories');
  res.json(categories);
});

app.get('/api/promotions', async (req, res) => {
  const promotions = await allDb('SELECT p.*, c.name as category FROM products p JOIN categories c ON c.id = p.categoryId WHERE promotion = 1');
  res.json(promotions);
});

app.get('/api/products', async (req, res) => {
  const categoryId = req.query.categoryId;
  if (categoryId) {
    const products = await allDb('SELECT p.*, c.name as category FROM products p JOIN categories c ON c.id = p.categoryId WHERE categoryId = ?', [categoryId]);
    return res.json(products);
  }
  const products = await allDb('SELECT p.*, c.name as category FROM products p JOIN categories c ON c.id = p.categoryId');
  res.json(products);
});

app.post('/api/customer', async (req, res) => {
  const { name, phone, address, paymentMethod } = req.body;
  if (!name || !phone) {
    return res.status(400).json({ error: 'Nome e telefone são obrigatórios' });
  }
  const code = generateCode();
  const existing = await getDb('SELECT * FROM customers WHERE phone = ?', [phone]);
  if (existing) {
    await runDb('UPDATE customers SET name = ?, address = ?, paymentMethod = ?, code = ? WHERE phone = ?', [name, address, paymentMethod, code, phone]);
    return res.json({ id: existing.id, name, phone, address, paymentMethod, code });
  }
  const result = await runDb('INSERT INTO customers (name, phone, address, paymentMethod, code) VALUES (?, ?, ?, ?, ?)', [name, phone, address, paymentMethod, code]);
  res.json({ id: result.lastID, name, phone, address, paymentMethod, code });
});

app.post('/api/order', async (req, res) => {
  const { customerId, customerName, phone, address, paymentMethod, items, total } = req.body;
  if (!customerName || !phone || !items || !items.length || !total) {
    return res.status(400).json({ error: 'Dados de pedido incompletos' });
  }
  let customer = null;
  if (customerId) {
    customer = await getDb('SELECT * FROM customers WHERE id = ?', [customerId]);
  }
  if (!customer) {
    const customerCode = generateCode();
    const existing = await getDb('SELECT * FROM customers WHERE phone = ?', [phone]);
    if (existing) {
      customer = existing;
    } else {
      const insertCustomer = await runDb('INSERT INTO customers (name, phone, address, paymentMethod, code) VALUES (?, ?, ?, ?, ?)', [customerName, phone, address, paymentMethod, customerCode]);
      customer = { id: insertCustomer.lastID, name: customerName, phone, address, paymentMethod, code: customerCode };
    }
  }
  const orderCode = generateCode();
  const createdAt = new Date().toISOString();
  const order = {
    customerName,
    phone,
    address,
    paymentMethod,
    total,
    code: orderCode,
    items
  };
  const whatsappLink = createWhatsappLink(order);
  const orderResult = await runDb('INSERT INTO orders (customerId, customerName, phone, address, paymentMethod, total, status, code, createdAt, whatsappLink) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    customer.id,
    customerName,
    phone,
    address,
    paymentMethod,
    total,
    'em rota',
    orderCode,
    createdAt,
    whatsappLink
  ]);

  const orderId = orderResult.lastID;
  for (const item of items) {
    const product = await getDb('SELECT * FROM products WHERE id = ?', [item.productId]);
    await runDb('INSERT INTO order_items (orderId, productId, quantity, price) VALUES (?, ?, ?, ?)', [orderId, item.productId, item.quantity, product.price]);
  }

  res.json({ orderId, whatsappLink, code: orderCode });
});

app.post('/api/admin/login', async (req, res) => {
  const { username, password } = req.body;
  if (username !== ADMIN_USER || !bcrypt.compareSync(password, ADMIN_PASSWORD_HASH)) {
    return res.status(401).json({ error: 'Usuário ou senha inválidos' });
  }
  const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: '8h' });
  res.json({ token });
});

app.get('/api/admin/orders', verifyAdminToken, async (req, res) => {
  const orders = await allDb('SELECT * FROM orders ORDER BY createdAt DESC');
  for (const order of orders) {
    order.items = await allDb('SELECT oi.quantity, oi.price, p.name FROM order_items oi JOIN products p ON p.id = oi.productId WHERE oi.orderId = ?', [order.id]);
  }
  res.json(orders);
});

app.get('/api/admin/customers', verifyAdminToken, async (req, res) => {
  const customers = await allDb('SELECT * FROM customers');
  const result = [];
  for (const customer of customers) {
    const frequent = await allDb(`
      SELECT p.name, SUM(oi.quantity) AS totalQuantity
      FROM orders o
      JOIN order_items oi ON oi.orderId = o.id
      JOIN products p ON p.id = oi.productId
      WHERE o.customerId = ?
      GROUP BY p.name
      ORDER BY totalQuantity DESC
      LIMIT 1`, [customer.id]);
    result.push({
      ...customer,
      mostFrequentItem: frequent[0] ? frequent[0].name : null
    });
  }
  res.json(result);
});

app.post('/api/admin/order/:id/status', verifyAdminToken, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const allowed = ['entregue', 'não entregue', 'em rota'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Status inválido' });
  }
  await runDb('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
  res.json({ success: true });
});

app.get('/api/customer/:phone', async (req, res) => {
  const { phone } = req.params;
  const customer = await getDb('SELECT * FROM customers WHERE phone = ?', [phone]);
  if (!customer) return res.status(404).json({ error: 'Cliente não encontrado' });
  const favorite = await getDb(`SELECT p.name, SUM(oi.quantity) AS totalQuantity
    FROM orders o
    JOIN order_items oi ON oi.orderId = o.id
    JOIN products p ON p.id = oi.productId
    WHERE o.customerId = ?
    GROUP BY p.name
    ORDER BY totalQuantity DESC
    LIMIT 1`, [customer.id]);
  res.json({
    ...customer,
    mostFrequentItem: favorite ? favorite.name : null
  });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initializeDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Servidor rodando em http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Erro ao inicializar o banco de dados:', error);
    process.exit(1);
  });
