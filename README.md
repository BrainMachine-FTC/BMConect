# BrainConnect no GitHub Pages

## Publicar o site

1. Descompacte o ZIP. Envie os arquivos extraídos para a raiz do repositório no GitHub. O arquivo `index.html` deve aparecer na tela inicial do repositório. Envie todos os arquivos, inclusive `.nojekyll` se o seu gerenciador mostrar arquivos ocultos.
2. No GitHub, abra **Settings → Pages**. Em **Source**, selecione **Deploy from a branch**. Escolha a branch **main** e **/(root)**. Clique em **Save**.
3. Copie o endereço que aparecer em **Pages**. No Firebase **Authentication → Settings → Authorized domains**, adicione só o domínio desse endereço, como `seu-usuario.github.io`, sem `https://` e sem `/brainconnect`.

[Documentação do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Login com Google no Firebase](https://firebase.google.com/docs/auth/web/google-signin)

## Configurar equipes e aprovar membros

1. Abra [Cloud Firestore](https://console.firebase.google.com/project/bmconect-19ee8/firestore) no projeto `bmconect-19ee8`. O app usa o banco **(default)**, em modo **Firestore Native**. Na aba **Regras**, substitua o conteúdo pelas regras novas de **Firestore-regras-v33.txt**, entregues separadamente, e publique.
2. No BrainConnect, o líder escolhe **Criar conta de líder**, digita o nome da equipe, clica em **Escolher conta Google**, seleciona o e-mail e confirma em **Criar equipe**. No painel inicial, copia o **ID da equipe**.
3. O integrante escolhe **Criar conta de membro**, informa o **ID da equipe**, seleciona a conta na janela do Google e clica em **Solicitar acesso**. O líder acompanha os pedidos no painel inicial, em **Solicitações de entrada**, e clica em **Aprovar** ou **Recusar**. Quando aprovado, o integrante entra automaticamente se estiver na tela de espera.
4. Se a pessoa já usa o Google nesse navegador, pode selecionar **Entrar com Google**. O BrainConnect consulta a inscrição da conta e abre o painel, o cadastro ou a tela de solicitação conforme o status.

O painel do líder pode liberar membros da própria equipe. Cada conta Google fica vinculada a uma equipe por vez. Em **Membros → Contas da equipe → Permissões**, o líder pode desmarcar qualquer aba para um membro aprovado, inclusive **Marketing** ou **Financeiro**. O acesso some da navegação, e as regras bloqueiam os dados da aba. O **Início** fica disponível para todos. O feed de atividades fica reservado ao líder, pois pode citar dados de outras abas. Cada pessoa acessa suas próprias conversas.

### Cadastros já feitos no Firebase na versão anterior

Se já havia dados no Firebase antes da versão com equipes, o administrador do projeto pode vinculá-los a uma única equipe existente:

1. Crie no site a equipe que vai receber esses dados e copie o ID, antes de começar a cadastrar nela novos registros.
2. Em **Firestore → Dados → teams**, abra o documento cujo ID é o ID da equipe. Adicione o campo **legacy**, tipo **boolean**, com valor **true** somente nessa equipe. Depois, recarregue o site.
3. Compartilhe o ID com os usuários anteriores e aprove seus pedidos pelo painel. Os arquivos anteriores ficam acessíveis para essa equipe após publicar as novas regras do Storage.

O campo usa os cadastros que já estavam na raiz do Firestore. Convém configurá-lo antes de incluir novos cadastros, porque o painel passa a usar a área anterior. Solicitações antigas de `team_access` não concedem acesso à nova versão.

## CAD, ponto e perfis

- Em **Robôs**, anexe um arquivo STEP de até 20 MB e preencha a descrição. Depois de salvar, abra **Visualizar CAD 3D** para girar e ampliar o modelo. O visualizador roda no navegador com WebGL e mantém o arquivo original.
- Em **Ponto**, a liderança pode excluir registros encerrados na lista detalhada ou apagar um ponto aberto na seção **Pontos abertos**. Ao apagar um ponto aberto, o integrante pode registrar uma nova entrada.
- Em **Membros → Editar meu perfil**, cada conta da equipe pode alterar nome, foto e banner. A liderança pode consultar o perfil dos integrantes em **Contas da equipe**.
- Em **Membros → Contas da equipe → Dar instrução**, a líder escreve o aviso e define um prazo em horas e minutos, de 1 minuto a 7 dias. O prazo começa ao exibir o aviso para a pessoa. O aviso aparece em destaque e pode ser reaberto até expirar.

O visualizador usa Three.js (MIT) e os arquivos WebAssembly e JavaScript de occt-import-js. Consulte os avisos de licença incluídos no pacote.

## Treinamento de precisão · Brain TLX

Em **Treinamentos → Abrir treinamento de precisão**, registre a avaliação do piloto após executar a mesma tarefa com diferentes configurações de controle. A ferramenta mantém os 12 critérios do Brain TLX fornecido e calcula as médias de carga de trabalho e de controle.

Em **Comparar**, selecione duas condições salvas ou carregue dois CSVs compatíveis com o Brain TLX. As avaliações ficam no navegador para a conta e equipe que as registraram. Use **Baixar CSV** para guardar ou compartilhar os resultados.

## Ponto de entrada e saída

Abra **Ponto** e clique em **Bater entrada** ao começar. Ao terminar, clique em **Bater saída**. O horário fica registrado pelo Firebase. Cada conta da equipe consegue abrir apenas um período por vez.

A liderança pode usar **Horas trabalhadas pela equipe** para ver o total e o gráfico diário. Selecione as datas e, se precisar, um integrante. Os totais incluem apenas períodos encerrados e respeitam as datas selecionadas no horário local do navegador.

A aba **Ponto** segue as permissões de **Membros → Contas da equipe → Permissões**. Cada integrante consulta os próprios registros, e a liderança consulta os registros da equipe.

## Dock e tema

A dock fica na esquerda. Ela abre com ícones e nomes no computador e começa recolhida no celular. O botão no topo alterna entre as duas formas. Use **Buscar no menu** ou Ctrl+K para localizar módulos. Em **Personalizar tema**, altere o modo e a cor de destaque ou use **Restaurar padrão**.

## Acesso temporário para visitantes

1. No Firebase, abra **Authentication → Método de login** e habilite **E-mail/senha** junto com o Google. O app usa esse provedor para autenticar o ID e a senha que você gera. O visitante digita o ID e a senha na tela **Entrar como visitante**.
2. Entre como líder e abra **Visitantes**. Digite o nome, informe o prazo em dias e horas, selecione as abas e clique em **Gerar ID e senha**. Copie a senha na confirmação e entregue as credenciais ao visitante por um canal privado.
3. O prazo começa na emissão, vai de 1 hora a 30 dias e é aplicado pelas regras do Firestore. Para encerrar antes do prazo, abra **Visitantes → Acessos criados → Revogar acesso**.

Visitantes têm acesso de leitura às abas escolhidas. Anexos privados do Storage, criação, edição, exclusão, BrainIA e a administração da equipe ficam reservados às contas da equipe. A expiração encerra o acesso no BrainConnect. A identidade técnica associada ao ID pode continuar listada no Firebase Authentication.

[Configurar E-mail/senha no Firebase](https://firebase.google.com/docs/auth/web/password-auth)

## Ativar fotos, vídeos e documentos no Storage

1. Abra [Storage](https://console.firebase.google.com/project/bmconect-19ee8/storage) e ative o bucket padrão `bmconect-19ee8.firebasestorage.app`, caso ainda esteja desativado. A criação e o uso do bucket podem exigir o plano Blaze.
2. Na aba **Regras** do **Storage**, cole a nova versão de **Storage-regras-v8.txt**, entregue separadamente, e publique. Se o Console pedir autorização para o Storage consultar o Firestore, conceda a permissão.
3. Para que o navegador possa baixar os arquivos privados, abra o bucket no **Google Cloud Console → Configuração → Compartilhamento de recursos entre origens (CORS)**. Adicione a origem do site, por exemplo `https://seu-usuario.github.io`, sem o caminho do repositório, método `GET`, cabeçalhos `Authorization`, `Content-Type`, `Range`, `X-Firebase-Storage-Version` e `X-Firebase-AppCheck`, e duração de 3600 segundos. Também é possível editar a origem em `cors-storage.json` e aplicar o arquivo pelo Google Cloud Shell:

   ```sh
   gcloud storage buckets update gs://bmconect-19ee8.firebasestorage.app --cors-file=cors-storage.json
   ```

   Se o bucket já tiver outras origens em uso, preserve-as na configuração. Em seguida, teste um envio e um download no site.

[Downloads do Storage](https://firebase.google.com/docs/storage/web/download-files) · [Configurar CORS no Google Cloud](https://docs.cloud.google.com/storage/docs/using-cors)

## Ativar o BrainIA (opcional)

O chat e o resumo automático usam Firebase AI Logic. O restante do app funciona sem esse serviço.

1. No projeto, configure **Firebase AI Logic** com **Gemini Developer API** pelo Console ou com `npx -y firebase-tools@latest init ailogic` em uma pasta associada ao projeto Firebase.
2. No **App Check**, registre o app web com **reCAPTCHA Enterprise**, habilite a exigência para **Firebase AI Logic** e autorize o domínio do GitHub Pages na chave do reCAPTCHA.
3. Edite `brainia-config.js` no repositório. Em `model`, coloque o identificador publicado de um modelo Gemini compatível com pesquisa Google, contexto de URLs e PDF. Em `appCheckSiteKey`, coloque a **chave pública de site** do reCAPTCHA Enterprise. Salve o arquivo e aguarde a republicação.

Para consultar um recorte do banco, marque a opção de enviar uma amostra dos dados à IA no chat. O histórico salva o texto da conversa e os nomes dos anexos.

[Configurar Firebase AI Logic](https://firebase.google.com/docs/ai-logic/get-started?platform=web) · [Modelos compatíveis](https://firebase.google.com/docs/ai-logic/models) · [App Check com reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)

## Registros do Lovable

A exportação fornecida contém o código e os esquemas SQL. Para levar registros anteriores, exporte as tabelas do Supabase/Lovable e os objetos do bucket antigo. A transferência deve preservar os IDs dos registros referenciados (por exemplo, prêmios ligados a membros), reescrever as referências dos anexos para o Storage do Firebase e vincular conversas antigas aos novos UIDs.



## Nosso encurtador

A liderança pode cadastrar links sociais, projetos e downloads, escolher ícones, ordenar cartões e publicar ou ocultar cada item. O catálogo público usa o mesmo Firebase e deve ser publicado em outro repositório do GitHub Pages. O README do ZIP público explica como vincular o arquivo site-config.js à equipe e configurar a URL final para copiar endereços curtos.

## BMScout

Na barra lateral, abra **BMScout**, ao lado de **Torneios**. Pesquise pelo nome ou número da equipe, ou filtre eventos por região e data. O número 17728 abre o perfil da BrainMachine. Na temporada 2025, o evento BRCMP tem partidas e classificações do campeonato brasileiro. Use **Recordes** para consultar os rankings por temporada, com filtro opcional de região.

O acesso à aba acompanha a permissão **Torneios**. As consultas públicas do FTCScout são feitas pelo navegador, sem chave de API ou alterações no Firebase. Ligas, avatares e avanço usam a API beta documentada pelo FTCScout e dependem da disponibilidade e do acesso a esse serviço.

Fontes: [FTCScout](https://ftcscout.org/) e [documentação REST beta](https://ftcscout.mmathijs.nl/api/rest).

## FTC Quest e exclusão de links

Publique as regras da v10 em **Firestore Database → Regras** e **Storage → Regras** do projeto **bmconect-19ee8**. Atualize a raiz do repositório do BMConnect com o conteúdo do ZIP. O site público consulta o catálogo no mesmo projeto e recebe as exclusões sem precisar de novo pacote.

Em **Treinamentos → FTC Quest**, o membro pode estudar as lições, consultar os guias e registrar tentativas com a conta que já usa no BMConnect. A líder pode usar **Criar desafio** para publicar de uma a dez perguntas com quatro alternativas cada. Em **Desempenho dos membros**, selecione a pessoa e o desafio para acompanhar a evolução, ver o aproveitamento e conferir o histórico.

O ZIP antigo fornece o conteúdo das lições. O progresso armazenado anteriormente no Firebase do FTC Quest não está no ZIP e não foi importado. Os desafios são atividades de estudo com feedback e as respostas ficam disponíveis ao aplicativo cliente. A pontuação serve ao acompanhamento pedagógico da equipe.

Em **Nosso encurtador**, use a lixeira ao lado de um cartão e confirme a exclusão. A operação desativa o endereço curto e remove o cartão do site público. Para cartões de download, o aplicativo também solicita a remoção do arquivo vinculado.

## Blog da equipe

Use as regras v11 do Firestore e Storage com os dois sites. No BMConnect, a líder abre **Blog da equipe** para criar, editar, publicar e excluir posts e moderar comentários. Use **Copiar configuração** para vincular o pacote público, publicado em outro repositório. As instruções de GitHub Pages, domínio autorizado e CORS estão no README do pacote do blog.

