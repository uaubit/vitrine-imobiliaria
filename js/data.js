// Semente inicial: 2 imóveis FICTÍCIOS de exemplo (editáveis/removíveis no /admin).
// Depois da 1ª execução quem manda é data/db.json.
const F = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=80`;
const IMOVEIS = [
  {
    id: "GR-EXEMPLO-1", titulo: "Casa 4 quartos com quintal — imóvel de exemplo",
    finalidade: "venda", tipo: "casa", preco: 890000, cidade: "Belo Horizonte", bairro: "Buritis",
    endereco: "Endereço completo liberado após cadastro gratuito",
    quartos: 4, banheiros: 3, vagas: 2, area: 280,
    fotos: [F("photo-1568605114967-8130f3a36994"), F("photo-1600585154340-be6161a56a0c"), F("photo-1600607687939-ce8a6c25118c"), F("photo-1600566753086-00f18fb6b3ea"), F("photo-1600210492486-724fe5c67fb0")],
    videoYoutube: "https://www.youtube.com/watch?v=RbfpaoJhLBo",
    descricao: "Imóvel de exemplo para demonstração do portal. Casa de dois pavimentos em rua tranquila, sala ampla, cozinha planejada, suíte master e quintal gramado. Cadastre-se gratuitamente para ver todas as fotos, características, endereço e o vídeo do imóvel. Substitua este anúncio por um imóvel real no painel administrativo.",
    destaque: true, exemplo: true, paredeCadastro: true, fotosLivres: 2, status: "ativo",
  },
  {
    id: "GR-EXEMPLO-2", titulo: "Apartamento 3 quartos — imóvel de exemplo",
    finalidade: "aluguel", tipo: "apartamento", preco: 3200, cidade: "Belo Horizonte", bairro: "Savassi",
    endereco: "Endereço completo liberado após cadastro gratuito",
    quartos: 3, banheiros: 2, vagas: 1, area: 98,
    fotos: [F("photo-1502672260266-1c1ef2d93688"), F("photo-1522708323590-d24dbb6b0267"), F("photo-1560448204-e02f11c3d0e2"), F("photo-1484154218962-a197022b5858"), F("photo-1493809842364-78817add7ffb")],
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
