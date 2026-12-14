# Restaurar o BMConect anterior à importação

1. Na raiz do site, substitua index-nHueL97l-split.js e bmtime.mjs pelos arquivos deste pacote.
2. Publique essa revisão e recarregue a página. O atalho de importação antiga não aparecerá mais.
3. Se a atualização anterior chegou a publicar bm-history-catalog.mjs, remova esse arquivo da versão publicada para retirar o catálogo estático. O módulo bm-history-import.mjs também pode ser retirado após a atualização. Mantenha jszip.min-DHighnLN.js, pois outros recursos do site usam essa dependência.

Os arquivos neste pacote são da revisão local BMConect-inicio-atualizado, anterior às duas opções de importação. Esse procedimento não grava, altera ou exclui cadastros no Firebase.
