# Sistema de Lanchonete

Sistema básico de lanchonete com:
- promoções do dia
- categorias de produtos
- cadastro de cliente com telefone, endereço e forma de pagamento
- finalização de pedido com link para WhatsApp
- painel administrativo protegido por login
- gerenciamento de pedidos com status colorido

## Como usar

1. Abra um terminal em `c:\Users\hiago\Desktop\lanchonete`
2. Execute:

```bash
npm install
npm start
```

3. Acesse:
- Cliente: `http://localhost:3000`
- Admin: `http://localhost:3000/admin.html`

## Login do admin padrão

- usuário: `admin`
- senha: `senha123`

## Observações

- O pedido gera um link para o WhatsApp utilizando o número configurado em `server.js`.
- O banco de dados local é criado em `database.db`.
