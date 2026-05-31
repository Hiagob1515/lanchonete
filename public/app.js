const api = {
  categories: '/api/categories',
  promotions: '/api/promotions',
  products: '/api/products',
  order: '/api/order',
  customer: '/api/customer'
};

const state = {
  categories: [],
  products: [],
  promotions: [],
  cart: []
};

const categoriesEl = document.getElementById('categories');
const productsEl = document.getElementById('products');
const promotionsEl = document.getElementById('promotions');
const cartItemsEl = document.getElementById('cartItems');
const cartTotalEl = document.getElementById('cartTotal');
const orderForm = document.getElementById('orderForm');
const orderResultEl = document.getElementById('orderResult');

function formatPrice(value) {
  return value.toFixed(2).replace('.', ',');
}

function renderCategories() {
  categoriesEl.innerHTML = '';
  const allButton = document.createElement('button');
  allButton.className = 'category-badge active';
  allButton.textContent = 'Todos';
  allButton.addEventListener('click', () => filterProducts());
  categoriesEl.appendChild(allButton);

  state.categories.forEach(category => {
    const button = document.createElement('button');
    button.className = 'category-badge';
    button.textContent = category.name;
    button.addEventListener('click', () => filterProducts(category.id, button));
    categoriesEl.appendChild(button);
  });
}

function renderPromotions() {
  promotionsEl.innerHTML = '';
  if (state.promotions.length === 0) {
    promotionsEl.textContent = 'Nenhuma promoção disponível no momento.';
    return;
  }
  state.promotions.forEach(item => {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <strong>${item.name}</strong>
      <p>${item.description}</p>
      <div>Categoria: ${item.category}</div>
      <div><strong>R$ ${formatPrice(item.price)}</strong></div>
    `;
    promotionsEl.appendChild(card);
  });
}

function renderProducts(products = state.products) {
  productsEl.innerHTML = '';
  if (!products.length) {
    productsEl.textContent = 'Nenhum produto encontrado.';
    return;
  }
  products.forEach(item => {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <strong>${item.name}</strong>
      <p>${item.description || 'Sem descrição.'}</p>
      <div>Categoria: ${item.category}</div>
      <div><strong>R$ ${formatPrice(item.price)}</strong></div>
      <button class="btn btn-secondary">Adicionar</button>
    `;
    const button = card.querySelector('button');
    button.addEventListener('click', () => addToCart(item));
    productsEl.appendChild(card);
  });
}

function renderCart() {
  cartItemsEl.innerHTML = '';
  if (!state.cart.length) {
    cartItemsEl.innerHTML = '<p>O carrinho está vazio.</p>';
    cartTotalEl.textContent = '0,00';
    return;
  }
  state.cart.forEach(item => {
    const row = document.createElement('div');
    row.className = 'card';
    row.innerHTML = `
      <strong>${item.name}</strong>
      <div>Quantidade: ${item.quantity}</div>
      <div>Subtotal: R$ ${formatPrice(item.quantity * item.price)}</div>
      <button class="btn btn-secondary">Remover</button>
    `;
    row.querySelector('button').addEventListener('click', () => removeFromCart(item.productId));
    cartItemsEl.appendChild(row);
  });
  const total = state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  cartTotalEl.textContent = formatPrice(total);
}

function addToCart(product) {
  const existing = state.cart.find(item => item.productId === product.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    state.cart.push({
      productId: product.id,
      name: product.name,
      price: product.price,
      quantity: 1
    });
  }
  renderCart();
}

function removeFromCart(productId) {
  state.cart = state.cart.filter(item => item.productId !== productId);
  renderCart();
}

function filterProducts(categoryId, button) {
  document.querySelectorAll('.category-badge').forEach(el => el.classList.remove('active'));
  if (button) button.classList.add('active');
  else document.querySelector('.category-badge').classList.add('active');

  if (!categoryId) {
    renderProducts();
    return;
  }
  const filtered = state.products.filter(item => item.categoryId === categoryId);
  renderProducts(filtered);
}

async function loadCategories() {
  const response = await fetch(api.categories);
  state.categories = await response.json();
  renderCategories();
}

async function loadPromotions() {
  const response = await fetch(api.promotions);
  state.promotions = await response.json();
  renderPromotions();
}

async function loadProducts() {
  const response = await fetch(api.products);
  state.products = await response.json();
  renderProducts();
}

orderForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!state.cart.length) {
    orderResultEl.textContent = 'Adicione ao menos um item ao carrinho.';
    return;
  }
  const name = document.getElementById('name').value.trim();
  const phone = document.getElementById('phone').value.trim();
  const address = document.getElementById('address').value.trim();
  const paymentMethod = document.getElementById('paymentMethod').value;
  const total = state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const payload = {
    customerName: name,
    phone,
    address,
    paymentMethod,
    total,
    items: state.cart.map(item => ({ productId: item.productId, quantity: item.quantity }))
  };

  const response = await fetch(api.order, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const result = await response.json();
  if (!response.ok) {
    orderResultEl.textContent = result.error || 'Erro ao enviar pedido.';
    return;
  }

  orderResultEl.innerHTML = `
    <p>Pedido enviado com sucesso!</p>
    <p>Código do pedido: <strong>${result.code}</strong></p>
    <p><a href="${result.whatsappLink}" target="_blank">Abrir WhatsApp para confirmar o pedido</a></p>
  `;
  state.cart = [];
  renderCart();
  orderForm.reset();
});

loadCategories();
loadPromotions();
loadProducts();
renderCart();
