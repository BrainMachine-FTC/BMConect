# BrainConnect no GitHub Pages

## Publicar o site

1. Descompacte o ZIP. Envie os arquivos extraídos para a raiz do repositório no GitHub. O arquivo `index.html` deve aparecer na tela inicial do repositório. Envie todos os arquivos, inclusive `.nojekyll` se o seu gerenciador mostrar arquivos ocultos.
2. No GitHub, abra **Settings → Pages**. Em **Source**, selecione **Deploy from a branch**. Escolha a branch **main** e **/(root)**. Clique em **Save**.
3. Copie o endereço que aparecer em **Pages**. No Firebase **Authentication → Settings → Authorized domains**, adicione só o domínio desse endereço, como `seu-usuario.github.io`, sem `https://` e sem `/brainconnect`.

[Documentação do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Login com Google no Firebase](https://firebase.google.com/docs/auth/web/google-signin)

## Configurar equipes e aprovar membros

1. Abra [Cloud Firestore](https://console.firebase.google.com/project/bmconect-19ee8/firestore) no projeto `bmconect-19ee8`. O app usa o banco **(default)**, em modo **Firestore Native**. Na aba **Regras**, substitua o conteúdo pelas regras novas de **Firestore-regras-v3.txt**, entregues separadamente, e publique.
2. No BrainConnect, o líder escolhe **Entrar com Google** e depois **Criar conta de líder**, digita o nome da equipe e clica em **Criar equipe**. No painel inicial, copia o **ID da equipe**.
3. O integrante escolhe **Entrar com Google**, depois **Criar conta de membro**, informa o **ID da equipe** e clica em **Solicitar acesso**. O líder acompanha os pedidos no painel inicial, em **Solicitações de entrada**, e clica em **Aprovar** ou **Recusar**. Quando aprovado, o integrante entra automaticamente se estiver na tela de espera.
4. Se a pessoa já usa o Google nesse navegador, pode selecionar **Entrar com Google**. O BrainConnect consulta a inscrição da conta e abre o painel, o cadastro ou a tela de solicitação conforme o status.

O painel do líder pode liberar membros da própria equipe. Cada conta Google fica vinculada a uma equipe por vez. Em **Membros → Contas da equipe → Permissões**, o líder pode desmarcar qualquer aba para um membro aprovado, inclusive **Marketing** ou **Financeiro**. O acesso some da navegação, e as regras bloqueiam os dados da aba. O **Início** fica disponível para todos. O feed de atividades fica reservado ao líder, pois pode citar dados de outras abas. Cada pessoa acessa suas próprias conversas.

### Cadastros já feitos no Firebase na versão anterior

Se já havia dados no Firebase antes da versão com equipes, o administrador do projeto pode vinculá-los a uma única equipe existente:

1. Crie no site a equipe que vai receber esses dados e copie o ID, antes de começar a cadastrar nela novos registros.
2. Em **Firestore → Dados → teams**, abra o documento cujo ID é o ID da equipe. Adicione o campo **legacy**, tipo **boolean**, com valor **true** somente nessa equipe. Depois, recarregue o site.
3. Compartilhe o ID com os usuários anteriores e aprove seus pedidos pelo painel. Os arquivos anteriores ficam acessíveis para essa equipe após publicar as novas regras do Storage.

O campo usa os cadastros que já estavam na raiz do Firestore. Convém configurá-lo antes de incluir novos cadastros, porque o painel passa a usar a área anterior. Solicitações antigas de `team_access` não concedem acesso à nova versão.

## Dock e tema

No computador, as abas seguem o padrão horizontal do BMCoder. O botão de recolher alterna entre ícones e nomes. O botão de busca abre os módulos pelo nome. No celular, toque em **Mais** para ver a lista completa. Para alterar a aparência e a cor, use **Personalizar tema** no menu, ou **Conta → Personalizar tema** no celular. **Restaurar padrão** volta ao claro com destaque azul. A preferência fica no navegador usado.

## Ativar fotos, vídeos e documentos no Storage

1. Abra [Storage](https://console.firebase.google.com/project/bmconect-19ee8/storage) e ative o bucket padrão `bmconect-19ee8.firebasestorage.app`, caso ainda esteja desativado. A criação e o uso do bucket podem exigir o plano Blaze.
2. Na aba **Regras** do **Storage**, cole a nova versão de **Storage-regras-v3.txt**, entregue separadamente, e publique. Se o Console pedir autorização para o Storage consultar o Firestore, conceda a permissão.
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

