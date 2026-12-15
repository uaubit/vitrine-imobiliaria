# Portal Grupo Reis Imobiliário

Portal imobiliário completo do **Grupo Reis Imobiliário** (Belo Horizonte e região metropolitana):
site público + painel administrativo, em Node.js **sem nenhuma dependência externa**
(não precisa de `npm install`).

## O que tem

**Site público**
- Home com busca (comprar/alugar, palavra-chave/bairro, tipo, cidade, preço máximo)
- Listagem de imóveis com filtros (finalidade, tipo, cidade, preço, quartos) e ordenação
- Página de detalhe de cada imóvel, com botão de interesse no WhatsApp
- Páginas de serviços: administração de aluguéis, venda, aluguel, **casa IPS — modelo inovado** e **Grupo da Casa Própria** (parcelas a partir de R$ 300/mês, condições confirmadas por escrito)
- Formulário de contato/lead (salva no painel administrativo)
- Botão flutuante de WhatsApp (0800 590 0466), favoritos, design preto/dourado responsivo

**Painel administrativo — `/admin`**
- Login de administrador (senha com hash scrypt, sessão por cookie HttpOnly)
- Resumo: imóveis cadastrados, anúncios ativos, leads recebidos/novos
- **CRUD de imóveis**: criar, editar, excluir; foto por URL ou upload de arquivo;
  preço, finalidade, tipo, cidade/bairro, quartos/banheiros/vagas/área,
  destaque na home e status (ativo, vendido, alugado, inativo)
- **Leads**: lista dos contatos do formulário, botão direto para o WhatsApp do lead,
  status (novo, contatado, fechado) e exclusão
- **Configurações**: nome, WhatsApp, e-mail, cidade/área, título e subtítulo da home
- Troca de senha do admin

**Persistência**
- Banco em arquivo JSON: `data/db.json` (criado automaticamente na primeira execução,
  semeado com os imóveis de exemplo de `js/data.js`)
- Fotos enviadas pelo painel ficam em `uploads/`
- `data/`, `uploads/` (exceto `.gitkeep`) e `.env` estão no `.gitignore`:
  **não vão para o GitHub** — faça backup dessas pastas no servidor.

## Como rodar localmente

Requer Node.js 18 ou superior.

```bash
cd portal-grupo-reis
node server.js
# Site:  http://localhost:8080
# Admin: http://localhost:8080/admin
```

Na primeira abertura do `/admin`, a tela de **primeiro acesso** pede para criar
usuário e senha do administrador. Alternativa: definir as variáveis de ambiente
`ADMIN_USER` e `ADMIN_PASSWORD` antes de subir o servidor (veja `.env.example`) —
nesse caso o admin é criado a partir delas. **Nenhuma credencial fica no código.**

Porta diferente: `PORT=3000 node server.js`.

## Como trocar os imóveis

Pelo painel `/admin` → Imóveis → Novo imóvel / Editar (recomendado).
Os imóveis de exemplo iniciais ficam em `js/data.js` e só servem para semear
o banco na primeira execução; depois disso, quem manda é o `data/db.json`.
Para recomeçar do zero, apague `data/db.json` e reinicie o servidor.

## Hospedagem: GitHub → servidor KVM Hostinger → domínio + HTTPS

Arquitetura prevista:

```
GitHub (uaubit/vitrine-imobiliaria)  →  Servidor KVM Hostinger (Node.js)
                                              ↑
                              Domínio gruporeisimobiliario.com.br (DNS)
                                              ↑
                                   HTTPS (Caddy ou Nginx + Let's Encrypt)
```

### 1. Código no GitHub

```bash
git remote add origin https://github.com/uaubit/vitrine-imobiliaria.git
git push -u origin main
```

### 2. Servidor KVM (Hostinger)

Com o KVM contratado (recomendado: KVM 2 — 2 vCPU, 8 GB RAM), via SSH:

```bash
# Node.js 20 (Ubuntu/Debian)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs git

# Código
git clone https://github.com/uaubit/vitrine-imobiliaria.git /var/www/portal-grupo-reis
cd /var/www/portal-grupo-reis
cp .env.example .env   # ajuste PORT e, se quiser, ADMIN_USER/ADMIN_PASSWORD
```

Manter o site no ar (reinicia sozinho e sobe com o servidor) — opção simples com PM2:

```bash
sudo npm install -g pm2
pm2 start server.js --name portal-grupo-reis
pm2 save && pm2 startup
```

Atualizações futuras: `git pull && pm2 restart portal-grupo-reis`
(os dados em `data/` e as fotos em `uploads/` não são tocados pelo pull).

### 3. Domínio

No painel DNS do domínio (Hostinger), apontar para o IP do KVM:

| Tipo | Nome | Valor |
|------|------|-------|
| A | @ | IP do servidor KVM |
| A | www | IP do servidor KVM |

### 4. HTTPS

Opção mais simples — **Caddy** (certificado Let's Encrypt automático):

```bash
sudo apt install -y caddy
```

`/etc/caddy/Caddyfile`:

```
gruporeisimobiliario.com.br, www.gruporeisimobiliario.com.br {
    reverse_proxy localhost:8080
}
```

```bash
sudo systemctl reload caddy
```

Alternativa: Nginx como proxy reverso para `localhost:8080` + Certbot
(`sudo certbot --nginx -d gruporeisimobiliario.com.br -d www.gruporeisimobiliario.com.br`).

Com o HTTPS ativo, o painel fica em `https://gruporeisimobiliario.com.br/admin`.

### Backup

Copiar periodicamente `data/db.json` e a pasta `uploads/` do servidor
(ex.: `rsync`/`scp` ou snapshot do KVM na Hostinger). É onde vivem os
imóveis cadastrados, os leads e as fotos enviadas.

## Estrutura

```
portal-grupo-reis/
├── server.js          # servidor Node (site + API + admin), sem dependências
├── index.html         # site público
├── admin.html         # painel administrativo
├── css/styles.css     # visual preto/dourado do site
├── css/admin.css      # visual do painel
├── js/app.js          # site público (busca, listagem, detalhe, páginas, lead)
├── js/admin.js        # painel (login, CRUD, leads, configurações)
├── js/data.js         # imóveis de exemplo (semente inicial) + dados da empresa
├── assets/logo-gri.jpg
├── data/db.json       # banco (gerado em execução; fora do Git)
├── uploads/           # fotos enviadas pelo painel (fora do Git)
├── .env.example       # modelo de variáveis de ambiente
└── package.json
```

## Contato exibido no site

WhatsApp 0800 590 0466 · atendimento@gruporeisimobiliario.com.br ·
gruporeisimobiliario.com.br — editável em `/admin` → Configurações.
