// Missões fotográficas da Festa Natalina 2026.
// Missões 1 a 3 são as aprovadas pela organização. Para incluir novas missões,
// acrescente itens a esta lista (o site e o painel se atualizam sozinhos).
export const MISSIONS = [
  {
    id: "sorriso",
    number: 1,
    title: "O sorriso mais contagiante da festa",
    description: "Tem alguém que ilumina a noite só de sorrir. Encontre essa pessoa.",
    guidance: "Fotografe um sorriso espontâneo, de perto, com o rosto bem iluminado. Vale um sorriso ou um grupo inteiro rindo junto.",
  },
  {
    id: "brinde",
    number: 2,
    title: "O brinde mais animado da noite",
    description: "Taças para o alto! Registre o momento em que todo mundo celebra junto.",
    guidance: "Junte a turma, levantem os copos e clique bem na hora do brinde. Quanto mais gente e animação, melhor.",
  },
  {
    id: "pertencimento",
    number: 3,
    title: "Uma foto que represente pertencimento",
    description: "A Rise Up é feita de pessoas. Mostre o que faz você se sentir parte dessa história.",
    guidance: "Um abraço, a turma do treino, um gesto de carinho, a equipe reunida: fotografe o que, para você, significa pertencer.",
  },
];

export const MISSION_IDS = new Set(MISSIONS.map((m) => m.id));

export function missionTitle(id) {
  const m = MISSIONS.find((x) => x.id === id);
  return m ? `Missão ${m.number} — ${m.title}` : "Foto espontânea";
}
