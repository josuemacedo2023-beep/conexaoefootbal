# Arena eFootball

## 1. Firebase (grátis, plano Spark)
1. Entre em console.firebase.google.com e crie um projeto.
2. Authentication > Começar > Google > Ativar.
3. Firestore Database > Criar banco (modo produção).
4. Na aba Regras, apague tudo, cole o conteúdo de firestore.rules e publique.
5. Configurações do projeto > Seus apps > ícone Web (</>). Copie os valores para config.js.

## 2. GitHub Pages
1. Crie um repositório público no github.com.
2. Add file > Upload files: envie index.html, app.js, torneio.js e config.js.
3. Settings > Pages > Deploy from a branch > main / (root) > Save.
4. No Firebase: Authentication > Configurações > Domínios autorizados > adicione SEUUSUARIO.github.io

## 3. Virar administrador
1. Abra o site, entre com Google e copie o "Seu ID" no fim da página.
2. No Firestore: Iniciar coleção "admins". ID do documento = seu ID. Adicione um campo qualquer (ex: nome).
3. Recarregue o site.

## Observações
- Abra o site no Chrome. O login do Google não funciona no navegador interno de alguns apps.
- Cadastre os times antes de abrir as inscrições.
- Os formatos são simplificados: Champions usa fase de liga com pareamento suíço e depois mata-mata; copas são em jogo único.
