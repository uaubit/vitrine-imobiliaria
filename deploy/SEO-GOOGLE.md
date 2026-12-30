# SEO Google — Portal Rei do Imóvel (configurado em 30/12/2026)

Canonical oficial: **https://portalreidoimovel.com.br** (sem www; www redireciona 301).
- Robots: https://portalreidoimovel.com.br/robots.txt
- Sitemap: https://portalreidoimovel.com.br/sitemap.xml (páginas limpas + imóveis ativos +
  páginas por cidade/bairro geradas só quando há imóvel ativo no local)
- Schema.org: WebSite + RealEstateAgent (home), WebPage/BreadcrumbList (páginas),
  RealEstateListing + Residence/House/Apartment + Offer (imóvel).

## Passo que falta: Google Search Console (conta Google do Eudes)
1. Acessar https://search.google.com/search-console logado com a conta Google do Eudes.
2. "Adicionar propriedade" → tipo **Domínio** → `portalreidoimovel.com.br`.
3. O Google mostra um registro TXT de verificação (`google-site-verification=...`).
   Adicionar esse TXT na zona DNS do domínio na Hostinger (nome `@`/raiz), sem apagar
   os registros do Resend (`resend._domainkey`, `rsend`, `send`) nem os A `@`/`www`.
   O valor do TXT não vai em chat/arquivo comum — cola direto do Search Console p/ Hostinger.
4. Aguardar propagação (minutos a algumas horas) e clicar **Verificar**.
5. Em **Sitemaps**, enviar: `sitemap.xml`.
6. Em **Inspeção de URL**, testar a home e pedir indexação da página inicial.
7. Acompanhar em **Páginas** (indexadas/excluídas) e **Desempenho** semanalmente.

Expectativa honesta: indexação leva dias a semanas; posição depende de imóveis reais,
conteúdo útil, links de outros sites/perfis e buscas pela marca. Ninguém garante 1ª página.
