# Project memory

## Product intent & audience

- **Song** (antes "NeonWave"): reprodutor de música web interativo com visualizador de áudio em tempo real (React + Vite + Tailwind + lucide-react).
- Público: usuários que tocam arquivos locais (MP3/WAV/OGG) e querem reação visual imediata, sem configuração.
- Diferenciais: faixa demo sintetizada via Web Audio API ("Neon Pulse", ~1 min) sempre disponível (não persistida); leitura de metadados ID3 no navegador sem servidor.

## Brand personality & voice

- Minimalista, limpo e sofisticado, inspirado no Apple Music em dark mode (origem da estética, agora com temas alternativos).
- UI em português; microcopy direto ("Adicionar Músicas").
- Assinatura discreta "Feito por Miguel" no rodapé da barra lateral.

## Visual design & UX direction

- 4 temas via variáveis CSS (fundo, textos, superfícies, botões, visualizador): **Escuro** (padrão, grafite `#0a0a0c`), **Claro** (fundo claro, textos grafite), **Verde** (verde-floresta escuro dessaturado, textos verde-claro quase branco, detalhes verde musgo — sem neon), **Roxo** (roxo fechado, textos lilás-claro, detalhes roxo suave).
- Seletor de tema: botão discreto com bolinhas de cor ao lado dos modos do visualizador; menu com amostras, nomes e check no ativo.
- Superfícies translúcidas sutis, cantos arredondados, amplo espaçamento — sem neon exagerado nem bordas chamativas. Componentes usam variáveis de tema, não classes fixas escuras.
- Visualizador (Barras, Círculo, Partículas) em Canvas lê a cor do tema; estado idle com anéis suaves.
- Play = botão sólido do tema; barra de progresso fina; botões de avanço preenchidos (estilo Apple Music).
- Capa do álbum em destaque; sem capa: card escuro minimalista com ícone musical e nome do arquivo.
- Fundo desfocado colorido pela paleta da capa atual.
- Playlist na barra lateral (painel inferior em mobile); drag & drop; faixas removíveis; espaço = play/pause.

## Decisions, constraints & rationale

- Tema escolhido persistido em **localStorage** e aplicado no elemento raiz antes da primeira pintura (sem flash da cor antiga); independente da playlist/IndexedDB.
- Playlist e arquivos persistidos via **IndexedDB** (Blobs + metadados: título, artista, álbum, capa); restaurada ao recarregar; remover exclui do IndexedDB.
- Faixa demo "Neon Pulse" não persistida (OfflineAudioContext, sem assets externos).
- Metadados ID3 lidos no navegador; fallback para nome do arquivo; capa salva só quando existe.
- AudioContext criado/retomado só após interação do usuário (autoplay policy); AnalyserNode em Canvas (bug de raio negativo em telas pequenas corrigido).
- Cuidado com erros de CSS: escrever utilitários Tailwind (ex. `backdrop-blur-xl`) como classes, não como propriedades CSS puras — já causou falha de build.
- Stack restrita ao template (JSX, Tailwind, lucide-react, alias `@/`), conforme instruções globais de `.bolt/prompt`.

## Open questions & assumptions

- Storage quota do navegador para blobs de áudio grandes não validada com bibliotecas grandes.
- Formatos além de MP3/WAV/OGG não explorados; teclas adicionais além de espaço não implementadas nem solicitadas.
- Persistência de estado de reprodução (faixa atual/volume) entre sessões não solicitada.
- Transições entre temas devem ser validadas no preview pelo usuário (assim como áudio/visualizador, não testáveis diretamente).