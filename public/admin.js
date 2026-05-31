const loginForm = document.getElementById('loginForm');
const adminUserInput = document.getElementById('adminUser');
const adminPasswordInput = document.getElementById('adminPassword');
const loginError = document.getElementById('loginError');
const dashboard = document.getElementById('dashboard');
const loginSection = document.getElementById('loginSection');
const ordersEl = document.getElementById('orders');
const customersEl = document.getElementById('customers');

const state = {
  token: null
};

function getHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${state.token}`
  };
}

function statusClass(status) {
  if (status === 'entregue') return 'status-entregue';
  if (status === 'em rota') return 'status-em-rota';
  if (status === 'não entregue') return 'status-nao-entregue';
  return '';
}

function renderOrders(orders) {
  ordersEl.innerHTML = '';
  if (!orders.length) {
    ordersEl.innerHTML = '<p>Não há pedidos no momento.</p>';
    return;
  }
  orders.forEach(order => {
    const card = document.createElement('article');
    card.className = 'order-card';
    card.innerHTML = `
      <div class="card">
        <strong>Pedido #${order.id}</strong>
        <div>Cliente: ${order.customerName}</div>
        <div>Telefone: ${order.phone}</div>
        <div>Pagamento: ${order.paymentMethod}</div>
        <div>Total: R$ ${order.total.toFixed(2).replace('.', ',')}</div>
        <div>Código: ${order.code}</div>
        <div class="status-chip ${statusClass(order.status)}">${order.status}</div>
        <div style="margin-top:1rem;">${order.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}</div>
        <div style="margin-top:1rem; display:flex; gap:0.5rem; flex-wrap:wrap;">
          <button class="btn btn-secondary btn-status" data-status="em rota">Em rota</button>
          <button class="btn btn-secondary btn-status" data-status="entregue">Entregue</button>
          <button class="btn btn-secondary btn-status" data-status="não entregue">Não entregue</button>
        </div>
      </div>
    `;
    card.querySelectorAll('button[data-status]').forEach(button => {
      button.addEventListener('click', async () => {
        await updateStatus(order.id, button.dataset.status);
      });
    });
    ordersEl.appendChild(card);
  });
}

function renderCustomers(customers) {
  customersEl.innerHTML = '';
  if (!customers.length) {
    customersEl.innerHTML = '<p>Nenhum cliente registrado.</p>';
    return;
  }
  customers.forEach(customer => {
    const card = document.createElement('article');
    card.className = 'card customer-card--admin';
    card.innerHTML = `
      <strong>${customer.name}</strong>
      <div>Telefone: ${customer.phone}</div>
      <div>Endereço: ${customer.address}</div>
      <div>Pagamento: ${customer.paymentMethod}</div>
      <div>Código do cliente: ${customer.code}</div>
      <div>Item mais frequente: ${customer.mostFrequentItem || 'Nenhum ainda'}</div>
    `;
    customersEl.appendChild(card);
  });
}

async function fetchOrders() {
  const response = await fetch('/api/admin/orders', {
    headers: getHeaders()
  });
  if (!response.ok) {
    handleUnauthorized();
    return;
  }
  const orders = await response.json();
  renderOrders(orders);
}

async function fetchCustomers() {
  const response = await fetch('/api/admin/customers', {
    headers: getHeaders()
  });
  if (!response.ok) {
    handleUnauthorized();
    return;
  }
  const customers = await response.json();
  renderCustomers(customers);
}

async function updateStatus(orderId, status) {
  await fetch(`/api/admin/order/${orderId}/status`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ status })
  });
  await fetchOrders();
}

function handleUnauthorized() {
  state.token = null;
  dashboard.classList.add('hidden');
  loginSection.classList.remove('hidden');
  loginError.textContent = 'Sessão expirada ou não autorizada. Faça login novamente.';
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  loginError.textContent = '';
  const username = adminUserInput.value.trim();
  const password = adminPasswordInput.value.trim();
  const response = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const result = await response.json();
  if (!response.ok) {
    loginError.textContent = result.error || 'Erro no login';
    return;
  }
  state.token = result.token;
  loginSection.classList.add('hidden');
  dashboard.classList.remove('hidden');
  await fetchOrders();
  await fetchCustomers();
});
