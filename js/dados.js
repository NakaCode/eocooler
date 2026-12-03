/*
  CONTEÚDO DO SITE — edite só este arquivo para atualizar agenda, galeria e contato.

  AGENDA: basta adicionar um item novo. O site separa sozinho o que ainda vai
  acontecer ("Próximas datas") do que já passou ("Já rolou"), pela data.

  GALERIA: só fotos tiradas nas festas (nada de cartaz de divulgação), um bloco
  por evento. Cada foto fica em assets/galeria/ e, ampliada, leva ao post do
  Instagram indicado em "post". "credito" (do álbum ou de uma foto) aparece na
  legenda; "proporcao" é largura ÷ altura (pode omitir em fotos quadradas).
*/
window.COOLER = {
  contato: {
    whatsapp: "5551996431479",
    telefone: "(51) 99643-1479",
    instagram: "coolermost",
    regiao: "Litoral Norte Gaúcho · RS",
  },

  playlist: "6eoPlkZIhaOFbzOgIOFYBZ",

  agenda: [
    {
      data: "2026-12-19",
      hora: "22:30",
      titulo: "Saideira do Celeiro",
      detalhe: "A última do ano. Pagode dos Reis ao vivo + DJ Larissa do Cooler.",
      local: "Celeiro Casa de Festas e Eventos",
      cidade: "Capivari do Sul",
      acesso: "aberto",
      ingressos: ["Antecipado R$ 25", "Na hora R$ 35"],
      post: "p/Df2rzb3zgSC",
    },
    {
      data: "2026-12-12",
      hora: "22:00",
      titulo: "Colônia de Férias",
      selo: "22ª edição do Cooler",
      detalhe: "Edição temática: use e abuse da criatividade. Copa funcionando no local.",
      local: "Boteco Brahma",
      cidade: "Mostardas",
      acesso: "privado",
      ingressos: ["1º lote R$ 20 (até 10/12)", "2º lote R$ 25"],
      post: "p/DfzjwFhxzQF",
    },
    {
      data: "2026-11-21",
      hora: "23:00",
      titulo: "AfterZinho",
      local: "Associação de Moradores da Vila Norte",
      cidade: "Mostardas",
      acesso: "aberto",
      post: "p/DfFTcAIR1Qu",
    },
    {
      data: "2026-11-07",
      hora: "23:00",
      titulo: "Embarque Imediato",
      local: "Clube Tavarense",
      cidade: "Tavares",
      acesso: "aberto",
      post: "p/DecvdtCxM7Q",
    },
    {
      data: "2026-10-31",
      hora: "23:00",
      titulo: "Pagofunk do Ajax · Halloween",
      detalhe: "Com Grupo Toma Samba.",
      local: "Clube Tavarense",
      cidade: "Tavares",
      acesso: "aberto",
      post: "p/DfBVO8FoAAR",
    },
    {
      data: "2026-09-26",
      hora: "23:00",
      titulo: "Pagofunk",
      detalhe: "Com Pagode na Real.",
      local: "Clube Juventus",
      cidade: "Tavares",
      acesso: "aberto",
      post: "p/Dcd7nE3RCWv",
    },
    {
      data: "2026-08-15",
      hora: "23:00",
      titulo: "Retrozinho · Parte IV",
      detalhe: "Músicas dos anos 2000 a 2026.",
      local: "Clube Tavarense",
      cidade: "Tavares",
      acesso: "aberto",
      post: "p/DbCGEs1RMrS",
    },
    {
      data: "2026-06-27",
      titulo: "Festa Junina do Cooler",
      local: "Clube Tavarense",
      cidade: "Tavares",
      acesso: "privado",
      post: "p/DZWFIYIRs1T",
    },
    {
      data: "2026-05-30",
      hora: "23:00",
      titulo: "AfterZinho Pós Ginásio",
      local: "Associação da Vila Norte",
      cidade: "Mostardas",
      acesso: "aberto",
      post: "p/DYzfyUcx11j",
    },
    {
      data: "2026-03-06",
      hora: "23:00",
      titulo: "AfterZinho · Parte 4",
      local: "Associação de Moradores da Vila Norte",
      cidade: "Mostardas",
      acesso: "aberto",
      post: "p/DU9AeDCEbkx",
    },
    {
      data: "2026-02-06",
      titulo: "AfterZinho Summer Vibes",
      local: "Clube SABM",
      acesso: "aberto",
      post: "p/DTyxtXIkZfj",
    },
    {
      data: "2026-01-16",
      hora: "23:30",
      titulo: "Retrozinho · Parte III",
      local: "Clube SABM",
      acesso: "aberto",
      post: "reel/DRUjzqjER0A",
    },
  ],

  // "tema" escolhe a cor, o ícone e o efeito do palco: casamento, quinze, infantil, after, show ou niver
  tipos: [
    {
      titulo: "Casamentos",
      tema: "casamento",
      texto: "Da entrada dos noivos à última música: trilha pensada com o casal e pista cheia até o fim.",
    },
    {
      titulo: "15 anos",
      tema: "quinze",
      texto: "Valsa, entrada, surpresas e a festa que a debutante imaginou, com o som no ponto.",
    },
    {
      titulo: "Infantil",
      tema: "infantil",
      texto: "Som e animação na medida para a criançada aproveitar (e os pais também).",
    },
    {
      titulo: "Festas & afters",
      tema: "after",
      texto: "AfterZinho, Retrozinho e as edições temáticas do Cooler: as festas da casa.",
    },
    {
      titulo: "Clubes & shows",
      tema: "show",
      texto: "Pagofunk com banda ao vivo, bailes e noites em clubes e casas de festa da região.",
    },
    {
      titulo: "Aniversários & confraternizações",
      tema: "niver",
      texto: "Aniversário, formatura, final de campeonato, festa da firma: se tem gente, tem pista.",
    },
  ],

  galeria: [
    {
      titulo: "Estou no Lugar Errado",
      quando: "21ª edição · Jul 2025",
      onde: "Arena AB, Mostardas",
      fotos: [
        { foto: "assets/galeria/lugar-errado-1.jpg", post: "p/DMDp3l7JX_C" },
        { foto: "assets/galeria/lugar-errado-2.jpg", post: "p/DMDp3l7JX_C" },
        { foto: "assets/galeria/lugar-errado-3.jpg", post: "p/DMDp3l7JX_C" },
        { foto: "assets/galeria/lugar-errado-4.jpg", post: "p/DMDp3l7JX_C" },
        { foto: "assets/galeria/lugar-errado-5.jpg", post: "p/DMDp3l7JX_C" },
      ],
    },
    {
      titulo: "Baile de Máscaras",
      quando: "20ª edição · Dez 2024",
      onde: "Clube Tavarense, Tavares",
      credito: "@milenigfotografias",
      fotos: [
        { foto: "assets/galeria/baile-de-mascaras-1.jpg", post: "p/DDpm91Fp8iv" },
        { foto: "assets/galeria/baile-de-mascaras-2.jpg", post: "p/DDpm91Fp8iv" },
        { foto: "assets/galeria/baile-de-mascaras-3.jpg", post: "p/DDsIvfOp3wa", proporcao: 1.28 },
        { foto: "assets/galeria/baile-de-mascaras-4.jpg", post: "p/DDxLIyhJzFQ" },
        { foto: "assets/galeria/baile-de-mascaras-5.jpg", post: "p/DDsIvfOp3wa", proporcao: 1.28 },
        { foto: "assets/galeria/baile-de-mascaras-6.jpg", post: "p/DDpm91Fp8iv" },
        { foto: "assets/galeria/baile-de-mascaras-7.jpg", post: "p/DE2aoehp0VL" },
      ],
    },
    {
      titulo: "Tudo Menos o Copo",
      quando: "19ª edição · Jul 2024",
      credito: "Grazi Costa",
      fotos: [
        { foto: "assets/galeria/tudo-menos-o-copo-1.jpg", post: "p/C9M6wDmp9_f", credito: "" },
        { foto: "assets/galeria/tudo-menos-o-copo-2.jpg", post: "p/DDNUyCYJBI3", proporcao: 1.24 },
        { foto: "assets/galeria/tudo-menos-o-copo-3.jpg", post: "p/C9M6wDmp9_f", credito: "" },
        { foto: "assets/galeria/tudo-menos-o-copo-4.jpg", post: "p/DDNUyCYJBI3", proporcao: 1.24 },
        { foto: "assets/galeria/tudo-menos-o-copo-5.jpg", post: "p/DDFENrzJjhX", proporcao: 1.5 },
        { foto: "assets/galeria/tudo-menos-o-copo-6.jpg", post: "p/C9M6wDmp9_f", credito: "" },
        { foto: "assets/galeria/tudo-menos-o-copo-7.jpg", post: "p/C-BLWL2pNND", proporcao: 1.33 },
      ],
    },
    {
      titulo: "Festa das Profissões",
      quando: "18ª edição · Abr 2024",
      onde: "Clube Tavarense, Tavares",
      fotos: [
        { foto: "assets/galeria/festa-das-profissoes-1.jpg", post: "p/C5gQ1Vmuu8z", proporcao: 0.8 },
        { foto: "assets/galeria/festa-das-profissoes-2.jpg", post: "p/C5os1UPJrWN", proporcao: 1.33 },
        { foto: "assets/galeria/festa-das-profissoes-3.jpg", post: "p/C5gQ1Vmuu8z", proporcao: 0.8 },
        { foto: "assets/galeria/festa-das-profissoes-4.jpg", post: "p/C5gQ1Vmuu8z", proporcao: 0.8 },
        { foto: "assets/galeria/festa-das-profissoes-5.jpg", post: "p/C5mPgzkJtnV", proporcao: 0.8 },
        { foto: "assets/galeria/festa-das-profissoes-6.jpg", post: "p/C5os1UPJrWN", proporcao: 1.33 },
      ],
    },
    {
      titulo: "Festa Anos 2000",
      quando: "17ª edição · Dez 2023",
      fotos: [
        { foto: "assets/galeria/anos-2000-1.jpg", post: "p/C5TlquSrobY" },
        { foto: "assets/galeria/anos-2000-2.jpg", post: "p/C5TlquSrobY" },
        { foto: "assets/galeria/anos-2000-3.jpg", post: "p/C5TlquSrobY" },
        { foto: "assets/galeria/anos-2000-4.jpg", post: "p/C2LNzvsJWkn" },
        { foto: "assets/galeria/anos-2000-5.jpg", post: "p/C0zmGt8JmrF", proporcao: 1.1 },
        { foto: "assets/galeria/anos-2000-6.jpg", post: "p/C5TlquSrobY" },
        { foto: "assets/galeria/anos-2000-7.jpg", post: "p/C0zmGt8JmrF", proporcao: 1.1 },
      ],
    },
  ],
};
