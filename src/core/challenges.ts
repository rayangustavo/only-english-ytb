import type { ActiveChallenge, ChallengeCategory } from './types';

export interface ConceptualQuestion {
  id: string;
  category: ChallengeCategory;
  prompt: string;
  correctOption: string;
  distractors: readonly [string, string, string, string];
}

export const CATEGORY_LABELS: Record<ChallengeCategory, string> = {
  formal_verification: 'Verificação Formal',
  blockchain: 'Blockchain & Consenso',
  cryptography: 'Criptografia',
};

export const CONCEPTUAL_QUESTIONS: readonly ConceptualQuestion[] = [
  // --- Verificação Formal (20) ---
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
  {
    id: 'fv-goedel-incompleteness',
    category: 'formal_verification',
    prompt:
      'O que garante o Primeiro Teorema da Incompletude de Gödel sobre sistemas formais efetivamente axiomatizáveis e consistentes capazes de expressar a aritmética básica?',
    correctOption:
      'Existe ao menos uma sentença verdadeira no modelo padrão dos números naturais que não é provável nem refutável dentro do sistema formal.',
    distractors: [
      'Todo sistema formal consistente é incapaz de provar qualquer propriedade sobre números primos.',
      'A lógica proposicional clássica é incompleta e admite tautologias sem derivação finita.',
      'Qualquer sistema formal inconsistente não consegue derivar contradições sobre a aritmética.',
      'Adicionar um número finito de novos axiomas elimina permanentemente a incompletude da aritmética de Peano.',
    ],
  },
  {
    id: 'fv-bmc-vs-k-induction',
    category: 'formal_verification',
    prompt:
      'Qual a diferença fundamental entre Bounded Model Checking (BMC) puro e verificação por k-indução para invariantes de segurança?',
    correctOption:
      'BMC puro busca contraexemplos até profundidade k sem provar ausência global de falhas, enquanto k-indução acrescenta um passo indutivo sobre k transições para provar o invariante em traços infinitos.',
    distractors: [
      'BMC prova propriedades de liveness arbitrárias, enquanto k-indução só funciona para máquinas sem ciclos.',
      'k-indução substitui o solver SAT/SMT por enumeração explícita de todos os estados alcançáveis.',
      'BMC é completo para qualquer sistema infinito com k = 1, dispensando limiar de completude.',
      'k-indução dispensa caso base e verifica apenas o passo de indução a partir de estados arbitrários.',
    ],
  },
  {
    id: 'fv-separation-logic-frame',
    category: 'formal_verification',
    prompt:
      'Na Lógica de Separação (Reynolds / O’Hearn), qual é a função da Regra do Frame ({P} C {Q} ⇒ {P * R} C {Q * R}) para raciocínio modular sobre ponteiros?',
    correctOption:
      'Permite preservar asserções sobre regiões disjuntas da memória (R) que não são tocadas pelo comando C, garantindo raciocínio local sem reanalisar o heap inteiro.',
    distractors: [
      'Permite que dois ponteiros distintos compartilhem o mesmo endereço de memória sem aliasing.',
      'Converte qualquer programa concorrente com locks em um programa sequencial equivalente.',
      'Elimina a necessidade de invariantes de laço ao verificar listas ligadas e árvores.',
      'Garante que o coletor de lixo libere automaticamente toda região descrita por R.',
    ],
  },
  {
    id: 'fv-cegar-spurious',
    category: 'formal_verification',
    prompt:
      'No ciclo CEGAR (Counterexample-Guided Abstraction Refinement), o que acontece quando um contraexemplo encontrado no modelo abstrato se revela espúrio no sistema concreto?',
    correctOption:
      'O algoritmo refina a abstração adicionando novos predicados (por exemplo, via interpolação de Craig) de modo a eliminar o traço espúrio na próxima iteração.',
    distractors: [
      'O verificador encerra imediatamente declarando o sistema concreto provadamente seguro.',
      'O modelo concreto é simplificado removendo as transições que divergiram do modelo abstrato.',
      'O contraexemplo espúrio é reportado como bug real porque abstrações conservadoras nunca geram falsos positivos.',
      'A abstração é descartada permanentemente em favor de testes aleatórios (fuzzing).',
    ],
  },
  {
    id: 'fv-buchi-omega',
    category: 'formal_verification',
    prompt:
      'Na abordagem baseada em autômatos para model checking de LTL (M ⊨ φ), como a satisfação da fórmula é reduzida a um problema de grafos?',
    correctOption:
      'Constrói-se um autômato de Büchi para a negação ¬φ, faz-se o produto síncrono com M e verifica-se se não existe caminho infinito aceitante (vazio de L(M × A_¬φ)).',
    distractors: [
      'Constrói-se um autômato finito determinístico para φ e verifica-se se todos os estados finais são alcançáveis em 1 passo.',
      'Converte-se M em uma gramática livre de contexto e testa-se equivalência de linguagens finitas.',
      'Verifica-se se o autômato de Büchi de φ não possui nenhum ciclo no grafo de estados.',
      'Simula-se M por um número fixo de passos igual ao número de subfórmulas de φ.',
    ],
  },
  {
    id: 'fv-pdr-ic3',
    category: 'formal_verification',
    prompt:
      'Qual inovação central torna o algoritmo IC3 / PDR (Property Directed Reachability) eficiente para provar invariantes em sistemas de estados grandes?',
    correctOption:
      'Mantém uma sequência incremental de sobre-aproximações indutivas relativas por frame e bloqueia estados ruins de trás para frente usando consultas SAT locais de um passo, sem desenrolar toda a relação de transição.',
    distractors: [
      'Constrói explicitamente o BDD exato de todo o conjunto de estados alcançáveis antes de checar a propriedade.',
      'Desenrola a relação de transição até o diâmetro completo do sistema em uma única fórmula SAT gigante.',
      'Substitui lógica booleana por simulação probabilística de Monte Carlo sobre traços finitos.',
      'Exige que o usuário forneça manualmente um invariante indutivo já fortalecido antes da execução.',
    ],
  },
  {
    id: 'fv-coinductive-productivity',
    category: 'formal_verification',
    prompt:
      'Em assistentes de prova com tipos coindutivos (como streams infinitos), qual condição substitui o decrescimento estrutural exigido na recursão sobre tipos indutivos?',
    correctOption:
      'Produtividade (guardedness): chamadas corecursivas devem estar protegidas sob construtores para garantir que cada elemento subsequente seja produzido em tempo finito.',
    distractors: [
      'Normalização fraca: toda expressão coindutiva deve reduzir completamente a um valor finito antes da avaliação.',
      'Linearidade estrita: cada variável do stream só pode ser lida exatamente uma vez.',
      'Finitude de domínio: o tipo dos elementos do stream precisa ser finito e enumerável.',
      'Comutatividade da função geradora sobre todos os pares de índices naturais.',
    ],
  },
  {
    id: 'fv-univalence-hott',
    category: 'formal_verification',
    prompt:
      'Na Teoria de Tipos Homotópica (HoTT), o que estabelece o Axioma da Univalência de Voevodsky?',
    correctOption:
      'Que o tipo de igualdades entre dois tipos (A = B) é equivalente ao tipo de equivalências entre eles (A ≃ B), permitindo transportar estruturas e provas ao longo de isomorfismos.',
    distractors: [
      'Que todo tipo habitado possui no máximo um único habitante (irrelevância de prova universal).',
      'Que o axioma da escolha clássica implica decidibilidade de igualdade em qualquer tipo de função.',
      'Que todos os tipos indutivos superiores colapsam em conjuntos discretos de nível homotópico 0.',
      'Que igualdade definicional e equivalência de funções são indistinguíveis sem qualquer axioma.',
    ],
  },
  {
    id: 'fv-presburger-vs-peano',
    category: 'formal_verification',
    prompt:
      'Qual contraste fundamental existe entre a Aritmética de Presburger e a Aritmética de Peano quanto à decidibilidade em verificação automatizada?',
    correctOption:
      'A Aritmética de Presburger (adição e ordem inteira, sem multiplicação irrestrita) é decidível, enquanto a Aritmética de Peano (com adição e multiplicação) é indecidível.',
    distractors: [
      'Ambas são decidíveis em tempo polinomial por eliminação de Fourier–Motzkin.',
      'A Aritmética de Peano é decidível graças ao princípio de indução; a de Presburger é indecidível.',
      'A Aritmética de Presburger inclui multiplicação entre variáveis livres, mas exclui negação lógica.',
      'Nenhuma teoria aritmética de primeira ordem com quantificadores sobre ℤ é decidível.',
    ],
  },
  {
    id: 'fv-tla-stuttering',
    category: 'formal_verification',
    prompt:
      'Em TLA+ (Temporal Logic of Actions), por que especificações de ações são escritas na forma [A]_v (isto é, A ∨ v’ = v), impondo invariância a stuttering?',
    correctOption:
      'Para viabilizar refinamento e composição modular: uma implementação com passos internos mais granulares que não alteram as variáveis observáveis v continua satisfazendo a especificação abstrata.',
    distractors: [
      'Para impedir que qualquer processo execute duas ações consecutivas sem trocar de estado.',
      'Porque o model checker TLC não consegue avaliar fórmulas que contenham o operador temporal □.',
      'Para forçar que toda especificação TLA+ seja livre de deadlocks automaticamente.',
      'Para garantir que todas as variáveis do sistema tenham domínios estritamente finitos.',
    ],
  },

  // --- Blockchain & Consenso (20) ---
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
  {
    id: 'bc-ebb-and-flow',
    category: 'blockchain',
    prompt:
      'Segundo o dilema de Disponibilidade vs. Finalidade (protocolos Ebb-and-Flow como Gasper), por que redes como o Ethereum combinam LMD-GHOST com Casper FFG em vez de usar apenas um único protocolo?',
    correctOption:
      'Nenhum protocolo único garante simultaneamente disponibilidade dinâmica (crescer com participação variável) e finalidade segura sob assincronia; combinar os dois fornece um prefixo finalizado seguro dentro de uma cadeia sempre disponível.',
    distractors: [
      'Porque LMD-GHOST só funciona com Proof-of-Work enquanto Casper FFG exige canais de pagamento off-chain.',
      'Porque Casper FFG produz novos blocos a cada 1 segundo e LMD-GHOST apenas audita transações antigas.',
      'Para permitir que menos de 1/3 dos validadores finalize checkpoints durante partições de rede.',
      'Porque validadores não conseguem assinar atestações e propor blocos usando o mesmo conjunto de chaves.',
    ],
  },
  {
    id: 'bc-hotstuff-linear',
    category: 'blockchain',
    prompt:
      'Como o consenso HotStuff reduz a complexidade de comunicação da troca de líder (view-change) para O(n) em comparação ao custo quadrático/cúbico do PBFT clássico?',
    correctOption:
      'Usando comunicação em estrela mediada pelo líder com assinaturas de limiar (Quorum Certificates de tamanho O(1)) e uma fase extra de commit que evita retransmitir provas O(n²) na troca de view.',
    distractors: [
      'Eliminando completamente o líder e usando inundação gossip ponto-a-ponto em cada etapa.',
      'Reduzindo o quórum mínimo de segurança de 2f + 1 para f + 1 validadores.',
      'Executando consenso apenas entre 3 validadores fixos escolhidos no bloco gênese.',
      'Trocando a hipótese de sincronia parcial por comunicação puramente assíncrona sem timeouts.',
    ],
  },
  {
    id: 'bc-selfish-mining',
    category: 'blockchain',
    prompt:
      'No ataque de Selfish Mining (Eyal & Sirer) em Proof-of-Work, como um minerador consegue obter receita desproporcional mesmo com menos de 50% do hashpower total?',
    correctOption:
      'Retendo blocos recém-minerados em uma ramificação privada e revelando-os estrategicamente para causar forks que desperdiçam trabalho dos mineradores honestos e aumentam sua fatia relativa após o ajuste de dificuldade.',
    distractors: [
      'Reescrevendo transações já confirmadas há centenas de blocos sem gastar energia computacional.',
      'Alterando diretamente a função SHA-256 para reduzir pela metade o alvo de dificuldade apenas para seus blocos.',
      'Bloqueando todas as transações da mempool para forçar taxas negativas aos demais mineradores.',
      'Forjando assinaturas ECDSA dos blocos honestos para redirecionar a recompensa coinbase.',
    ],
  },
  {
    id: 'bc-nakamoto-latency-security',
    category: 'blockchain',
    prompt:
      'Na análise formal do consenso Nakamoto com atraso de propagação Δ e taxa de blocos λ, qual consequência direta ocorre se o produto λ·Δ ficar alto demais?',
    correctOption:
      'Cresce a taxa de forks naturais (blocos órfãos), fragmentando o hashpower honesto e derrubando o limiar efetivo de tolerância a adversários bem abaixo de 50%.',
    distractors: [
      'A dificuldade de mineração cai a zero e todos os blocos passam a ser finalizados instantaneamente.',
      'O tamanho das provas de Merkle cresce exponencialmente em relação ao número de transações.',
      'O protocolo passa automaticamente a satisfazer segurança bizantina com 1/3 de falha em rede assíncrona.',
      'Apenas nós leves perdem sincronia, enquanto a segurança da cadeia mais longa entre mineradores não muda.',
    ],
  },
  {
    id: 'bc-eip4844-blobs',
    category: 'blockchain',
    prompt:
      'No EIP-4844 (Proto-Danksharding), por que blobs reduzem drasticamente o custo de disponibilidade de dados dos rollups em comparação com calldata tradicional?',
    correctOption:
      'Porque possuem um mercado de taxas independente, expõem apenas seus compromissos KZG (versioned hashes) à EVM e são podados pela camada de consenso após uma janela limitada (~18 dias), sem inflar o estado permanente.',
    distractors: [
      'Porque blobs nunca são propagados pela rede P2P e ficam armazenados apenas no servidor do sequenciador.',
      'Porque a EVM executa opcodes de blob com custo zero de gás e os mantém eternamente no storage trie.',
      'Porque blobs eliminam a necessidade de provas de fraude ou de validade nos rollups.',
      'Porque cada blob é validado apenas pelo proponente do bloco sem amostragem nem compromissos criptográficos.',
    ],
  },
  {
    id: 'bc-dls-partial-synchrony',
    category: 'blockchain',
    prompt:
      'Como o modelo de Sincronia Parcial (Dwork–Lynch–Stockmeyer, 1988) contorna a impossibilidade FLP no projeto de protocolos BFT práticos?',
    correctOption:
      'Assume um instante desconhecido GST após o qual mensagens entre nós honestos chegam em até Δ; protocolos preservam safety em todo momento (mesmo antes de GST) e garantem liveness após GST.',
    distractors: [
      'Assume que nenhuma falha bizantina ocorre antes do instante GST.',
      'Sacrifica safety durante assincronia para manter liveness constante a cada rodada.',
      'Exige relógios físicos perfeitamente sincronizados por GPS com erro zero entre todos os nós.',
      'Restringe o protocolo a tolerar apenas falhas de parada (crash) sem nós maliciosos.',
    ],
  },
  {
    id: 'bc-reentrancy-cei',
    category: 'blockchain',
    prompt:
      'Por que o padrão Checks-Effects-Interactions (CEI) mitiga vulnerabilidades clássicas de reentrância em contratos inteligentes na EVM?',
    correctOption:
      'Porque atualiza todas as variáveis de estado críticas (Effects) antes de transferir controle a contratos externos (Interactions), impedindo que uma chamada reentrante explore saldos ou estados desatualizados.',
    distractors: [
      'Porque proíbe que o contrato receba ETH via funções fallback ou receive.',
      'Porque executa chamadas externas em um bloco futuro após a confirmação do consenso.',
      'Porque substitui todas as chamadas CALL por DELEGATECALL com limite fixo de 2300 gás.',
      'Porque torna todas as funções de estado puramente imutáveis (view) durante a transação.',
    ],
  },
  {
    id: 'bc-utxo-vs-account',
    category: 'blockchain',
    prompt:
      'Qual diferença arquitetural central distingue o modelo UTXO (Bitcoin) do modelo de Contas (Ethereum) em termos de concorrência e proteção contra replay?',
    correctOption:
      'No modelo UTXO cada transação consome saídas únicas e explícitas (facilitando validação paralela e evitando replay naturalmente), enquanto o modelo de Contas muta estado global e exige nonces sequenciais por conta.',
    distractors: [
      'O modelo UTXO exige nonces globais estritamente ordenados por carteira, enquanto o modelo de Contas dispensa nonces.',
      'O modelo de Contas permite validação totalmente paralela de quaisquer duas transações sem detectar conflitos de estado.',
      'No modelo UTXO não é possível executar scripts condicionais nem multisig.',
      'O modelo UTXO armazena saldos acumulados por endereço em uma Merkle Patricia Trie mutável.',
    ],
  },
  {
    id: 'bc-eclipse-attack',
    category: 'blockchain',
    prompt:
      'O que caracteriza um Eclipse Attack na camada de rede P2P de uma blockchain e qual seu impacto principal sobre o nó vítima?',
    correctOption:
      'O atacante monopoliza todas as conexões de pares do nó vítima, isolando-o da rede honesta para alimentar uma visão manipulada da cadeia (viabilizando double-spend ou cooptação de seu poder de mineração).',
    distractors: [
      'O atacante descobre a chave privada do validador interceptando pacotes TLS não autenticados.',
      'O atacante inunda a mempool com transações válidas de alta taxa para paralisar todos os blocos globalmente.',
      'O atacante altera o código dos contratos inteligentes já implantados substituindo o bytecode na árvore de estado.',
      'O atacante explora colisões no hash Keccak-256 para gerar dois blocos diferentes com o mesmo cabeçalho.',
    ],
  },
  {
    id: 'bc-validium-vs-zkrollup',
    category: 'blockchain',
    prompt:
      'Em escalabilidade L2, qual é a principal diferença de suposição de confiança entre um ZK-Rollup e um Validium?',
    correctOption:
      'Ambos provam validade das transições via provas ZK na L1, mas o Validium mantém os dados de transação off-chain (ex.: em um comitê DAC), podendo impedir reconstrução de estado e saídas forçadas se os dados forem retidos.',
    distractors: [
      'O Validium usa provas de fraude otimistas de 7 dias, enquanto o ZK-Rollup usa provas de validade.',
      'O Validium permite que o operador falsifique saldos e roube fundos mesmo sem violar a soundness do circuito ZK.',
      'O ZK-Rollup não publica compromissos de estado na L1, ao contrário do Validium.',
      'O Validium oferece garantias de disponibilidade de dados estritamente mais fortes que a camada base L1.',
    ],
  },

  // --- Criptografia Moderna & ZK (20) ---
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
  {
    id: 'cr-aes-gcm-nonce-reuse',
    category: 'cryptography',
    prompt:
      'No modo autenticado AES-GCM, qual consequência catastrófica ocorre quando um mesmo nonce é reutilizado em duas mensagens cifradas sob a mesma chave?',
    correctOption:
      'Vaza o XOR dos dois plaintexts (fluxo CTR repetido) e permite recuperar a subchave de autenticação GHASH H resolvendo um polinômio em GF(2¹²⁸), habilitando forjamento arbitrário de tags (Forbidden Attack).',
    distractors: [
      'Apenas o primeiro bloco de 16 bytes fica legível; a autenticidade GHASH permanece totalmente intacta.',
      'A chave mestra AES de 256 bits é exposta diretamente no cabeçalho da tag de autenticação.',
      'A reutilização de nonce só compromete segurança se os dois plaintexts tiverem exatamente o mesmo comprimento.',
      'O modo GCM detecta automaticamente a colisão de nonce na decifragem e rotaciona a chave.',
    ],
  },
  {
    id: 'cr-dh-mitm',
    category: 'cryptography',
    prompt:
      'Por que o protocolo de troca de chaves Diffie–Hellman efêmero puro (sem assinaturas nem certificados) permanece vulnerável a Man-in-the-Middle mesmo em grupos onde DDH é intratável?',
    correctOption:
      'Porque não autentica a identidade das partes: um atacante ativo intercepta as chaves públicas e estabelece dois segredos DH independentes (um com cada lado), decifrando e re-cifrando o tráfego.',
    distractors: [
      'Porque o atacante resolve o logaritmo discreto em tempo linear observando gᵃ e gᵇ na rede.',
      'Porque o segredo compartilhado gᵃᵇ é transmitido em texto claro no terceiro pacote do handshake.',
      'Porque grupos multiplicativos primos sempre possuem subgrupos triviais que anulam gᵃᵇ.',
      'Porque DDH garante apenas integridade, mas não confidencialidade passiva contra eavesdroppers.',
    ],
  },
  {
    id: 'cr-bls-rogue-key',
    category: 'cryptography',
    prompt:
      'Em esquemas de assinaturas agregadas BLS, o que é o Rogue-Key Attack e como protocolos modernos o neutralizam?',
    correctOption:
      'Um atacante registra uma chave pública maliciosa calculada para cancelar a chave pública de uma vítima na agregação; neutraliza-se exigindo Proof of Possession (PoP) da chave secreta ou assinaturas ponderadas/distintas.',
    distractors: [
      'Um atacante reutiliza o nonce k de uma assinatura BLS para extrair a chave privada por álgebra linear.',
      'Um atacante quebra o pareamento bilinear escolhendo uma mensagem vazia de comprimento zero.',
      'Um atacante substitui a curva BLS12-381 por uma curva singular durante a verificação local.',
      'Previne-se apenas aumentando o tamanho do hash da mensagem de 256 para 512 bits.',
    ],
  },
  {
    id: 'cr-r1cs-vs-plonkish',
    category: 'cryptography',
    prompt:
      'Qual vantagem prática a aritmetização PLONKish (com custom gates e lookup arguments) oferece sobre R1CS tradicional em circuitos ZK?',
    correctOption:
      'Permite portas polinomiais customizadas e tabelas de consulta (lookups) que expressam operações não-algébricas (XOR, shifts, SHA-256, range checks) com muito menos restrições do que em R1CS puro.',
    distractors: [
      'Elimina a necessidade de qualquer compromisso polinomial, tornando todas as provas de tamanho zero.',
      'Dispensa completamente a geração de witness pelo provador durante a criação da prova.',
      'Converte qualquer circuito NP-completo em uma única porta linear sem multiplicações.',
      'Garante resistência pós-quântica automática mesmo quando combinada com compromissos KZG.',
    ],
  },
  {
    id: 'cr-fri-low-degree',
    category: 'cryptography',
    prompt:
      'Em sistemas zk-STARK, qual propriedade o protocolo FRI (Fast Reed–Solomon IOP of Proximity) verifica eficientemente?',
    correctOption:
      'Verifica em tempo e tamanho de prova polilogarítmico que uma função comprometida via árvores de Merkle está próxima (em distância de Hamming) de um polinômio de grau baixo < d, por dobramento aleatório recursivo.',
    distractors: [
      'Verifica igualdade de emparelhamentos bilineares sobre curvas elípticas sem usar funções hash.',
      'Fatora polinômios de grau arbitrário sobre ℤ em fatores irredutíveis em tempo constante.',
      'Garante que o witness possui exatamente metade dos bits iguais a zero.',
      'Substitui a árvore de Merkle por criptografia RSA homomórfica na verificação das consultas.',
    ],
  },
  {
    id: 'cr-padding-oracle-cbc',
    category: 'cryptography',
    prompt:
      'Como um ataque de Padding Oracle consegue decifrar blocos em AES-CBC (PKCS#7) sem conhecer a chave secreta?',
    correctOption:
      'Modificando bytes do bloco cifrado anterior Cᵢ₋₁ e observando se o servidor distingue erro de padding de outros erros, o atacante deduz o estado intermediário e recupera o plaintext Pᵢ byte a byte.',
    distractors: [
      'Invertendo diretamente a S-box do AES quando o último byte do texto claro é igual a 0x01.',
      'Forçando o servidor a reutilizar o mesmo vetor de inicialização (IV) para revelar a chave AES.',
      'Explorando colisões de hash no modo CBC-MAC para obter a tabela de expansão de chave.',
      'Medindo apenas o tamanho total em bytes da resposta HTTP sem alterar nenhum bloco cifrado.',
    ],
  },
  {
    id: 'cr-random-oracle-model',
    category: 'cryptography',
    prompt:
      'O que é o Random Oracle Model (ROM) em provas de segurança criptográfica e qual sua limitação teórica clássica (Canetti–Goldreich–Halevi)?',
    correctOption:
      'Modela funções hash como um oráculo verdadeiramente aleatório ideal; sua limitação é existirem esquemas provadamente seguros no ROM que se tornam inseguros sob qualquer instanciação concreta por uma função hash real.',
    distractors: [
      'É um gerador físico de entropia quântica; sua limitação é exigir sincronização de relógio por satélite.',
      'Garante que toda prova válida no ROM implica automaticamente segurança incondicional no modelo padrão.',
      'Aplica-se exclusivamente a cifras de fluxo simétricas e não pode modelar a transformada de Fiat–Shamir.',
      'Prova que SHA-256 é indistingível de uma permutação aleatória contra adversários com tempo infinito.',
    ],
  },
  {
    id: 'cr-lwe-post-quantum',
    category: 'cryptography',
    prompt:
      'Por que problemas baseados em reticulados como LWE / Module-LWE (ML-KEM, ML-DSA) são a base principal da criptografia pós-quântica padronizada?',
    correctOption:
      'Admitem reduções de segurança de pior caso para problemas geométricos difíceis em reticulados (como GapSVP/SIVP), para os quais não se conhece algoritmo quântico polinomial (Shor não se aplica).',
    distractors: [
      'Porque dependem da fatoração de inteiros compostos com módulos maiores que 4096 bits.',
      'Porque oferecem segurança incondicional (information-theoretic) independente do poder computacional do atacante.',
      'Porque reduzem o tamanho das chaves públicas e assinaturas para menos de 32 bytes.',
      'Porque o algoritmo de Grover não oferece nenhum tipo de aceleração sobre problemas em reticulados.',
    ],
  },
  {
    id: 'cr-constant-time-side-channel',
    category: 'cryptography',
    prompt:
      'Por que implementações criptográficas seguras evitam desvios condicionais (if) e acessos a tabelas em memória indexados por dados secretos?',
    correctOption:
      'Porque variações de tempo de execução, predição de desvios e acessos a linhas de cache L1 vazam bits da chave secreta por canais laterais, exigindo execução em tempo constante (constant-time).',
    distractors: [
      'Porque compiladores modernos proíbem instruções condicionais dentro de funções marcadas como inline.',
      'Porque desvios condicionais alteram matematicamente o resultado da aritmética modular.',
      'Porque acessos a tabelas em memória são vulneráveis exclusivamente em arquiteturas de 32 bits.',
      'Porque código em tempo constante reduz pela metade o número de rodadas necessárias do AES.',
    ],
  },
  {
    id: 'cr-merkle-second-preimage',
    category: 'cryptography',
    prompt:
      'Em uma Árvore de Merkle ingênua que aplica a mesma função hash a folhas e nós internos sem separação de domínio, qual vulnerabilidade estrutural pode ocorrer?',
    correctOption:
      'Um ataque de segunda pré-imagem (second-preimage): a concatenação de dois hashes filhos de um nó interno pode ser apresentada como dados de uma folha com a mesma raiz; mitiga-se com prefixos distintos (ex.: 0x00 folha, 0x01 nó interno).',
    distractors: [
      'Qualquer folha consegue alterar a raiz de Merkle sem recomputar os hashes até o topo.',
      'A árvore perde deterministicamente a capacidade de provar inclusão de folhas em índices ímpares.',
      'O atacante recupera a chave privada do autor da árvore a partir de dois caminhos de inclusão.',
      'O comprimento das provas de inclusão passa de O(log n) para O(n²).',
    ],
  },
];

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
    category: picked.category,
    prompt: picked.prompt,
    options,
    expectedAnswer: String(correctIndex),
  };
}

export function generateStepChallenge(
  _stepIndex: number,
  rng: () => number = Math.random,
  excludeIds: readonly string[] = [],
  avoidCategory: ChallengeCategory | null = null,
): ActiveChallenge {
  return generateConceptualChallenge(rng, excludeIds, avoidCategory);
}

export function verifyChallengeAnswer(challenge: ActiveChallenge, rawAnswer: string): boolean {
  const cleaned = rawAnswer.trim();
  if (cleaned.length === 0) {
    return false;
  }
  return cleaned === challenge.expectedAnswer;
}
