# BrainConnect no GitHub Pages

## Publicar o site

1. Descompacte o ZIP. Envie os arquivos extraídos para a raiz do repositório no GitHub. O arquivo `index.html` deve aparecer na tela inicial do repositório. Envie todos os arquivos, inclusive `.nojekyll` se o seu gerenciador mostrar arquivos ocultos.
2. No GitHub, abra **Settings → Pages**. Em **Source**, selecione **Deploy from a branch**. Escolha a branch **main** e **/(root)**. Clique em **Save**.
3. Copie o endereço que aparecer em **Pages**. No Firebase **Authentication → Settings → Authorized domains**, adicione só o domínio desse endereço, como `seu-usuario.github.io`, sem `https://` e sem `/brainconnect`.

[Documentação do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Login com Google no Firebase](https://firebase.google.com/docs/auth/web/google-signin)

## Ativar o banco e autorizar a equipe

O site aponta para o projeto Firebase `bmconect-19ee8`.

1. Abra [Cloud Firestore](https://console.firebase.google.com/project/bmconect-19ee8/firestore). Se precisar criá-lo, use o banco **(default)**, em modo **Firestore Native** com acesso pelas regras. Na aba **Regras**, cole o conteúdo de **Firestore-regras.txt**, entregue separadamente, e publique.
2. Abra o site e entre com sua conta Google. Na tela de liberação, copie o **UID**. No console, também é possível encontrá-lo em **Authentication → Users**.
3. Em **Firestore Database → Dados**, crie a coleção `team_access`. Crie um documento cujo ID seja o UID copiado e inclua um campo **active**, do tipo **boolean**, com valor **true**.
4. Volte ao site e clique em **Verificar novamente**. Para autorizar outra pessoa, repita a etapa do documento com o UID dela. Para revogar o acesso, altere **active** para **false**.

Cada integrante autorizado pode consultar e editar os cadastros compartilhados, inclusive as finanças. Cada pessoa acessa só as próprias conversas. Faça uma verificação com uma conta autorizada e uma sem autorização antes de compartilhar o endereço.

## Ativar fotos, vídeos e documentos no Storage

1. Abra [Storage](https://console.firebase.google.com/project/bmconect-19ee8/storage) e ative o bucket padrão `bmconect-19ee8.firebasestorage.app`, caso ainda esteja desativado. A criação e o uso do bucket podem exigir o plano Blaze.
2. Na aba **Regras** do **Storage**, cole **Storage-regras.txt**, entregue separadamente, e publique. Se o Console pedir autorização para o Storage consultar o Firestore, conceda a permissão.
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
