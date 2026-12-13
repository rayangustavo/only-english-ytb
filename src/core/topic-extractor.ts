import type { TopicBucket } from './types';

export interface TopicMetadataInput {
  title?: string | null;
  category?: string | null;
  keywords?: readonly string[];
}

interface GlossaryRule {
  bucket: TopicBucket;
  terms: readonly string[];
}

const PT_TO_EN_GLOSSARY: readonly GlossaryRule[] = [
  {
    bucket: { key: 'football', query: 'football soccer analysis highlights' },
    terms: [
      'futebol',
      'brasileirao',
      'libertadores',
      'flamengo',
      'palmeiras',
      'corinthians',
      'sao paulo fc',
      'vasco',
      'botafogo',
      'gremio',
      'selecao brasileira',
      'champions league',
      'premier league',
      'la liga',
      'gols',
      'golaco',
      'escalacao',
      'tatica',
      'soccer',
      'football',
    ],
  },
  {
    bucket: { key: 'basketball', query: 'nba basketball analysis highlights' },
    terms: ['basquete', 'nba', 'lakers', 'celtics', 'warriors', 'basketball'],
  },
  {
    bucket: { key: 'motorsport', query: 'formula 1 motorsport racing analysis' },
    terms: ['formula 1', 'f1', 'corrida', 'automobilismo', 'motogp', 'senna', 'verstappen'],
  },
  {
    bucket: { key: 'mma', query: 'ufc mma fight breakdown analysis' },
    terms: ['ufc', 'mma', 'jiu jitsu', 'jiu-jitsu', 'luta', 'boxe', 'boxing'],
  },
  {
    bucket: { key: 'programming', query: 'software engineering programming tutorial' },
    terms: [
      'programacao',
      'programador',
      'desenvolvimento',
      'codigo',
      'typescript',
      'javascript',
      'python',
      'java',
      'golang',
      'rust',
      'react',
      'nextjs',
      'nodejs',
      'docker',
      'kubernetes',
      'linux',
      'backend',
      'frontend',
      'fullstack',
      'banco de dados',
      'sql',
      'algoritmos',
      'dev',
      'software',
    ],
  },
  {
    bucket: { key: 'ai_tech', query: 'artificial intelligence tech explained' },
    terms: [
      'inteligencia artificial',
      'machine learning',
      'chatgpt',
      'llm',
      'tecnologia',
      'hardware',
      'placa de video',
      'celular',
      'smartphone',
      'notebook',
      'review tech',
    ],
  },
  {
    bucket: { key: 'finance', query: 'personal finance investing economics explained' },
    terms: [
      'financas',
      'investimentos',
      'investir',
      'acoes',
      'bolsa de valores',
      'dividendos',
      'renda fixa',
      'tesouro direto',
      'economia',
      'dinheiro',
      'criptomoeda',
      'bitcoin',
      'mercado financeiro',
    ],
  },
  {
    bucket: { key: 'cooking', query: 'easy homemade cooking recipe chef' },
    terms: [
      'receita',
      'receitas',
      'culinaria',
      'cozinha',
      'cozinhar',
      'bolo',
      'pao caseiro',
      'airfryer',
      'churrasco',
      'sobremesa',
      'almoco',
      'jantar',
      'gastronomia',
      'comida',
    ],
  },
  {
    bucket: { key: 'fitness', query: 'workout fitness nutrition science' },
    terms: [
      'academia',
      'treino',
      'musculacao',
      'hipertrofia',
      'emagrecer',
      'dieta',
      'calistenia',
      'corrida de rua',
      'maratona',
      'saude',
      'nutricao',
      'fitness',
      'workout',
    ],
  },
  {
    bucket: { key: 'gaming', query: 'video game review gameplay essay' },
    terms: [
      'gameplay',
      'jogos',
      'jogo',
      'minecraft',
      'valorant',
      'league of legends',
      'gta',
      'cs2',
      'fortnite',
      'elden ring',
      'zelda',
      'nintendo',
      'playstation',
      'xbox',
      'speedrun',
      'gamer',
    ],
  },
  {
    bucket: { key: 'science', query: 'science physics space documentary explained' },
    terms: [
      'ciencia',
      'fisica',
      'astronomia',
      'espaco',
      'universo',
      'quimica',
      'biologia',
      'matematica',
      'buraco negro',
      'nasa',
      'engenharia',
    ],
  },
  {
    bucket: { key: 'history', query: 'history documentary explained' },
    terms: [
      'historia',
      'guerra mundial',
      'imperio romano',
      'idade media',
      'civilizacao',
      'arqueologia',
      'geopolitica',
      'documentario',
    ],
  },
  {
    bucket: { key: 'cars', query: 'car review automotive engineering' },
    terms: [
      'carro',
      'carros',
      'automovel',
      'moto',
      'motos',
      'motor',
      'mecanica',
      'dirigindo',
      'test drive',
    ],
  },
  {
    bucket: { key: 'movies_anime', query: 'movie film analysis review essay' },
    terms: [
      'filme',
      'filmes',
      'serie',
      'series',
      'cinema',
      'anime',
      'manga',
      'critica de filme',
      'resumo de filme',
      'netflix',
    ],
  },
  {
    bucket: { key: 'music', query: 'music theory guitar production lesson' },
    terms: [
      'musica',
      'violao',
      'guitarra',
      'piano',
      'teclado',
      'bateria',
      'producao musical',
      'teoria musical',
      'cover',
    ],
  },
  {
    bucket: { key: 'travel', query: 'travel vlog documentary world exploration' },
    terms: ['viagem', 'viagens', 'viajando', 'mochilao', 'turismo', 'roteiro de viagem'],
  },
  {
    bucket: { key: 'chess', query: 'chess strategy game analysis' },
    terms: ['xadrez', 'chess', 'abertura xadrez', 'gambito'],
  },
  {
    bucket: { key: 'design_creative', query: 'design photography video editing tutorial' },
    terms: [
      'design',
      'photoshop',
      'figma',
      'blender',
      'edicao de video',
      'fotografia',
      'ilustracao',
      'desenho',
      'arquitetura',
    ],
  },
  {
    bucket: { key: 'productivity', query: 'productivity learning habits psychology' },
    terms: [
      'produtividade',
      'estudos',
      'estudar',
      'habitos',
      'psicologia',
      'filosofia',
      'livros',
      'resumo de livro',
      'carreira',
      'entrevista de emprego',
    ],
  },
  {
    bucket: { key: 'diy_home', query: 'diy woodworking home workshop project' },
    terms: ['marcenaria', 'faca voce mesmo', 'reforma', 'ferramentas', 'eletrica', 'diy'],
  },
  {
    bucket: { key: 'comedy', query: 'stand up comedy sketches funny' },
    terms: ['comedia', 'stand up', 'standup', 'humor', 'engracado', 'piada'],
  },
];

const CATEGORY_BUCKETS: Record<string, TopicBucket> = {
  sports: { key: 'cat_sports', query: 'sports highlights analysis' },
  'science & technology': { key: 'cat_tech', query: 'science technology explained' },
  gaming: { key: 'cat_gaming', query: 'gaming video essay review' },
  education: { key: 'cat_education', query: 'educational documentary explained' },
  'howto & style': { key: 'cat_howto', query: 'how to guide tutorial tips' },
  'autos & vehicles': { key: 'cat_autos', query: 'automotive car review' },
  'film & animation': { key: 'cat_film', query: 'film analysis movie essay' },
  music: { key: 'cat_music', query: 'music commentary live performance' },
  'travel & events': { key: 'cat_travel', query: 'travel documentary exploration' },
  'pets & animals': { key: 'cat_animals', query: 'wildlife nature animals documentary' },
  comedy: { key: 'cat_comedy', query: 'comedy standup funny commentary' },
  entertainment: { key: 'cat_entertainment', query: 'video essay storytelling documentary' },
  'news & politics': { key: 'cat_news', query: 'world news analysis explainer' },
  'people & blogs': { key: 'cat_general', query: 'interesting documentary video essay' },
};

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsTerm(haystack: string, term: string): boolean {
  const paddedHaystack = ` ${haystack} `;
  const paddedTerm = ` ${term} `;
  return paddedHaystack.includes(paddedTerm);
}

export function extractEnglishTopicBucket(meta: TopicMetadataInput): TopicBucket | null {
  const parts: string[] = [];
  if (typeof meta.title === 'string' && meta.title.trim().length > 0) {
    parts.push(meta.title);
  }
  if (Array.isArray(meta.keywords)) {
    for (const kw of meta.keywords) {
      if (typeof kw === 'string' && kw.trim().length > 0) {
        parts.push(kw);
      }
    }
  }

  const normalizedCorpus = normalizeText(parts.join(' '));
  if (normalizedCorpus.length > 0) {
    for (const rule of PT_TO_EN_GLOSSARY) {
      for (const term of rule.terms) {
        if (containsTerm(normalizedCorpus, term)) {
          return rule.bucket;
        }
      }
    }
  }

  if (typeof meta.category === 'string' && meta.category.trim().length > 0) {
    const normalizedCategory = meta.category.trim().toLowerCase();
    const mapped = CATEGORY_BUCKETS[normalizedCategory];
    if (mapped) {
      return mapped;
    }
  }

  return null;
}

export function getTopicBucketByKey(key: string): TopicBucket | null {
  for (const rule of PT_TO_EN_GLOSSARY) {
    if (rule.bucket.key === key) {
      return rule.bucket;
    }
  }
  for (const bucket of Object.values(CATEGORY_BUCKETS)) {
    if (bucket.key === key) {
      return bucket;
    }
  }
  return null;
}
