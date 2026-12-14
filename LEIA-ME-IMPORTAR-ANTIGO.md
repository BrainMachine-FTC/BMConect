# BMConect — Importar antigo

Atualização para a revisão local BMConect-inicio-atualizado. Os arquivos deste
pacote precisam estar na raiz do site junto com os arquivos já publicados.
Substitua o index-nHueL97l-split.js e bm-history-import.mjs pelas versões do
pacote e adicione bm-history-catalog.mjs. O pacote inclui a dependência JSZip
usada pela opção de importar outros arquivos.

## Importar com o líder

1. Atualize o site e recarregue a página.
2. Entre na equipe de destino como líder. Abra Configurações → Importar antigo.
3. Confira os 6 robôs, 7 torneios e 4 vídeos e clique em Importar antigo para
   [equipe]. O catálogo já vem preenchido. Nenhum arquivo precisa ser escolhido.
4. Confira a confirmação do Firebase e o relatório de fotos pendentes.

Os nomes, descrições, datas, locais, resultados e links vêm do pacote antigo.
O ano de calendário dos robôs aparece em Ano da temporada. A identificação
original impede que reexecutar a mesma importação duplique os cadastros. Os
campos já editados em registros existentes são preservados.

## Fotos

O catálogo de origem referencia 25 fotos, mas não inclui os arquivos.
A origem antiga usava Supabase Storage. As referências antigas, isoladamente,
não permitem recuperar os arquivos do Firebase do BMConect.

Quando tiver a exportação do Supabase, abra o mesmo painel e selecione as
imagens originais ou um ZIP de fotos em Fotos do armazenamento antigo. Os
nomes dos arquivos são os que aparecem em Ver nomes das fotos pendentes.
Confirme novamente para anexar as fotos aos mesmos cadastros.

## Publicação

O catálogo vem em um arquivo estático desta atualização. Se o site ou o
repositório for público, esse arquivo poderá ser lido por quem tiver acesso
aos arquivos do site. A gravação no banco pelo painel exige uma conta de
líder da equipe. As regras atuais do Firebase foram mantidas.
