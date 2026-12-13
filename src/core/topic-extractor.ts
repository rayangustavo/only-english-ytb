import type { TopicBucket } from './types';

export interface TopicMetadataInput {
  title?: string | null;
  category?: string | null;
  keywords?: readonly string[];
}

interface SubtopicRule {
  bucket: TopicBucket;
  terms: readonly string[];
}

interface GlossaryRule {
  bucket: TopicBucket;
  terms: readonly string[];
  categories?: readonly string[];
}

const KEYWORD_WEIGHT = 3;
const TITLE_WEIGHT = 1;
const CATEGORY_TIEBREAK_BONUS = 1;

const SUBTOPIC_RULES: readonly SubtopicRule[] = [
  { bucket: { key: 'sub_champions_league', query: 'champions league soccer analysis' }, terms: ['champions league', 'ucl'] },
  { bucket: { key: 'sub_premier_league', query: 'premier league soccer analysis' }, terms: ['premier league'] },
  { bucket: { key: 'sub_formula1', query: 'formula 1 racing analysis' }, terms: ['formula 1', 'f1', 'verstappen'] },
  { bucket: { key: 'sub_nba', query: 'nba basketball analysis highlights' }, terms: ['nba', 'lakers', 'celtics', 'warriors'] },
  { bucket: { key: 'sub_ufc', query: 'ufc mma fight breakdown' }, terms: ['ufc', 'mma'] },
  { bucket: { key: 'sub_typescript', query: 'typescript programming tutorial' }, terms: ['typescript'] },
  { bucket: { key: 'sub_python', query: 'python programming tutorial' }, terms: ['python'] },
  { bucket: { key: 'sub_javascript', query: 'javascript web development tutorial' }, terms: ['javascript', 'nodejs'] },
  { bucket: { key: 'sub_react', query: 'react nextjs web development' }, terms: ['react', 'nextjs'] },
  { bucket: { key: 'sub_rust', query: 'rust programming language tutorial' }, terms: ['rustlang', 'rust programming'] },
  { bucket: { key: 'sub_docker', query: 'docker kubernetes devops tutorial' }, terms: ['docker', 'kubernetes'] },
  { bucket: { key: 'sub_linux', query: 'linux operating system tutorial' }, terms: ['linux', 'ubuntu', 'arch linux'] },
  { bucket: { key: 'sub_minecraft', query: 'minecraft gameplay survival build' }, terms: ['minecraft'] },
  { bucket: { key: 'sub_elden_ring', query: 'elden ring gameplay guide analysis' }, terms: ['elden ring', 'dark souls'] },
  { bucket: { key: 'sub_valorant', query: 'valorant gameplay tips analysis' }, terms: ['valorant'] },
  { bucket: { key: 'sub_lol', query: 'league of legends gameplay analysis' }, terms: ['league of legends'] },
  { bucket: { key: 'sub_gta', query: 'gta gameplay essay analysis' }, terms: ['gta', 'grand theft auto'] },
  { bucket: { key: 'sub_chess', query: 'chess strategy game analysis' }, terms: ['chess', 'xadrez'] },
  { bucket: { key: 'sub_blender', query: 'blender 3d modeling tutorial' }, terms: ['blender'] },
  { bucket: { key: 'sub_figma', query: 'figma ui ux design tutorial' }, terms: ['figma'] },
  { bucket: { key: 'sub_photoshop', query: 'photoshop editing design tutorial' }, terms: ['photoshop'] },
  { bucket: { key: 'sub_guitar', query: 'guitar lesson music theory' }, terms: ['guitar', 'guitarra', 'violao'] },
  { bucket: { key: 'sub_piano', query: 'piano lesson music theory' }, terms: ['piano', 'teclado'] },
  { bucket: { key: 'sub_airfryer', query: 'air fryer easy recipes cooking' }, terms: ['airfryer', 'air fryer'] },
  { bucket: { key: 'sub_calisthenics', query: 'calisthenics bodyweight workout training' }, terms: ['calisthenics', 'calistenia'] },
  { bucket: { key: 'sub_bitcoin', query: 'bitcoin macroeconomics explained' }, terms: ['bitcoin', 'criptomoeda'] },
  { bucket: { key: 'sub_anime', query: 'anime analysis review video essay' }, terms: ['anime', 'manga'] },
  { bucket: { key: 'sub_space', query: 'space astronomy nasa documentary' }, terms: ['nasa', 'astronomia', 'buraco negro'] },
];

const PT_TO_EN_GLOSSARY: readonly GlossaryRule[] = [
  {
    bucket: { key: 'football', query: 'soccer premier league champions league analysis' },
    categories: ['sports'],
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
    categories: ['sports'],
    terms: ['basquete', 'basketball'],
  },
  {
    bucket: { key: 'motorsport', query: 'formula 1 motorsport racing analysis' },
    categories: ['sports', 'autos & vehicles'],
    terms: ['corrida', 'automobilismo', 'motogp', 'senna'],
  },
  {
    bucket: { key: 'mma', query: 'ufc mma fight breakdown analysis' },
    categories: ['sports'],
    terms: ['jiu jitsu', 'jiu-jitsu', 'luta', 'boxe', 'boxing'],
  },
  {
    bucket: { key: 'programming', query: 'software engineering programming tutorial' },
    categories: ['science & technology', 'education'],
    terms: [
      'programacao',
      'programador',
      'desenvolvimento',
      'codigo',
      'java',
      'golang',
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
    categories: ['science & technology'],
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
    categories: ['education', 'news & politics'],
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
      'mercado financeiro',
    ],
  },
  {
    bucket: { key: 'cooking', query: 'easy homemade cooking recipe chef' },
    categories: ['howto & style'],
    terms: [
      'receita',
      'receitas',
      'culinaria',
      'cozinha',
      'cozinhar',
      'bolo',
      'pao caseiro',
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
    categories: ['sports', 'howto & style'],
    terms: [
      'academia',
      'treino',
      'musculacao',
      'hipertrofia',
      'emagrecer',
      'dieta',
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
    categories: ['gaming'],
    terms: [
      'gameplay',
      'jogos',
      'jogo',
      'cs2',
      'fortnite',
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
    categories: ['science & technology', 'education'],
    terms: [
      'ciencia',
      'fisica',
      'espaco',
      'universo',
      'quimica',
      'biologia',
      'matematica',
      'engenharia',
    ],
  },
  {
    bucket: { key: 'history', query: 'history documentary explained' },
    categories: ['education'],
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
    categories: ['autos & vehicles'],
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
    categories: ['film & animation', 'entertainment'],
    terms: [
      'filme',
      'filmes',
      'serie',
      'series',
      'cinema',
      'critica de filme',
      'resumo de filme',
      'netflix',
    ],
  },
  {
    bucket: { key: 'music', query: 'music theory guitar production lesson' },
    categories: ['music'],
    terms: ['musica', 'bateria', 'producao musical', 'teoria musical', 'cover'],
  },
  {
    bucket: { key: 'travel', query: 'travel vlog documentary world exploration' },
    categories: ['travel & events'],
    terms: ['viagem', 'viagens', 'viajando', 'mochilao', 'turismo', 'roteiro de viagem'],
  },
  {
    bucket: { key: 'design_creative', query: 'design photography video editing tutorial' },
    categories: ['howto & style', 'education'],
    terms: ['design', 'edicao de video', 'fotografia', 'ilustracao', 'desenho', 'arquitetura'],
  },
  {
    bucket: { key: 'productivity', query: 'productivity learning habits psychology' },
    categories: ['education', 'people & blogs'],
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
    categories: ['howto & style'],
    terms: ['marcenaria', 'faca voce mesmo', 'reforma', 'ferramentas', 'eletrica', 'diy'],
  },
  {
    bucket: { key: 'comedy', query: 'stand up comedy sketches funny' },
    categories: ['comedy', 'entertainment'],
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
  if (haystack.length === 0) {
    return false;
  }
  return ` ${haystack} `.includes(` ${term} `);
}

function scoreTerms(
  terms: readonly string[],
  keywordsText: string,
  titleText: string,
): number {
  let score = 0;
  for (const term of terms) {
    const inKeywords = containsTerm(keywordsText, term);
    const inTitle = containsTerm(titleText, term);
    if (inKeywords) {
      score += KEYWORD_WEIGHT;
    }
    if (inTitle) {
      score += TITLE_WEIGHT;
    }
  }
  return score;
}

export function extractEnglishTopicBucket(meta: TopicMetadataInput): TopicBucket | null {
  const titleText = typeof meta.title === 'string' ? normalizeText(meta.title) : '';
  const keywordsText = Array.isArray(meta.keywords)
    ? normalizeText(
        meta.keywords
          .filter((kw): kw is string => typeof kw === 'string' && kw.trim().length > 0)
          .join(' '),
      )
    : '';
  const normalizedCategory =
    typeof meta.category === 'string' ? meta.category.trim().toLowerCase() : '';

  let bestSubtopic: TopicBucket | null = null;
  let bestSubtopicScore = 0;

  if (keywordsText.length > 0 || titleText.length > 0) {
    for (const rule of SUBTOPIC_RULES) {
      const score = scoreTerms(rule.terms, keywordsText, titleText);
      if (score > bestSubtopicScore) {
        bestSubtopicScore = score;
        bestSubtopic = rule.bucket;
      }
    }

    if (bestSubtopic !== null && bestSubtopicScore >= KEYWORD_WEIGHT) {
      return bestSubtopic;
    }

    let bestMacro: TopicBucket | null = null;
    let bestMacroScore = 0;

    for (const rule of PT_TO_EN_GLOSSARY) {
      const textScore = scoreTerms(rule.terms, keywordsText, titleText);
      if (textScore === 0) {
        continue;
      }
      const categoryBonus =
        normalizedCategory.length > 0 && rule.categories?.includes(normalizedCategory)
          ? CATEGORY_TIEBREAK_BONUS
          : 0;
      const total = textScore + categoryBonus;
      if (total > bestMacroScore) {
        bestMacroScore = total;
        bestMacro = rule.bucket;
      }
    }

    if (bestMacro !== null && bestMacroScore >= KEYWORD_WEIGHT) {
      return bestMacro;
    }
    if (bestSubtopic !== null && bestSubtopicScore > 0) {
      return bestSubtopic;
    }
    if (bestMacro !== null && bestMacroScore > 0) {
      return bestMacro;
    }
  }

  if (normalizedCategory.length > 0) {
    const mapped = CATEGORY_BUCKETS[normalizedCategory];
    if (mapped) {
      return mapped;
    }
  }

  return null;
}

export function getTopicBucketByKey(key: string): TopicBucket | null {
  for (const rule of SUBTOPIC_RULES) {
    if (rule.bucket.key === key) {
      return rule.bucket;
    }
  }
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
