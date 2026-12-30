# Portal Grupo Reis Imobiliário

Portal imobiliário do **Grupo Reis Imobiliário** (Belo Horizonte e região metropolitana):
site público + painel administrativo, em Node.js **sem dependências externas**
(não precisa de `npm install`). Requer Node.js 18+.

## O que tem

**Site público**
- **Carrossel animado no cabeçalho** (slides, ordem, visibilidade e velocidade
  administráveis no painel), com setas, pontos, pausar/continuar e deslizar no celular
- **Busca simples**: cidade/bairro/palavra-chave, tipo e comprar/alugar, com ordenação
- Vitrine e detalhe do imóvel com galeria de fotos e **vídeo do YouTube**; o imóvel
  abre como **página normal, sempre pelo topo**, com botão "Voltar aos imóveis"
  retornando à vitrine na posição anterior
- **Visita virtual** na página do imóvel (abas Detalhes/Visita virtual): vídeo
  longo/profissional, campo próprio no painel e no anúncio público, separado do
  vídeo curto, **liberado só após cadastro gratuito** — sem cadastro aparece o
  cadeado e o link nem sai do servidor; o cadastro volta direto para a visita
- **Parede de cadastro** (aplicada no servidor): visitante vê 2 fotos e o início da
  descrição; após cadastro gratuito, vê todas as fotos, descrição completa,
  características, endereço e vídeo. Configurável por imóvel (liga/desliga, fotos livres)
- 2 **imóveis fictícios de exemplo** (selo "Imóvel de exemplo"), editáveis/removíveis no painel
- **Anuncie seu imóvel**: corretores e imobiliárias se cadastram (CRECI/empresa +
  CPF/CNPJ) e publicam por **R$ 9,90 por anúncio via Pix** — o anúncio fica
  "aguardando pagamento", depois da confirmação vai para **moderação** e só então
  para a vitrine. **Cobrança automática via Asaas preparada** (QR + copia e cola,
  webhook confirma sozinho, expiração e reemissão; `npm test` roda com Asaas
  simulado): liga só com `ASAAS_API_KEY`/`ASAAS_WEBHOOK_TOKEN` no `.env` do
  servidor — passo a passo em `deploy/ATIVACAO-ASAAS.md`. Sem chave, modo seguro:
  Pix manual do painel ou direto para a moderação, sem cobrar
- Cadastro/login de clientes, corretores e imobiliárias, com **"Esqueci minha
  senha"** (link de uso único por e-mail, válido por 1 hora, resposta neutra
  que não revela se o e-mail tem cadastro; token guardado só como hash)
- **Página de favoritos** (`#/favoritos`, no menu com contador): imóveis do
  coração listados com remover e estado vazio; salvos no navegador
- **Compartilhamento bonito**: link limpo `/imovel/<código>` com
  `og:title`/`og:description`/`og:image` do imóvel (foto principal; sem foto
  ou foto atrás da parede de cadastro usa a imagem padrão) e botão
  "Compartilhar no WhatsApp" + copiar link na página do imóvel
- **Envio real de e-mails pronto p/ ligar**: fila/outbox envia pelo Resend
  assim que `RESEND_API_KEY` existir no `.env` do servidor (sem chave, fica
  na fila do painel; token de recuperação nunca aparece no painel)
- Serviços (administração de aluguéis sem fiador, com as condições de garantia
  apresentadas no atendimento e definidas em contrato; venda, aluguel, portal
  para anunciantes, gestão para imobiliárias)
- **Projeto Casa Própria somente no rodapé**: página com texto e vídeo editáveis no
  painel, formulário que vira lead e botão de WhatsApp — sem prometer entrada nem data;
  inclui a seção **Visita virtual da casa modelo em 3D** (estrutura/interior, link e
  texto editáveis no painel, aviso sem promessa de entrada/contemplação/prazo e
  estado "em preparação" + WhatsApp enquanto o vídeo 3D não é cadastrado)
- Formulário de contato/lead, botão flutuante de WhatsApp (0800 590 0466),
  aviso de cookies e página de privacidade (LGPD), `robots.txt` e `sitemap.xml`

**Painel administrativo — oculto do público**
- Sem botão/link no cabeçalho, menu mobile ou rodapé. Acesso só por **5 toques
  na logo**, pelo endereço com **`#painel-gri`** ou direto em **`/admin`** —
  a senha continua exigida em todos os caminhos
- Resumo (imóveis, pagamentos, moderação, receita, usuários, leads, fila de e-mails)
- Imóveis: CRUD completo, galeria (URLs ou upload), vídeo, parede de cadastro,
  fotos livres, selo de exemplo, destaque e status
- **Pagamentos**: confirmar Pix / isentar / recusar (libera para moderação)
- **Moderação**: aprovar/rejeitar anúncios de corretores e imobiliárias
- **Usuários**: ativar/bloquear, isentar da taxa de publicação
- **Administradores** (só nível geral): criar outras pessoas administradoras
  (nome, e-mail/login, senha inicial, nível), listar, mudar nível,
  ativar/desativar e remover. Níveis conferidos **no servidor**:
  **geral** = tudo; **editor** = imóveis, carrossel, e-mails e leads;
  **moderador** = moderação e leads (excluir lead é só do geral).
  Mudar nível, desativar, remover ou redefinir senha encerra as sessões da pessoa
- **Carrossel**: CRUD dos slides do cabeçalho
- **E-mails**: 6 templates editáveis (cadastro, senha alterada, novo imóvel, novo
  aluguel, imóvel à venda, novo destaque) com variáveis `{{nome}}`, `{{imovel_titulo}}`
  etc., e **fila de envio (outbox)** — cada evento gera o e-mail preenchido na fila;
  o envio real usa a plataforma configurada (Resend/Zoho/SMTP) quando publicado
- Leads com status (novo → fechado/perdido) e botão de WhatsApp
- Configurações: contatos, taxa de publicação, **chave Pix**, instruções de pagamento,
  carrossel (liga/desliga e velocidade), Projeto Casa Própria (título/texto/vídeo),
  plataforma/remetente de e-mail; troca de senha do admin (revoga as sessões)

**Segurança**
- Lista branca de arquivos públicos (`.env`, `.git`, `data/`, código e README nunca são servidos)
- Cookie de sessão `HttpOnly; SameSite=Lax` e `Secure` em produção/HTTPS
- Rate limit em login, cadastro, leads, anúncios e uploads
- Primeiro acesso do admin exige `INSTALL_TOKEN` do servidor (ou `ADMIN_USER`/`ADMIN_PASSWORD`);
  **senha esquecida**: "Esqueci minha senha" na tela do painel redefine o acesso do
  administrador principal com o mesmo `INSTALL_TOKEN`, encerrando as sessões antigas
- Senha do admin forte (12+ caracteres, letras e números), hash scrypt; troca revoga sessões
- Upload validado pelos bytes reais da imagem (JPG/PNG/WebP, sem SVG), até 5 MB, nome aleatório
- Cabeçalhos de segurança (CSP, `nosniff`, `Referrer-Policy`, HSTS em produção) e erro genérico ao cliente

**Persistência**
- Banco JSON em `data/db.json` (criado na 1ª execução, semeado com os 2 exemplos de `js/data.js`)
- Fotos enviadas em `uploads/` (ou `UPLOADS_DIR`, se definido no `.env`)
- `data/`, `uploads/*` (exceto `.gitkeep`) e `.env` estão no `.gitignore`: **não vão
  para o GitHub** — backup dessas pastas no servidor é obrigatório.

## Rodar localmente

```bash
cd portal-grupo-reis
INSTALL_TOKEN=um-token-forte PORT=8080 node server.js
# Site:  http://localhost:8080
# Admin: http://localhost:8080/admin  (1º acesso pede o INSTALL_TOKEN)
```

## GitHub — fluxo de atualização

Repositório: `uaubit/vitrine-imobiliaria` (remote `origin` já configurado).

**Primeiro envio** (precisa da autenticação do Eudes na conta GitHub `uaubit`):

```bash
git push -u origin main
```

**Toda atualização futura do portal:**

```bash
git status
git add .
git commit -m "descreva a mudança"
git push origin main
```

Regras: nunca commitar `.env`, `data/` ou `uploads/` (já estão no `.gitignore`);
segredos (token de instalação, chaves de e-mail) vivem só no servidor.

## Publicar no KVM (Hostinger) — semana da publicação

Pré-requisitos: código no GitHub, KVM contratado (recomendado KVM 2) e domínio
`gruporeisimobiliario.com.br` na Hostinger.

```bash
# 1) Node.js 20 + git (Ubuntu/Debian)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs git

# 2) Código e ambiente
git clone https://github.com/uaubit/vitrine-imobiliaria.git /var/www/portal-grupo-reis
cd /var/www/portal-grupo-reis
cp .env.example .env   # ajuste PORT, NODE_ENV=production, SITE_URL e INSTALL_TOKEN forte
# Com Caddy/Nginx na frente (passo 5), inclua também TRUST_PROXY=1 no .env

# 3) Manter no ar com PM2
sudo npm install -g pm2
pm2 start server.js --name portal-grupo-reis
pm2 save && pm2 startup
```

4. **DNS** (painel Hostinger): registros `A` de `@` e `www` apontando para o IP do KVM.
5. **HTTPS** com Caddy (Let's Encrypt automático): `sudo apt install -y caddy` e
   `/etc/caddy/Caddyfile` com `gruporeisimobiliario.com.br, www.gruporeisimobiliario.com.br { reverse_proxy localhost:8080 }`,
   depois `sudo systemctl reload caddy`. (Alternativa: Nginx + Certbot.)
6. **Primeiro acesso**: abrir `https://gruporeisimobiliario.com.br/admin`, criar o admin
   com o `INSTALL_TOKEN`, remover o token do `.env`, preencher a **chave Pix** e o
   **vídeo do Projeto Casa Própria** em Configurações, e trocar os imóveis de exemplo
   pelos reais.

**Atualizar o portal publicado** (depois de cada `git push`):

```bash
cd /var/www/portal-grupo-reis
git pull
pm2 restart portal-grupo-reis
```

Os dados (`data/`) e fotos (`uploads/`) não são tocados pelo pull.
Rollback: `git checkout <commit-anterior> && pm2 restart portal-grupo-reis`
(depois `git checkout main` para voltar).

## Operação (roteiro P1)

- **Backup automático**: agendar cópia diária de `data/db.json` + `uploads/` para fora
  do KVM (ex.: `rsync`/`scp` ou snapshot Hostinger) e testar a restauração.
- **SEO** (30/12/2026): canonical sem www (www→301), `robots.txt`/`sitemap.xml`
  absolutos, páginas limpas (`/imoveis`, `/servicos`, `/anuncie`, `/contato`,
  `/projeto-casa-propria`, `/privacidade`), páginas por cidade/bairro só com imóvel
  ativo no local, schema.org (WebSite/RealEstateAgent/RealEstateListing/BreadcrumbList),
  gzip e cache. Passo do Search Console: ver `deploy/SEO-GOOGLE.md`.
- **LGPD**: página de privacidade e aviso de cookies já existem; manter canal de
  direitos do titular (e-mail/WhatsApp) e rotina de exclusão de leads a pedido.
- **Performance**: fotos otimizadas/WebP; proxy (Caddy/Nginx) com compressão e cache;
  quando houver muitos anunciantes/pagamentos, migrar o JSON para SQLite/PostgreSQL.
- **Monitoramento**: `GET /api/health` para checagem de queda; logs do PM2 com rotação
  (`pm2 install pm2-logrotate`).
- **E-mails**: definir `RESEND_API_KEY` só no `.env` do servidor (domínio
  remetente autenticado no Resend) para a fila enviar sozinha, incluindo o
  link de recuperação de senha.

## Estrutura

```
portal-grupo-reis/
├── server.js          # servidor Node (site + API + admin), sem dependências
├── index.html         # site público
├── admin.html         # painel administrativo
├── css/styles.css     # visual preto/dourado + carrossel
├── css/admin.css      # visual do painel
├── js/app.js          # site público
├── js/admin.js        # painel
├── js/data.js         # 2 imóveis de exemplo (semente) + dados da empresa
├── assets/logo-gri.jpg
├── data/db.json       # banco (gerado em execução; fora do Git)
├── uploads/           # fotos enviadas (fora do Git)
├── .env.example       # modelo de variáveis de ambiente
└── package.json
```

Contato exibido: WhatsApp 0800 590 0466 · atendimento@gruporeisimobiliario.com.br ·
gruporeisimobiliario.com.br — editável em `/admin` → Configurações.
