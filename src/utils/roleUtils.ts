export function inferGenderByName(name?: string): 'M' | 'F' {
  if (!name) return 'M';
  const clean = name.trim().toLowerCase();
  const firstWord = clean.split(/\s+/)[0] || '';

  if (
    firstWord.startsWith('irmã') ||
    firstWord.startsWith('irma') ||
    firstWord.startsWith('pra.') ||
    firstWord.startsWith('pastora') ||
    firstWord.startsWith('missionária') ||
    firstWord.startsWith('missionaria')
  ) {
    return 'F';
  }

  const femaleExceptions = new Set([
    'aline', 'maria', 'ana', 'juliana', 'mariana', 'patricia', 'patrícia',
    'fernanda', 'camila', 'amanda', 'bruna', 'jessica', 'jéssica', 'leticia',
    'letícia', 'gabriela', 'beatriz', 'larissa', 'vanessa', 'carolina',
    'daniela', 'renata', 'simone', 'cristina', 'claudia', 'cláudia', 'sandra',
    'adriana', 'luciana', 'mônica', 'monica', 'raquel', 'ruth', 'ester',
    'débora', 'debora', 'rebecca', 'rebeca', 'sarah', 'sara', 'miriam',
    'miriã', 'noemi', 'priscila', 'talita', 'lídia', 'lidia', 'dorcas',
    'eliane', 'edna', 'marlene', 'rosana', 'regina', 'solange', 'sonia',
    'sônia', 'vera', 'suzana', 'vânia', 'vania', 'kátia', 'katia', 'kelly',
    'flávia', 'flavia', 'thais', 'thaís', 'fabiana', 'lucia', 'lúcia', 'rosa',
    'elen', 'helen', 'helena', 'jaqueline', 'fabíola', 'fabiola', 'francisca',
    'antonia', 'antônia', 'josefa', 'severina', 'luiza', 'luíza', 'paula',
    'roberta', 'carla', 'bianca', 'alessandra', 'tatiana', 'tatiane',
    'elisangela', 'elisângela', 'andrea', 'andreia', 'andréia', 'gisele',
    'valéria', 'valeria', 'silvia', 'sílvia', 'marta', 'martha', 'tereza',
    'teresa', 'joana', 'celia', 'célia', 'dalva', 'ivone', 'neide', 'zilda',
    'eunice', 'loide', 'naomi', 'eva', 'isabel', 'isabela', 'isabella',
    'victoria', 'vitória', 'vitoria', 'heloisa', 'heloísa', 'laura', 'manuela'
  ]);

  if (femaleExceptions.has(firstWord)) {
    return 'F';
  }

  const parts = clean.split(/\s+/);
  for (const part of parts) {
    if (femaleExceptions.has(part)) return 'F';
  }

  const maleEndingA = new Set([
    'lucas', 'joshua', 'luka', 'costa', 'silva', 'souza', 'oliveira', 'pereira',
    'lima', 'ferreira', 'almeida', 'batista', 'moreira', 'viana', 'rocha',
    'moura', 'nogueira', 'barboza', 'barbosa', 'faria', 'fonseca', 'teixeira',
    'vieira', 'correa', 'corrêa', 'mota', 'paiva', 'bezerra', 'feijo',
    'feijó', 'bastos', 'nolasco', 'galvão', 'garcia', 'santana', 'medeiros',
    'dutra', 'câmara', 'camara', 'araujo', 'araújo', 'farias', 'cavalcanti',
    'gama', 'maia', 'paula', 'guerra', 'nunes', 'rosa', 'miranda', 'frança',
    'sena', 'sá', 'braga', 'gomes', 'melo', 'mello', 'moraes', 'teles',
    'neiva', 'lira', 'lyra', 'peixoto', 'prado', 'ribeiro', 'cabral', 'serra'
  ]);

  if (
    firstWord.endsWith('a') &&
    !maleEndingA.has(firstWord) &&
    firstWord !== 'josafa' &&
    firstWord !== 'jeova' &&
    firstWord !== 'elias'
  ) {
    return 'F';
  }

  return 'M';
}

export function getFormattedRoleTitle(role?: string, userName?: string, gender?: 'M' | 'F'): string {
  const effectiveGender = gender || inferGenderByName(userName);
  const isF = effectiveGender === 'F';

  switch (role) {
    case 'PASTOR':
      return isF ? 'Pastora Presidente' : 'Pastor Presidente';
    case 'TESOUREIRO':
      return isF ? '1ª Tesoureira' : '1º Tesoureiro';
    case 'SEGUNDO_TESOUREIRO':
      return isF ? '2ª Tesoureira' : '2º Tesoureiro';
    case 'DIRIGENTE_LOCAL':
      return 'Dirigente Local';
    case 'ADMIN':
    case 'ADMIN_TI':
      return isF ? 'Administradora de TI' : 'Administrador de TI';
    case 'ADMIN_GERAL':
      return isF ? 'Administradora Geral' : 'Administrador Geral';
    default:
      return role || 'Membro';
  }
}
