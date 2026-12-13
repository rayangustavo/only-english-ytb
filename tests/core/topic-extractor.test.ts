import { describe, expect, it } from 'vitest';
import { extractEnglishTopicBucket, getTopicBucketByKey } from '../../src/core/topic-extractor';

describe('extractEnglishTopicBucket', () => {
  it('prioritizes creator keywords over clickbait title words', () => {
    expect(
      extractEnglishTopicBucket({
        title: 'A história do jogo que mudou tudo no Minecraft!',
        keywords: ['receita', 'bolo', 'culinaria'],
        category: 'Howto & Style',
      }),
    ).toEqual({
      key: 'cooking',
      query: 'easy homemade cooking recipe chef',
    });
  });

  it('prefers specific sub-topic buckets when tagged in creator keywords', () => {
    expect(
      extractEnglishTopicBucket({
        title: 'Como começar do zero em 2026',
        keywords: ['TypeScript', 'programação', 'backend'],
      }),
    ).toEqual({
      key: 'sub_typescript',
      query: 'typescript programming tutorial',
    });

    expect(
      extractEnglishTopicBucket({
        title: 'Resumo da rodada',
        keywords: ['Champions League', 'futebol', 'gols'],
        category: 'Sports',
      }),
    ).toEqual({
      key: 'sub_champions_league',
      query: 'champions league soccer analysis',
    });
  });

  it('uses soccer-specific query (avoiding US NFL ambiguity) for Brazilian football videos', () => {
    const bucket = extractEnglishTopicBucket({
      title: 'Análise tática: os melhores gols do Brasileirão no Flamengo',
      category: 'Sports',
    });
    expect(bucket).toEqual({
      key: 'football',
      query: 'soccer premier league champions league analysis',
    });
    expect(bucket?.query).not.toContain('football');
  });

  it('uses category alignment as a tie-breaker between equally matched title terms', () => {
    expect(
      extractEnglishTopicBucket({
        title: 'A história da música moderna',
        category: 'Music',
      })?.key,
    ).toBe('music');

    expect(
      extractEnglishTopicBucket({
        title: 'A história da música moderna',
        category: 'Education',
      })?.key,
    ).toBe('history');
  });

  it('falls back to standardized YouTube category when no keyword or title term matches', () => {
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

  it('returns null when no topic or known category is available and resolves all bucket keys', () => {
    expect(extractEnglishTopicBucket({ title: 'Olá pessoal' })).toBeNull();
    expect(getTopicBucketByKey('sub_typescript')?.query).toBe('typescript programming tutorial');
    expect(getTopicBucketByKey('football')?.query).toBe(
      'soccer premier league champions league analysis',
    );
    expect(getTopicBucketByKey('cat_sports')?.query).toBe('sports highlights analysis');
    expect(getTopicBucketByKey('nonexistent')).toBeNull();
  });
});
