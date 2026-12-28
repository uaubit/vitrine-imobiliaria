// Semente inicial: 2 imóveis FICTÍCIOS de exemplo (editáveis/removíveis no /admin).
// Depois da 1ª execução quem manda é data/db.json.
const F = (nome) => `assets/${nome}.jpg`; // fotos próprias do portal (sem hotlink externo)
const IMOVEIS = [
  {
    id: "GR-EXEMPLO-1", titulo: "Casa 4 quartos com quintal — imóvel de exemplo",
    finalidade: "venda", tipo: "casa", preco: 890000, cidade: "Belo Horizonte", bairro: "Buritis",
    endereco: "Endereço completo liberado após cadastro gratuito",
    quartos: 4, banheiros: 3, vagas: 2, area: 280,
    fotos: [F("hero-casa"), F("demo-casa-sala"), F("demo-casa-cozinha"), F("demo-casa-piscina"), F("demo-casa-banheiro")],
    videoYoutube: "https://www.youtube.com/watch?v=RbfpaoJhLBo",
    descricao: "Imóvel de exemplo para demonstração do portal. Casa de dois pavimentos em rua tranquila, sala ampla, cozinha planejada, suíte master e quintal gramado. Cadastre-se gratuitamente para ver todas as fotos, características, endereço e o vídeo do imóvel. Substitua este anúncio por um imóvel real no painel administrativo.",
    destaque: true, exemplo: true, paredeCadastro: true, fotosLivres: 2, status: "ativo",
  },
  {
    id: "GR-EXEMPLO-2", titulo: "Apartamento 3 quartos — imóvel de exemplo",
    finalidade: "aluguel", tipo: "apartamento", preco: 3200, cidade: "Belo Horizonte", bairro: "Savassi",
    endereco: "Endereço completo liberado após cadastro gratuito",
    quartos: 3, banheiros: 2, vagas: 1, area: 98,
    fotos: [F("demo-apto-fachada"), F("interior"), F("demo-apto-varanda"), F("belo-horizonte"), F("demo-apto-quarto")],
    videoYoutube: "https://www.youtube.com/watch?v=RbfpaoJhLBo",
    descricao: "Imóvel de exemplo para demonstração do portal. Apartamento reformado, sala para dois ambientes, varanda e portaria 24h. Sem fiador; garantia definida em contrato. Cadastre-se gratuitamente para ver todas as fotos, características, endereço e o vídeo. Substitua este anúncio por um imóvel real no painel administrativo.",
    destaque: true, exemplo: true, paredeCadastro: true, fotosLivres: 2, status: "ativo",
  },
];
const EMPRESA = {
  nome: "Grupo Reis Imobiliário", whatsapp: "558005900466", whatsappExibicao: "0800 590 0466",
  email: "atendimento@gruporeisimobiliario.com.br", site: "gruporeisimobiliario.com.br",
  cidade: "Belo Horizonte – MG e região metropolitana",
};
