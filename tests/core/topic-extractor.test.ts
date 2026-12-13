import { describe, expect, it } from 'vitest';
import { extractEnglishTopicBucket, getTopicBucketByKey } from '../../src/core/topic-extractor';

describe('extractEnglishTopicBucket', () => {
  it('maps Portuguese sports and cooking titles to English topic buckets ignoring accents', () => {
    expect(
      extractEnglishTopicBucket({
        title: 'Análise tática: os melhores gols do Brasileirão no Flamengo',
        category: 'Sports',
      }),
    ).toEqual({
      key: 'football',
      query: 'football soccer analysis highlights',
    });

    expect(
      extractEnglishTopicBucket({
        title: 'Receita de pão caseiro fofinho na airfryer',
        category: 'Howto & Style',
      }),
    ).toEqual({
      key: 'cooking',
      query: 'easy homemade cooking recipe chef',
    });
  });

  it('matches programming and finance keywords when title is generic', () => {
    expect(
      extractEnglishTopicBucket({
        title: 'Como começar do zero em 2026',
        keywords: ['Python', 'programação', 'backend'],
      })?.key,
    ).toBe('programming');

    expect(
      extractEnglishTopicBucket({
        title: 'Onde colocar seu dinheiro este mês',
        keywords: ['investimentos', 'tesouro direto'],
      })?.key,
    ).toBe('finance');
  });

  it('falls back to standardized YouTube category when no glossary term matches', () => {
    expect(
      extractEnglishTopicBucket({
        title: 'Um título completamente genérico sem palavras-chave',
        category: 'Science & Technology',
      }),
    ).toEqual({
      key: 'cat_tech',
      query: 'science technology explained',
    });
  });

  it('returns null when no topic or known category is available and resolves keys back to buckets', () => {
    expect(extractEnglishTopicBucket({ title: 'Olá pessoal' })).toBeNull();
    expect(getTopicBucketByKey('football')?.query).toBe('football soccer analysis highlights');
    expect(getTopicBucketByKey('cat_sports')?.query).toBe('sports highlights analysis');
    expect(getTopicBucketByKey('nonexistent')).toBeNull();
  });
});
