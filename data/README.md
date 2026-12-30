# Base de disciplinas do DCC

`data/catalog.json` é gerado por `python3 build.py` a partir dos textos em `sources/`
(PDFs oficiais convertidos com `pdftotext -layout`; URLs no campo `sources` do JSON).
Conferência: `python3 test_build.py`.

- `courses[].versions[].minSemesters`: mínimo de semestres para integralização, o único declarado pelos textos oficiais do currículo (fontes que se contradizem param o `build.py`); fica `null` quando nenhum declara, como em `computacao`. O quadro sempre mostra do 1º período até o mínimo e só deixa excluir períodos depois dele. Com `null`, qualquer um pode ser excluído, menos o único que sobra de agora em diante.
- `courses[].versions[].maxSemesters`: limite máximo de semestres para integralização, lido dos textos oficiais; fica `null` se um curso futuro não tiver limite publicado.
- `courses[].versions[].minSemesterHours` e `maxSemesterHours`: carga por período em horas (1 crédito = 15 h), copiada à mão do regulamento de cada curso e válida para todos os currículos dele. `semesterHoursSource` aponta a fonte em `sources`. Ciência de Dados usa o relatório curricular de 2026, porque o regulamento não foi encontrado. O relatório do currículo 2019 de Ciência da Computação diz 195 a 360; vale o regulamento (210 a 480), mais novo.
- `courses[].versions[].internshipSemesterHours`: máximo no período com estágio obrigatório (Engenharia de Computação). `hoursExemptGroups`: grupos fora da conta de carga por período (atividades complementares em Matemática Computacional).
- `courses[].versions[].pathways[]`: curso, versão curricular e percurso, com `groups` e `subjects`.
- `groups[].kind`: `list` (tem disciplinas), `free` (livre escolha) ou `container` (soma outros grupos; não contar duas vezes).
- `courses[].versions[].startUnknown`: o documento publicado não diz a partir de quando a versão vale nem para quem. A revisão do plano avisa quem a escolhe, a Consulta a marca como "(novo)", e o padrão continua sendo a versão com `current`.
- `period`: preenchido só nas obrigatórias.
- `prerequisites: null` significa **desconhecido**; `[]` significa que não há. `prerequisitesHint` traz o pré-requisito em outro curso ou versão, só como referência.
- `offers`: semestres em que o DCC listou a disciplina, de 2021/2 a 2026/1. Vazio não quer dizer que não é ofertada: outros departamentos não estão na lista.
- `topicTitles`: temas já ofertados nas disciplinas de tópicos.
- `generalCore`: matérias de outros cursos que costumam ser feitas como Núcleo Geral, das mais procuradas para as demais. Vêm de `sources/general-core.json`, copiado à mão, com a fonte do código e da carga em cada linha. Se um currículo da base já traz a matéria, vale o que ele diz.

## Limites conhecidos

- Computação e Sistemas 2024: as obrigatórias foram transcritas da grade em imagem (`sources/manual-grades.json`). Falta a carga de parte das optativas e o pré-requisito oficial de todas elas.
- Nessas duas versões, os subgrupos das optativas foram deduzidos do nome, conforme a descrição do projeto pedagógico. A faixa de optativas de Sistemas foi calculada a partir da carga total.
- Computação e Sistemas 2026: obrigatórias transcritas das grades em imagem dos projetos pedagógicos de outubro de 2026, e tronco comum da tabela do projeto dele. `sources/ppc-*-2026.txt` guarda só os trechos usados. `DCCXXX` (Orientação Profissional e de Carreira) é como os documentos escrevem a matéria, que ainda não tem código.
- As optativas de 2026 vêm só com o nome; o código é o da mesma matéria no projeto de 2024. Três têm o nome um pouco diferente ou não tinham ficha (`DCC077`, `DCC085`, `ICE164`), e Introdução à Ciência dos Dados passou de `DCC212` para `DCC051`, como na tabela do tronco comum. A base não trata as duas como equivalentes.
- Em Sistemas 2026, Administração TGA fica no 1º período e Introdução à Economia no 2º, ao contrário da tabela do tronco comum. A grade também pede `DCC216` antes de `DCC024`, e a tabela não. Cada currículo segue o próprio documento. A faixa de optativas foi calculada a partir da carga total; o projeto limita as Optativas Gerais do segundo percurso a 390 h.
- Matemática Computacional 2025: `DCC082`, `DCC083`, `DCC084`, `DCC089` e `DCC097` constam na oferta de 2025/1 para MC (`CC / MC / SI`), mas não nos PDFs de maio de 2025; foram incluídas nos três percursos no grupo "Optativas Gerais" (`32`, `27` e `23`), deduzido por ser a única lista de optativas do percurso, com `period: null` e `prerequisites: null`.
- CC e SI 2024: `DCC077` (Introdução à Computação Visual) consta na lista de optativas dos dois PPCs sem ficha com código; foi incluída nos dois percursos de cada curso em `OP`, com `prerequisites: null`. Em SI 2024, nove optativas aparecem só pelo nome no PPC, sem código em nenhuma fonte nossa, e ficam fora da base: Análise Financeira; Gerência de Comunicação Mercadológica; Gestão Competitividade e Produtividade; Mercado Internacional; Mudança Organizacional; Planejamento e Controle da Produção; Análise de Custos; Desenvolvimento de Recursos Humanos; Gerência de Produtos, Distribuição, Preços.
- `generalCore` não é uma lista oficial nem completa, e estar nela não garante vaga nem que a matéria conta para o curso. Das Formações Transversais, só entraram as que apareceram em 2026/1 e 2026/2. As de tópicos mudam de tema a cada semestre, por isso ficam com o nome geral. A página da EEFFTO não tem data, e a Ciências Sociais está trocando os códigos `SOA`.
- Ofertas de 2026/2 e 2027/1 não foram encontradas no site do DCC.

## Outros arquivos

- `data/profiles.json`: as sete áreas de interesse usadas pela recomendação.
- `data/fit.json`: notas inteiras de 1 a 10 por matéria e por tema mais recente de tópicos em cada área (área omitida vale 0).
- `data/examples/recommendation.json`: resposta ilustrativa no formato `Result` (`shared/types.ts`), com matérias reais do catálogo, usada no desenvolvimento das telas.
- `data/base.json`: matérias de base (obrigatórias do 1º ao 3º período do currículo atual) exibidas primeiro em "Adicionar matéria".
