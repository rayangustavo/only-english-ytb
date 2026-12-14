import type { ActiveChallenge, ChallengeCategory } from './types';

export interface ConceptualQuestion {
  id: string;
  category: Exclude<ChallengeCategory, 'calculus'>;
  prompt: string;
  correctOption: string;
  distractors: readonly [string, string, string, string];
}

export const CATEGORY_LABELS: Record<ChallengeCategory, string> = {
  formal_verification: 'Verificação Formal',
  blockchain: 'Blockchain & Consenso',
  cryptography: 'Criptografia',
  calculus: 'Cálculo (Integrais)',
};

export const CONCEPTUAL_QUESTIONS: readonly ConceptualQuestion[] = [
  // --- Verificação Formal (10) ---
  {
    id: 'fv-cook-completeness',
    category: 'formal_verification',
    prompt:
      'No Teorema de Completude Relativa de Cook (1978) para a Lógica de Hoare, qual condição adicional sobre a linguagem de asserções é exigida para provar toda tripla válida {P} C {Q}?',
    correctOption:
      'Expressividade: a linguagem de asserções deve conseguir expressar a pré-condição mais fraca (ou pós-condição mais forte) de qualquer comando e fórmula.',
    distractors: [
      'Decidibilidade total da aritmética de Peano usada nas asserções.',
      'Restrição a programas sem laços while ou recursão mútua.',
      'Que toda fórmula da linguagem seja redutível à lógica proposicional (SAT).',
      'Que a semântica operacional seja exclusivamente determinística e livre de efeitos colaterais.',
    ],
  },
  {
    id: 'fv-alpern-schneider',
    category: 'formal_verification',
    prompt:
      'Segundo o teorema de decomposição de Alpern–Schneider sobre propriedades de traços infinitos em verificação formal, qual afirmação é correta?',
    correctOption:
      'Toda propriedade de traços pode ser expressa como a interseção de uma propriedade de safety (conjunto fechado) e uma de liveness (conjunto denso).',
    distractors: [
      'Toda propriedade de liveness pode ser reduzida a um invariante de safety usando variáveis de relógio limitadas.',
      'Propriedades de safety e liveness formam uma partição disjunta de todas as propriedades de traços.',
      'Qualquer propriedade violável por um prefixo finito é classificada como liveness forte.',
      'Propriedades de fairness não admitem decomposição topológica em safety e liveness.',
    ],
  },
  {
    id: 'fv-curry-howard-peirce',
    category: 'formal_verification',
    prompt:
      'Na correspondência de Curry–Howard, por que o tipo correspondente à Lei de Peirce, ((A -> B) -> A) -> A, NÃO é habitado no cálculo lambda simplesmente tipado puro?',
    correctOption:
      'Porque o cálculo lambda simplesmente tipado corresponde à lógica intuicionista, na qual a Lei de Peirce é equivalente ao terceiro excluído e exige operadores de controle como call/cc.',
    distractors: [
      'Porque tipos de ordem superior (funções que recebem funções) não são permitidos no cálculo lambda simplesmente tipado.',
      'Porque o tipo viola a propriedade de normalização forte e gera termos sem forma normal.',
      'Porque só é possível habitar a Lei de Peirce quando A e B são tipos indutivos finitos.',
      'Porque o cálculo lambda simplesmente tipado não admite polimorfismo paramétrico de System F.',
    ],
  },
  {
    id: 'fv-bisimulation-trace',
    category: 'formal_verification',
    prompt:
      'Considere os dois processos em CCS/LTS: P = a.(b + c) e Q = a.b + a.c. Qual relação entre P e Q está correta?',
    correctOption:
      'P e Q são equivalentes por traços (trace-equivalent), mas NÃO são bisimilares, pois diferem no momento da escolha e no comportamento frente a deadlock.',
    distractors: [
      'P e Q são fortemente bisimilares, mas possuem conjuntos de traços finitos distintos.',
      'P e Q não são nem equivalentes por traços nem bisimilares.',
      'P e Q são fracamente bisimilares mesmo sem ações internas τ.',
      'Equivalência por traços implica bisimulação forte em qualquer LTS finito não-determinístico.',
    ],
  },
  {
    id: 'fv-ltl-vs-ctl',
    category: 'formal_verification',
    prompt:
      'Sobre o poder expressivo das lógicas temporais LTL e CTL em model checking, qual afirmação é verdadeira?',
    correctOption:
      'LTL e CTL são incomparáveis: FG p (eventualmente sempre p) é expressável em LTL mas não em CTL, enquanto AG EF p (resetabilidade) é expressável em CTL mas não em LTL.',
    distractors: [
      'CTL é estritamente mais expressiva que LTL porque inclui quantificadores de caminhos A e E.',
      'LTL é estritamente mais expressiva que CTL porque raciocina sobre traços infinitos completos.',
      'Toda fórmula de CTL tem tradução equivalente em LTL eliminando os quantificadores A e E.',
      'AG EF p em CTL é logicamente equivalente a GF p em LTL em qualquer estrutura de Kripke.',
    ],
  },
  {
    id: 'fv-rice-theorem',
    category: 'formal_verification',
    prompt:
      'Qual é o enunciado preciso do Teorema de Rice na teoria da computabilidade e verificação de programas?',
    correctOption:
      'Toda propriedade semântica não-trivial (satisfeita por algumas linguagens recursivamente enumeráveis e não por outras) de máquinas de Turing é indecidível.',
    distractors: [
      'Qualquer propriedade sintática ou semântica de um programa com laços é indecidível.',
      'Apenas propriedades que envolvem terminação de programas são indecidíveis; propriedades de saída são decidíveis.',
      'Propriedades semânticas de autômatos finitos determinísticos são indecidíveis se houver mais de dois estados.',
      'Toda propriedade não-trivial de programas é semi-decidível (recursivamente enumerável).',
    ],
  },
  {
    id: 'fv-total-correctness-variant',
    category: 'formal_verification',
    prompt:
      'Para provar correção TOTAL (e não apenas parcial) de um laço while na Lógica de Hoare, o que deve ser demonstrado além do invariante do laço?',
    correctOption:
      'Uma função variante (ranking function) mapeando estados em um conjunto bem-fundado (como ℕ com <) que decresce estritamente a cada iteração.',
    distractors: [
      'Que a guarda booleana do laço não contém variáveis compartilhadas.',
      'Que a pós-condição implica o invariante sem depender da negação da guarda.',
      'Que o corpo do laço é idempotente e comutativo.',
      'Que o número máximo de iterações é uma constante conhecida em tempo de compilação.',
    ],
  },
  {
    id: 'fv-abstract-interpretation-widening',
    category: 'formal_verification',
    prompt:
      'Em Interpretação Abstrata (Cousot & Cousot), qual é o papel do operador de widening (∇) em domínios abstratos como intervalos?',
    correctOption:
      'Forçar a convergência em número finito de passos da iteração de ponto fixo em reticulados de altura infinita, preservando soundness (sobre-aproximação).',
    distractors: [
      'Garantir completude exata eliminando todos os falsos positivos gerados pela abstração.',
      'Substituir a conexão de Galois por uma bijeção exata entre estados concretos e abstratos.',
      'Reduzir a complexidade de SAT para tempo polinomial em cláusulas de Horn.',
      'Comprimir traços de contraexemplos em model checking simbólico com BDDs.',
    ],
  },
  {
    id: 'fv-smt-cdcl-t',
    category: 'formal_verification',
    prompt:
      'Na arquitetura DPLL(T) / CDCL(T) usada por solucionadores SMT (como Z3 e CVC5), como o núcleo SAT interage com o solucionador de teoria T?',
    correctOption:
      'O núcleo SAT gera atribuições parciais para abstrações booleanas e o solver T valida consistência na teoria, retornando cláusulas de conflito (lemmas) e propagações de teoria.',
    distractors: [
      'O solver T primeiro converte todas as fórmulas de aritmética real em circuitos booleanos equivalentes (bit-blasting completo).',
      'O núcleo SAT só é chamado depois que o solver T elimina todos os quantificadores por eliminação de Fourier–Motzkin.',
      'As duas camadas rodam em paralelo sem troca de cláusulas aprendidas para preservar independência modular.',
      'O solver T substitui completamente o backtracking não-cronológico do CDCL por busca em largura.',
    ],
  },
  {
    id: 'fv-dependent-equality',
    category: 'formal_verification',
    prompt:
      'Em assistentes de prova baseados em Teoria de Tipos Dependente (Lean / Coq), qual a diferença entre igualdade definicional e igualdade proposicional?',
    correctOption:
      'Igualdade definicional é verificada automaticamente pelo type-checker via redução computacional, enquanto igualdade proposicional é um tipo que exige construir um termo de prova explícito.',
    distractors: [
      'Igualdade definicional só existe para inteiros, enquanto igualdade proposicional só existe para funções.',
      'Igualdade proposicional é sempre decidível pelo kernel; igualdade definicional exige táticas manuais.',
      'Igualdade definicional equivale ao axioma da extensionalidade funcional por padrão em todos os sistemas.',
      'Igualdade proposicional não pode ser usada para reescrita em tipos dependentes.',
    ],
  },

  // --- Blockchain & Consenso (10) ---
  {
    id: 'bc-flp-impossibility',
    category: 'blockchain',
    prompt:
      'O que estabelece exatamente o resultado de impossibilidade FLP (Fischer–Lynch–Paterson, 1985)?',
    correctOption:
      'Em uma rede puramente assíncrona, nenhum protocolo determinístico de consenso consegue garantir simultaneamente safety e liveness mesmo com apenas 1 falha por parada (crash).',
    distractors: [
      'Em redes síncronas, consenso bizantino é impossível com mais de 1/4 dos nós maliciosos.',
      'Protocolos randomizados também são impossíveis de terminar com probabilidade 1 em redes assíncronas.',
      'Consenso é impossível em qualquer rede distribuída que permita partições temporárias.',
      'Proof-of-Work viola o teorema FLP ao alcançar safety determinística em tempo constante.',
    ],
  },
  {
    id: 'bc-bft-3f-plus-1',
    category: 'blockchain',
    prompt:
      'Em protocolos BFT de sincronia parcial (como PBFT, Tendermint e HotStuff), por que o limiar mínimo de nós é n ≥ 3f + 1 para tolerar f nós bizantinos?',
    correctOption:
      'Para garantir liveness sem esperar os f nós lentos (quórum de n − f) e ainda assegurar que quaisquer dois quóruns se interceptem em ≥ f + 1 nós (ao menos 1 honesto).',
    distractors: [
      'Porque assinaturas BLS exigem no mínimo 3f + 1 participantes para agregação criptográfica válida.',
      'Porque com 2f + 1 nós seria impossível detectar mensagens corrompidas na camada TCP.',
      'Para garantir que o líder de cada rodada seja obrigatoriamente honesto em mais de 75% das views.',
      'Porque árvores de Merkle só balanceiam quando o número de validadores é congruente a 1 módulo 3.',
    ],
  },
  {
    id: 'bc-casper-ffg-slashing',
    category: 'blockchain',
    prompt:
      'No protocolo Casper FFG (finalidade do Ethereum), quais duas condições de slashing garantem accountable safety entre checkpoints finalizados?',
    correctOption:
      'Double vote (duas atestações distintas para a mesma altura de target) e surround vote (uma atestação cujo intervalo source→target envolve estritamente outra anterior).',
    distractors: [
      'Ficar offline por mais de uma época e propor bloco com menos de 50% do limite de gás.',
      'Votar em um bloco órfão e atrasar a propagação de blobs por mais de 4 segundos.',
      'Reutilizar a mesma chave BLS em dois slots consecutivos e omitir transações da mempool.',
      'Atestar sem sincronizar o estado histórico completo e participar de um pool de staking.',
    ],
  },
  {
    id: 'bc-weak-subjectivity',
    category: 'blockchain',
    prompt:
      'Por que blockchains Proof-of-Stake precisam de "Weak Subjectivity" (checkpoints recentes de fontes confiáveis) ao contrário do Proof-of-Work puro?',
    correctOption:
      'Porque chaves antigas de validadores que já sacaram seu stake podem assinar uma cadeia alternativa histórica a custo quase zero (Long-Range Attack), indistinguível sem um checkpoint recente.',
    distractors: [
      'Porque Proof-of-Stake não utiliza funções hash resistentes a colisões para encadear cabeçalhos.',
      'Porque validadores PoS não conseguem verificar assinaturas digitais sem consultar um oráculo central.',
      'Porque blocos PoS não possuem timestamp nem número de slot em seus cabeçalhos.',
      'Porque a regra da cadeia mais pesada exige que todos os nós rodem o mesmo cliente de execução.',
    ],
  },
  {
    id: 'bc-das-erasure-coding',
    category: 'blockchain',
    prompt:
      'Como o Data Availability Sampling (DAS) permite que nós leves verifiquem a disponibilidade de dados de um bloco sem baixá-lo por inteiro?',
    correctOption:
      'Estendendo os dados com Reed–Solomon erasure coding (ex.: 2D) e compromissos KZG, de modo que ocultar qualquer parte exige reter uma fração grande do bloco, detectada por poucas amostras aleatórias.',
    distractors: [
      'Confiando em uma assinatura multisig de 3 validadores eleitos por Proof-of-Work.',
      'Comprimindo o bloco inteiro com gzip até caber em um único pacote UDP de 1 KB.',
      'Armazenando os dados apenas na mempool de nós arquivadores durante 7 dias.',
      'Substituindo todas as transações por provas de fraude otimistas geradas pelo próprio proponente.',
    ],
  },
  {
    id: 'bc-optimistic-vs-zk',
    category: 'blockchain',
    prompt:
      'Qual é a diferença arquitetural central entre Optimistic Rollups e ZK-Rollups na validação de transições de estado na camada base (L1)?',
    correctOption:
      'Optimistic Rollups assumem validade até que uma prova de fraude (ex.: jogo de bisseção) conteste o estado dentro de uma janela; ZK-Rollups exigem prova criptográfica de validade antes de aceitar o novo estado.',
    distractors: [
      'Optimistic Rollups não publicam dados de transação na L1, enquanto ZK-Rollups sempre publicam tudo off-chain.',
      'ZK-Rollups dispensam qualquer disponibilidade de dados na L1 por usarem provas sucintas.',
      'Optimistic Rollups garantem finalidade instantânea na L1, mas exigem trusted setup por circuito.',
      'ZK-Rollups só funcionam em redes com consenso Proof-of-Work na camada base.',
    ],
  },
  {
    id: 'bc-ghost-fork-choice',
    category: 'blockchain',
    prompt:
      'Qual vantagem a regra de escolha de fork GHOST / LMD-GHOST tem sobre a regra clássica da cadeia mais longa (Nakamoto)?',
    correctOption:
      'Considera o peso acumulado de toda a subárvore (incluindo blocos tios ou atestações recentes), mantendo alta segurança mesmo com intervalos curtos entre blocos e maior taxa de forks.',
    distractors: [
      'Elimina completamente a possibilidade de reorganizações de 1 bloco em redes assíncronas.',
      'Permite finalidade determinística sem nenhum mecanismo de votação BFT.',
      'Reduz o tamanho do cabeçalho do bloco removendo o hash do bloco pai.',
      'Substitui a verificação de transações por amostragem aleatória de assinaturas.',
    ],
  },
  {
    id: 'bc-nothing-at-stake',
    category: 'blockchain',
    prompt:
      'No problema clássico de "Nothing-at-Stake" em Proof-of-Stake ingênuo, qual é o incentivo perverso que surge durante um fork e como protocolos modernos o neutralizam?',
    correctOption:
      'Um validador racional assinaria todos os forks simultaneamente sem custo computacional extra; protocolos modernos neutralizam isso com slashing criptoeconômico de votos conflitantes.',
    distractors: [
      'Validadores queimam toda a sua participação ao votar no fork errado; a solução é remover qualquer penalidade.',
      'Mineradores migram poder de hash entre moedas; a solução é aumentar a dificuldade do SHA-256.',
      'Usuários reenviam a mesma transação sem taxa; a solução é usar nonces aleatórios em vez de sequenciais.',
      'Nós leves aceitam blocos sem cabeçalho; a solução é exigir provas SPV de 6 confirmações.',
    ],
  },
  {
    id: 'bc-pbs-mev',
    category: 'blockchain',
    prompt:
      'Qual é o principal objetivo da Separação Proponente–Construtor (PBS — Proposer-Builder Separation) no contexto de MEV?',
    correctOption:
      'Mitigar a centralização do conjunto de validadores ao separar o mercado especializado de construção/ordenação de blocos da função leve de propor e atestar blocos.',
    distractors: [
      'Eliminar completamente qualquer arbitragem entre DEXs tornando todas as transações criptografadas por padrão.',
      'Substituir o limite de gás por bloco por leilões de prioridade fora da EVM.',
      'Impedir que validadores solo recebam taxas de prioridade ou recompensas de consenso.',
      'Aumentar a latência entre slots para eliminar blocos órfãos na rede P2P.',
    ],
  },
  {
    id: 'bc-verkle-trees',
    category: 'blockchain',
    prompt:
      'Por que Verkle Trees reduzem drasticamente o tamanho das provas de estado (stateless clients) em comparação com Merkle Patricia Tries?',
    correctOption:
      'Porque usam compromissos vetoriais (ex.: KZG/IPA) com fator de ramificação alto, permitindo provar a abertura de um filho sem incluir todos os hashes irmãos em cada nível do caminho.',
    distractors: [
      'Porque armazenam o estado apenas em memória volátil e descartam chaves inativas após 1 época.',
      'Porque substituem funções hash por compressão LZ4 sobre chaves sequenciais.',
      'Porque possuem profundidade fixa igual a 1 independentemente do número de contas.',
      'Porque exigem que cada bloco inclua uma cópia completa da árvore de estado anterior.',
    ],
  },

  // --- Criptografia Moderna & ZK (10) ---
  {
    id: 'cr-ecdsa-nonce-reuse',
    category: 'cryptography',
    prompt:
      'No ECDSA, o que acontece se o mesmo nonce efêmero k for reutilizado para assinar duas mensagens diferentes com hashes z₁ ≠ z₂ usando a mesma chave privada d?',
    correctOption:
      'As duas assinaturas compartilham r, permitindo recuperar k = (z₁ − z₂)(s₁ − s₂)⁻¹ mod n e, em seguida, extrair diretamente a chave privada d = r⁻¹(s₁·k − z₁) mod n.',
    distractors: [
      'Apenas a segunda assinatura se torna inválida na verificação, sem vazar informação sobre d.',
      'O atacante só consegue forjar assinaturas para mensagens com o mesmo comprimento de z₁.',
      'A chave privada só vaza se o atacante também conhecer o algoritmo de hash usado para gerar z₁.',
      'O risco existe apenas em curvas de Edwards (EdDSA), pois o ECDSA usa r independente de k.',
    ],
  },
  {
    id: 'cr-zk-simulator',
    category: 'cryptography',
    prompt:
      'Na definição formal de Zero-Knowledge, como se prova matematicamente que uma prova interativa não vaza nenhuma informação sobre o witness além da veracidade do enunciado?',
    correctOption:
      'Demonstrando a existência de um Simulador eficiente que, sem acesso ao witness, produz transcrições com distribuição indistinguível das transcrições reais com o provador honesto.',
    distractors: [
      'Mostrando que o tamanho da prova é estritamente menor que o tamanho do witness em bits.',
      'Comprovando que o verificador executa em tempo polinomial logarítmico no número de portas do circuito.',
      'Garantindo que o provador usa uma função hash SHA-256 sobre todas as mensagens enviadas.',
      'Provando que existe um Extrator de Conhecimento capaz de recuperar o witness a partir de uma única prova.',
    ],
  },
  {
    id: 'cr-knowledge-soundness',
    category: 'cryptography',
    prompt:
      'Qual é a diferença entre Soundness comum e Knowledge Soundness (Argument of Knowledge) em sistemas como zk-SNARKs?',
    correctOption:
      'Knowledge Soundness exige a existência de um Extrator capaz de recuperar um witness válido de qualquer provador que convença o verificador com probabilidade não-desprezível.',
    distractors: [
      'Knowledge Soundness significa que o verificador aprende o witness ao final da verificação.',
      'Soundness comum só se aplica a provas interativas, enquanto Knowledge Soundness exige Fiat–Shamir.',
      'Knowledge Soundness garante segurança incondicional mesmo contra provadores com poder computacional ilimitado.',
      'Soundness comum impede reutilização de provas (replay), enquanto Knowledge Soundness impede maleabilidade.',
    ],
  },
  {
    id: 'cr-fiat-shamir-frozen-heart',
    category: 'cryptography',
    prompt:
      'Na transformada de Fiat–Shamir (protocolo public-coin → não-interativo), qual erro clássico de implementação origina a vulnerabilidade "Frozen Heart"?',
    correctOption:
      'Omitir inputs públicos ou compromissos iniciais da transcrição passada ao hash que gera o desafio, permitindo que um atacante escolha o desafio favorável e forje provas falsas.',
    distractors: [
      'Usar SHA-3 em vez de Poseidon dentro de um circuito aritmético sobre campos primos.',
      'Não aplicar padding PKCS#7 antes de calcular o desafio do protocolo Sigma.',
      'Escolher um campo finito de característica prima maior que 256 bits.',
      'Executar o verificador em paralelo para múltiplas provas independentes.',
    ],
  },
  {
    id: 'cr-trusted-setup-comparison',
    category: 'cryptography',
    prompt:
      'Comparando requisitos de setup entre Groth16, PLONK (com KZG) e zk-STARKs (com FRI), qual afirmação está correta?',
    correctOption:
      'Groth16 exige trusted setup específico por circuito; PLONK+KZG usa setup universal/atualizável; zk-STARKs são transparentes (sem trusted setup) e baseados em hashes.',
    distractors: [
      'Todos os três exigem trusted setup específico por circuito para manter provas sucintas.',
      'Groth16 é pós-quântico e transparente, enquanto STARKs exigem cerimônia Powers of Tau.',
      'PLONK+KZG não precisa de nenhum parâmetro estruturado de referência (SRS), mas gera provas maiores que STARKs.',
      'Groth16 e STARKs dependem ambos de pareamentos bilineares sobre curvas elípticas.',
    ],
  },
  {
    id: 'cr-length-extension',
    category: 'cryptography',
    prompt:
      'Por que H(chave || mensagem) é vulnerável a ataques de Length Extension no SHA-256, mas não no SHA-3 (Keccak)?',
    correctOption:
      'SHA-256 usa Merkle–Damgård e expõe todo o estado interno no digest final; SHA-3 usa construção Sponge cuja capacidade (capacity) permanece oculta fora da saída.',
    distractors: [
      'SHA-256 tem saída de 256 bits enquanto SHA-3 sempre gera saídas de 1024 bits.',
      'SHA-256 não aplica padding de comprimento no bloco final, ao contrário do SHA-3.',
      'SHA-3 usa criptografia assimétrica interna com chave pública derivada do IV.',
      'SHA-256 é vulnerável apenas quando a mensagem é mais curta que 64 bytes.',
    ],
  },
  {
    id: 'cr-kzg-divisibility',
    category: 'cryptography',
    prompt:
      'Nos compromissos polinomiais KZG, qual propriedade algébrica permite provar em tamanho O(1) que f(z) = y?',
    correctOption:
      'f(z) = y se e somente se (X − z) divide o polinômio (f(X) − y), cujo quociente q(X) é comprometido e checado via equação de pareamento bilinear.',
    distractors: [
      'A transformada rápida de Fourier (FFT) comprime todos os coeficientes de f(X) em um único escalar sem pareamentos.',
      'O verificador avalia f(z) diretamente em texto claro usando a árvore de Merkle dos coeficientes.',
      'Qualquer polinômio de grau d possui exatamente uma raiz módulo p que identifica y.',
      'A prova envia d/2 pontos aleatórios e verifica interpolação de Lagrange em tempo O(1).',
    ],
  },
  {
    id: 'cr-ind-cca2',
    category: 'cryptography',
    prompt:
      'Por que o RSA "livro-texto" (c = m^e mod n, sem padding probabilístico como OAEP) falha já na noção de segurança IND-CPA?',
    correctOption:
      'Porque é determinístico: dado o texto cifrado c de uma de duas mensagens escolhidas m₀ ou m₁, o atacante pode simplesmente cifrar m₀ com a chave pública e comparar com c.',
    distractors: [
      'Porque a exponenciação modular é invertível em tempo polinomial sem conhecer p e q.',
      'Porque o expoente público e = 65537 vaza diretamente os bits menos significativos de m.',
      'Porque RSA não suporta mensagens menores que o módulo n.',
      'Porque IND-CPA exige que o algoritmo de cifragem seja resistente a computadores quânticos.',
    ],
  },
  {
    id: 'cr-shor-vs-grover',
    category: 'cryptography',
    prompt:
      'Qual é o impacto assimétrico dos algoritmos quânticos de Shor e Grover sobre a criptografia atual?',
    correctOption:
      'Shor quebra RSA/ECDSA/DH em tempo polinomial (fatoração e logaritmo discreto); Grover oferece apenas ganho quadrático em busca, mitigado dobrando o tamanho de chave simétrica/hash.',
    distractors: [
      'Ambos quebram tanto AES-256 quanto RSA-2048 em tempo polinomial.',
      'Grover quebra ECDSA em tempo polinomial, enquanto Shor apenas reduz pela metade a entropia do SHA-256.',
      'Shor exige aumento de 2× no tamanho da chave RSA para restaurar segurança assintótica.',
      'Nenhum dos dois afeta curvas elípticas, apenas fatoração de inteiros compostos.',
    ],
  },
  {
    id: 'cr-commitment-impossibility',
    category: 'cryptography',
    prompt:
      'Sobre um esquema de compromisso criptográfico (Commitment Scheme), qual relação entre as propriedades Hiding e Binding é um teorema fundamental?',
    correctOption:
      'É impossível atingir simultaneamente Perfect (incondicional) Hiding e Perfect (incondicional) Binding; ao menos uma delas deve ser computacional.',
    distractors: [
      'Compromissos de Pedersen atingem simultaneamente Perfect Hiding e Perfect Binding sob DDH.',
      'Hiding impede o remetente de alterar o valor após o commit; Binding oculta o valor antes do reveal.',
      'Qualquer função hash determinística sem nonce (sal) fornece Perfect Hiding para valores de domínio pequeno.',
      'Binding só pode ser garantido se o esquema for interativo em pelo menos 3 rodadas.',
    ],
  },
];

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pickOne<T>(rng: () => number, items: readonly T[]): T {
  const index = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[index]!;
}

function shuffleWithRng<T>(rng: () => number, items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function modInverse(a: number, m: number): number {
  let t = 0;
  let newT = 1;
  let r = m;
  let newR = mod(a, m);

  while (newR !== 0) {
    const q = Math.floor(r / newR);
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  if (r !== 1) {
    throw new Error(`No modular inverse for ${a} mod ${m}`);
  }
  return mod(t, m);
}

export function modPow(base: number, exp: number, modulus: number): number {
  let result = 1;
  let b = mod(base, modulus);
  let e = exp;
  while (e > 0) {
    if (e % 2 === 1) {
      result = (result * b) % modulus;
    }
    e = Math.floor(e / 2);
    b = (b * b) % modulus;
  }
  return result;
}

export function generateIntegralExponentialChallenge(rng: () => number): ActiveChallenge {
  const a = randInt(rng, 1, 3);
  const b = randInt(rng, 1, 5);
  const n = randInt(rng, 2, 5);
  // ∫ (a x^2 + b x) e^x dx = (a x^2 + (b - 2a) x + (2a - b)) e^x
  // I = [a n^2 + (b - 2a) n + (2a - b)] e^n - (2a - b) = A e^n + B
  const A = a * n * n + (b - 2 * a) * n + (2 * a - b);
  const aTerm = a === 1 ? 'x²' : `${a}x²`;
  const bTerm = b === 1 ? 'x' : `${b}x`;

  return {
    id: `calc-exp-${a}-${b}-${n}`,
    kind: 'numeric',
    category: 'calculus',
    prompt: `Resolva por partes: I = ∫[0 até ${n}] (${aTerm} + ${bTerm}) · eˣ dx. Escrevendo o resultado exato na forma I = A·e^${n} + B (com A e B inteiros), qual é o valor de A?`,
    hint: 'Aplique integração por partes duas vezes (ou método tabular) e avalie nos limites 0 e n.',
    expectedAnswer: String(A),
  };
}

export function generateIntegralLogChallenge(rng: () => number): ActiveChallenge {
  const c = randInt(rng, 1, 4);
  const m = randInt(rng, 1, 3);
  const k = randInt(rng, 2, 4);
  // ∫[1..e^k] c x^m ln(x) dx = [c((m+1)k - 1) e^((m+1)k) + c] / (m+1)^2
  const A = c * ((m + 1) * k - 1);
  const B = c;
  const answer = A - B;
  const cPrefix = c === 1 ? '' : `${c}`;
  const xPow = m === 1 ? 'x' : `x^${m}`;

  return {
    id: `calc-log-${c}-${m}-${k}`,
    kind: 'numeric',
    category: 'calculus',
    prompt: `Resolva por partes: I = ∫[1 até e^${k}] ${cPrefix}${xPow}·ln(x) dx. Escrevendo na forma I = (A·e^${(m + 1) * k} + B) / ${(m + 1) * (m + 1)}, qual é o valor inteiro exato de A − B?`,
    hint: 'Use u = ln(x) e dv = c·xᵐ dx.',
    expectedAnswer: String(answer),
  };
}

export function generateIntegralTrigChallenge(rng: () => number): ActiveChallenge {
  const c = randInt(rng, 1, 5);
  const k = randInt(rng, 2, 5);
  // ∫[0..π] c x^2 cos(k x) dx = c · (2π (-1)^k) / k^2 => A = 2 c (-1)^k
  const sign = k % 2 === 0 ? 1 : -1;
  const A = 2 * c * sign;
  const cPrefix = c === 1 ? '' : `${c}`;

  return {
    id: `calc-trig-${c}-${k}`,
    kind: 'numeric',
    category: 'calculus',
    prompt: `Resolva por partes: I = ∫[0 até π] ${cPrefix}x²·cos(${k}x) dx. Escrevendo o resultado na forma I = (A·π) / ${k * k}, qual é o valor inteiro exato de A (incluindo o sinal)?`,
    hint: 'Lembre-se de que sin(kπ) = 0 e cos(kπ) = (−1)^k para k inteiro.',
    expectedAnswer: String(A),
  };
}

export function generateRsaPrivateKeyChallenge(rng: () => number): ActiveChallenge {
  const primes = [11, 13, 17, 19, 23];
  const p = pickOne(rng, primes);
  const qCandidates = primes.filter((x) => x !== p);
  const q = pickOne(rng, qCandidates);
  const phi = (p - 1) * (q - 1);
  const eCandidates = [5, 7, 11, 13, 17, 19, 23].filter((e) => e < phi && gcd(e, phi) === 1);
  const e = pickOne(rng, eCandidates);
  const d = modInverse(e, phi);

  return {
    id: `crypto-rsa-${p}-${q}-${e}`,
    kind: 'numeric',
    category: 'cryptography',
    prompt: `Em um sistema RSA com primos p = ${p}, q = ${q} e expoente público e = ${e}, calcule o expoente privado único d ∈ (1, φ(n)) tal que e·d ≡ 1 (mod φ(n)).`,
    hint: 'Calcule φ(n) = (p−1)(q−1) e use o Algoritmo de Euclides Estendido.',
    expectedAnswer: String(d),
  };
}

const VALID_ECC_CASES: ReadonlyArray<{ p: number; a: number; b: number; x: number; y: number }> = [
  { p: 17, a: 2, b: 2, x: 5, y: 1 },
  { p: 17, a: 2, b: 2, x: 6, y: 3 },
  { p: 17, a: 2, b: 2, x: 10, y: 6 },
  { p: 19, a: 1, b: 6, x: 2, y: 4 },
  { p: 23, a: 1, b: 1, x: 0, y: 1 },
  { p: 23, a: 1, b: 1, x: 6, y: 4 },
  { p: 29, a: 4, b: 20, x: 1, y: 5 },
  { p: 29, a: 4, b: 20, x: 4, y: 19 },
];

export function generateEccPointDoublingChallenge(rng: () => number): ActiveChallenge {
  const c = pickOne(rng, VALID_ECC_CASES);
  const num = mod(3 * c.x * c.x + c.a, c.p);
  const denInv = modInverse(2 * c.y, c.p);
  const lambda = mod(num * denInv, c.p);
  const x3 = mod(lambda * lambda - 2 * c.x, c.p);

  return {
    id: `crypto-ecc-${c.p}-${c.x}-${c.y}`,
    kind: 'numeric',
    category: 'cryptography',
    prompt: `Na curva elíptica E: y² ≡ x³ + ${c.a}x + ${c.b} (mod ${c.p}), dado o ponto P = (${c.x}, ${c.y}) ∈ E, calcule a coordenada x₃ ∈ [0, ${c.p - 1}] do ponto dobro 2P.`,
    hint: 'λ ≡ (3x₁² + a)·(2y₁)⁻¹ (mod p) e x₃ ≡ λ² − 2x₁ (mod p).',
    expectedAnswer: String(x3),
  };
}

export function generateShamirLagrangeChallenge(rng: () => number): ActiveChallenge {
  const primes = [17, 19, 23, 29];
  const p = pickOne(rng, primes);
  const secret = randInt(rng, 2, p - 2);
  const c1 = randInt(rng, 1, p - 1);
  const c2 = randInt(rng, 1, p - 1);

  const evalPoly = (x: number): number => mod(secret + c1 * x + c2 * x * x, p);
  const y1 = evalPoly(1);
  const y2 = evalPoly(2);
  const y3 = evalPoly(3);

  return {
    id: `crypto-shamir-${p}-${y1}-${y2}-${y3}`,
    kind: 'numeric',
    category: 'cryptography',
    prompt: `Em um esquema Shamir Secret Sharing (limiar 3-de-n) sobre 𝔽_${p}, um polinômio f(x) de grau 2 produz as shares (1, ${y1}), (2, ${y2}) e (3, ${y3}). Recupere o segredo f(0) ∈ [0, ${p - 1}].`,
    hint: 'Use interpolação de Lagrange em x = 0: f(0) ≡ 3y₁ − 3y₂ + y₃ (mod p).',
    expectedAnswer: String(secret),
  };
}

export function generateFermatModExpChallenge(rng: () => number): ActiveChallenge {
  const primes = [17, 19, 23, 29, 31];
  const p = pickOne(rng, primes);
  const a = randInt(rng, 3, p - 2);
  const exp = randInt(rng, 500, 3999);
  const answer = modPow(a, exp, p);

  return {
    id: `crypto-fermat-${a}-${exp}-${p}`,
    kind: 'numeric',
    category: 'cryptography',
    prompt: `Usando o Pequeno Teorema de Fermat, calcule o resto exato de ${a}^${exp} mod ${p}.`,
    hint: `Como ${p} é primo, a^(${p - 1}) ≡ 1 (mod ${p}); reduza o expoente módulo ${p - 1}.`,
    expectedAnswer: String(answer),
  };
}

export function generateConceptualChallenge(
  rng: () => number = Math.random,
  excludeIds: readonly string[] = [],
  avoidCategory: ChallengeCategory | null = null,
): ActiveChallenge {
  const excluded = new Set(excludeIds);
  let pool = CONCEPTUAL_QUESTIONS.filter(
    (q) => !excluded.has(q.id) && (avoidCategory === null || q.category !== avoidCategory),
  );
  if (pool.length === 0) {
    pool = CONCEPTUAL_QUESTIONS.filter((q) => !excluded.has(q.id));
  }
  if (pool.length === 0) {
    pool = [...CONCEPTUAL_QUESTIONS];
  }

  const picked = pickOne(rng, pool);
  const options = shuffleWithRng(rng, [picked.correctOption, ...picked.distractors]);
  const correctIndex = options.indexOf(picked.correctOption);

  return {
    id: picked.id,
    kind: 'choice',
    category: picked.category,
    prompt: picked.prompt,
    options,
    expectedAnswer: String(correctIndex),
  };
}

export function generateNumericChallenge(rng: () => number = Math.random): ActiveChallenge {
  const generators = [
    generateIntegralExponentialChallenge,
    generateIntegralLogChallenge,
    generateIntegralTrigChallenge,
    generateRsaPrivateKeyChallenge,
    generateEccPointDoublingChallenge,
    generateShamirLagrangeChallenge,
    generateFermatModExpChallenge,
  ];
  return pickOne(rng, generators)(rng);
}

/**
 * Generates a challenge for the requested unlock step:
 * - Step 0: always a hard conceptual question (Formal Verification, Blockchain, or Cryptography).
 * - Step 1: 70% conceptual (different category from Step 0) / 30% procedural math/crypto calculation.
 */
export function generateStepChallenge(
  stepIndex: number,
  rng: () => number = Math.random,
  excludeIds: readonly string[] = [],
  avoidCategory: ChallengeCategory | null = null,
): ActiveChallenge {
  if (stepIndex === 0) {
    return generateConceptualChallenge(rng, excludeIds, avoidCategory);
  }
  if (rng() < 0.3) {
    return generateNumericChallenge(rng);
  }
  return generateConceptualChallenge(rng, excludeIds, avoidCategory);
}

export function verifyChallengeAnswer(challenge: ActiveChallenge, rawAnswer: string): boolean {
  const cleaned = rawAnswer.trim();
  if (cleaned.length === 0) {
    return false;
  }
  if (challenge.kind === 'choice') {
    return cleaned === challenge.expectedAnswer;
  }
  // Numeric: normalize optional leading '+' or whitespace around sign.
  const normalized = cleaned.replace(/\s+/g, '').replace(/^\+/, '');
  if (!/^-?\d+$/.test(normalized)) {
    return false;
  }
  return String(Number(normalized)) === challenge.expectedAnswer;
}
