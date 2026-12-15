// ============================================================
// IMÓVEIS DO PORTAL — edite esta lista para trocar os anúncios.
// Cada imóvel é um objeto. Copie um bloco, cole abaixo e altere
// os campos. Campos:
//   id          código único (ex.: "GR-001")
//   titulo      título do anúncio
//   finalidade  "venda" ou "aluguel"
//   tipo        "casa" | "apartamento" | "lote" | "loja" | "cobertura"
//   preco       valor em reais (número, sem pontos: 450000)
//   cidade, bairro
//   quartos, banheiros, vagas, area (m²)
//   foto        URL da foto (ou caminho local em assets/)
//   descricao   texto do anúncio
//   destaque    true para aparecer em "Destaques" na home
// ============================================================

const IMOVEIS = [
  {
    id: "GR-001",
    titulo: "Casa ampla com quintal no Buritis",
    finalidade: "venda",
    tipo: "casa",
    preco: 890000,
    cidade: "Belo Horizonte",
    bairro: "Buritis",
    quartos: 4, banheiros: 3, vagas: 2, area: 280,
    foto: "https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1200&q=80",
    descricao: "Casa de dois pavimentos em rua tranquila do Buritis, com sala ampla, cozinha planejada, suíte master e quintal gramado. Perto de escolas, supermercados e do Parque Aggeo Pio Sobrinho.",
    destaque: true,
  },
  {
    id: "GR-002",
    titulo: "Apartamento 3 quartos na Savassi",
    finalidade: "aluguel",
    tipo: "apartamento",
    preco: 3200,
    cidade: "Belo Horizonte",
    bairro: "Savassi",
    quartos: 3, banheiros: 2, vagas: 1, area: 98,
    foto: "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80",
    descricao: "Apartamento reformado no coração da Savassi, sala para dois ambientes, varanda, armários nos quartos e portaria 24h. Garantia por caução ou seguro-fiança.",
    destaque: true,
  },
  {
    id: "GR-003",
    titulo: "Lote plano em condomínio fechado",
    finalidade: "venda",
    tipo: "lote",
    preco: 340000,
    cidade: "Nova Lima",
    bairro: "Vale do Sereno",
    quartos: 0, banheiros: 0, vagas: 0, area: 450,
    foto: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80",
    descricao: "Lote de 450 m², topografia plana, em condomínio com portaria, clube e área verde. Ideal para construir sua casa IPS, modelo inovado, com o Grupo Reis.",
    destaque: true,
  },
  {
    id: "GR-004",
    titulo: "Casa 3 quartos com área gourmet",
    finalidade: "venda",
    tipo: "casa",
    preco: 620000,
    cidade: "Contagem",
    bairro: "Cabral",
    quartos: 3, banheiros: 2, vagas: 2, area: 190,
    foto: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
    descricao: "Casa térrea com área gourmet, churrasqueira e garagem para dois carros. Bairro residencial valorizado, próximo a comércios e escolas.",
    destaque: false,
  },
  {
    id: "GR-005",
    titulo: "Apartamento 2 quartos próximo ao metrô",
    finalidade: "aluguel",
    tipo: "apartamento",
    preco: 1650,
    cidade: "Belo Horizonte",
    bairro: "Santa Efigênia",
    quartos: 2, banheiros: 1, vagas: 1, area: 62,
    foto: "https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=1200&q=80",
    descricao: "Apartamento aconchegante perto de hospitais e da estação de metrô. Sala com varanda, cozinha com armários e vaga coberta. Garantia por caução ou seguro-fiança.",
    destaque: false,
  },
  {
    id: "GR-006",
    titulo: "Loja comercial em avenida movimentada",
    finalidade: "aluguel",
    tipo: "loja",
    preco: 4500,
    cidade: "Betim",
    bairro: "Centro",
    quartos: 0, banheiros: 2, vagas: 0, area: 120,
    foto: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80",
    descricao: "Loja de 120 m² com vitrine ampla em avenida de grande fluxo, pé-direito alto e dois banheiros. Ideal para varejo, clínica ou escritório.",
    destaque: false,
  },
  {
    id: "GR-007",
    titulo: "Cobertura com terraço e vista para a Serra",
    finalidade: "venda",
    tipo: "cobertura",
    preco: 1450000,
    cidade: "Belo Horizonte",
    bairro: "Sion",
    quartos: 4, banheiros: 4, vagas: 3, area: 310,
    foto: "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80",
    descricao: "Cobertura duplex com terraço, piscina privativa e vista definitiva para a Serra do Curral. Acabamentos de alto padrão e três vagas livres.",
    destaque: true,
  },
  {
    id: "GR-008",
    titulo: "Casa 2 quartos em bairro tranquilo",
    finalidade: "aluguel",
    tipo: "casa",
    preco: 1400,
    cidade: "Ribeirão das Neves",
    bairro: "Sevilha",
    quartos: 2, banheiros: 1, vagas: 1, area: 85,
    foto: "https://images.unsplash.com/photo-1449844908441-8829872d2607?auto=format&fit=crop&w=1200&q=80",
    descricao: "Casa com quintal, sala ampla e garagem coberta, em rua residencial tranquila. Garantia por caução ou seguro-fiança.",
    destaque: false,
  },
  {
    id: "GR-009",
    titulo: "Lote em loteamento com infraestrutura completa",
    finalidade: "venda",
    tipo: "lote",
    preco: 165000,
    cidade: "Santa Luzia",
    bairro: "São Benedito",
    quartos: 0, banheiros: 0, vagas: 0, area: 360,
    foto: "https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=1200&q=80",
    descricao: "Lote de 360 m² com água, luz, esgoto e asfalto na porta. Documentação regularizada e condições facilitadas de pagamento.",
    destaque: false,
  },
];

// Dados de contato da empresa (edite se mudar)
const EMPRESA = {
  nome: "Grupo Reis Imobiliário",
  whatsapp: "558005900466",
  whatsappExibicao: "0800 590 0466",
  email: "atendimento@gruporeisimobiliario.com.br",
  site: "gruporeisimobiliario.com.br",
  cidade: "Belo Horizonte – MG e região metropolitana",
};
